// node --test src/components/apps/datatrain/secureChannel.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { deriveKeys, sessionNonce, CRYPTO_ERRORS } from "./trainCrypto.js";
import { SecureChannel } from "./secureChannel.js";

const CODE = "0123456789abcdef01234567";
const SECRET = "00112233445566778899aabbccddeeff";
const PIECE_COUNT = 40;
const PIECE_BYTES = 16 * 1024;

/**
 * Two channels joined by a fake wire. `tap` sees (and may change or drop) every packet on its way
 * from host to guest, like a hostile relay.
 */
async function link(tap = (data) => data) {
  const hostNonce = sessionNonce();
  const guestNonce = sessionNonce();
  const hostKeys = await deriveKeys({ role: "host", code: CODE, secret: SECRET, hostNonce, guestNonce });
  const guestKeys = await deriveKeys({ role: "guest", code: CODE, secret: SECRET, hostNonce, guestNonce });
  const seen = { host: [], guest: [], wire: [], failed: { host: "", guest: "" } };
  const handlers = (side) => ({
    onControl: (text) => seen[side].push(text),
    onPiece: (buffer) => seen[side].push(buffer),
    onFail: (reason) => { seen.failed[side] = reason; },
  });
  /** @type {SecureChannel} */
  let guest;
  const host = new SecureChannel({ send: (data) => { seen.wire.push(data); const out = tap(data); if (out) guest.receive(out); } }, hostKeys, handlers("host"));
  guest = new SecureChannel({ send: (data) => host.receive(data) }, guestKeys, handlers("guest"));
  return { host, guest, seen };
}

/** Lets every queued seal and open finish. */
async function settle(...channels) {
  for (let round = 0; round < 3; round++) await Promise.all(channels.flatMap((c) => [c.outgoing, c.incoming]));
}

/** @param {number} n @returns {ArrayBuffer} */
function piece(n) {
  const bytes = new Uint8Array(PIECE_BYTES);
  bytes.fill(n);
  return bytes.buffer;
}

test("control messages and pieces arrive whole and in the order sent", async () => {
  const { host, guest, seen } = await link();
  host.send('{"type":"offer","id":"a"}');
  for (let n = 0; n < PIECE_COUNT; n++) host.send(piece(n));
  host.send('{"type":"end","id":"a"}');
  guest.send('{"type":"complete","id":"a"}');
  await settle(host, guest);
  assert.equal(seen.guest.length, PIECE_COUNT + 2);
  assert.equal(seen.guest[0], '{"type":"offer","id":"a"}');
  for (let n = 0; n < PIECE_COUNT; n++) {
    const got = new Uint8Array(seen.guest[n + 1]);
    assert.equal(got.length, PIECE_BYTES);
    assert.equal(got[0], n);
    assert.equal(got[PIECE_BYTES - 1], n);
  }
  assert.equal(seen.guest[PIECE_COUNT + 1], '{"type":"end","id":"a"}');
  assert.deepEqual(seen.host, ['{"type":"complete","id":"a"}']);
  assert.equal(host.pendingBytes, 0);
});

test("the wire carries only binary with no plain text", async () => {
  const { host, seen } = await link();
  host.send('{"type":"offer","name":"secret family photo.jpg"}');
  await settle(host);
  assert.ok(seen.wire.every((data) => data instanceof ArrayBuffer));
  assert.ok(!Buffer.from(seen.wire[0]).toString("latin1").includes("secret family photo"));
});

test("a relay that changes a byte stops the transfer", async () => {
  const { host, guest, seen } = await link((data) => {
    const bytes = new Uint8Array(data.slice(0));
    bytes[bytes.length - 1] ^= 1;
    return bytes.buffer;
  });
  host.send("hello");
  await settle(host, guest);
  assert.equal(seen.failed.guest, CRYPTO_ERRORS.tampered);
  assert.deepEqual(seen.guest, []);
});

test("a relay that drops one packet stops the transfer at the next", async () => {
  let count = 0;
  const { host, guest, seen } = await link((data) => (count++ === 1 ? null : data));
  host.send("one");
  host.send("two");
  host.send("three");
  await settle(host, guest);
  assert.deepEqual(seen.guest, ["one"]);
  assert.equal(seen.failed.guest, CRYPTO_ERRORS.outOfOrder);
});

test("a replayed packet stops the transfer", async () => {
  /** @type {ArrayBuffer[]} */
  const kept = [];
  const { host, guest, seen } = await link((data) => { kept.push(data); return data; });
  host.send("pay once");
  await settle(host, guest);
  guest.receive(kept[0]);
  await settle(guest);
  assert.deepEqual(seen.guest, ["pay once"]);
  assert.equal(seen.failed.guest, CRYPTO_ERRORS.outOfOrder);
});

test("a plain text packet means an old device and stops the channel", async () => {
  const { guest, seen } = await link();
  guest.receive('{"v":1,"type":"hello"}');
  await settle(guest);
  assert.equal(seen.failed.guest, CRYPTO_ERRORS.oldPeer);
  assert.equal(guest.send("anything"), false);
});

test("a relay that relabels a piece as a control message stops the transfer", async () => {
  const { host, guest, seen } = await link((data) => {
    const bytes = new Uint8Array(data.slice(0));
    bytes[0] = bytes[0] === 1 ? 0 : 1;
    return bytes.buffer;
  });
  host.send(piece(7));
  await settle(host, guest);
  assert.equal(seen.failed.guest, CRYPTO_ERRORS.tampered);
  assert.deepEqual(seen.guest, []);
});
