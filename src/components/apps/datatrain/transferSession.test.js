// node --test src/components/apps/datatrain/transferSession.test.js
// Two whole Air Train sessions joined by a fake data channel: pairing by proof, sealed transfers,
// and what a wrong invitation, a middle man, an old device or a hostile relay gets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TransferSession } from "./transferSession.js";
import { CRYPTO_ERRORS } from "./trainCrypto.js";
import { PAIRING_ERRORS } from "./secureHandshake.js";

const CODE = "0123456789abcdef01234567";
const SECRET = "00112233445566778899aabbccddeeff";
const OTHER_SECRET = "ffeeddccbbaa99887766554433221100";
const NOTE = "meet at the north gate at noon";
const FILE_BYTES = 1300 * 1024;
const HOST_SDP = "v=0\r\na=fingerprint:sha-256 AA:BB:CC\r\n";
const GUEST_SDP = "v=0\r\na=fingerprint:sha-256 11:22:33\r\n";
const MIDDLE_SDP = "v=0\r\na=fingerprint:sha-256 66:66:66\r\n";
const MAX_ROUNDS = 4000;

// What the session needs from a browser that Node lacks
globalThis.window = globalThis.window || { crypto: globalThis.crypto };
globalThis.FileReader = class {
  constructor() {
    this.readyState = 0;
  }
  readAsArrayBuffer(blob) {
    this.readyState = 1;
    blob.arrayBuffer().then((buffer) => this._done(buffer));
  }
  readAsText(blob) {
    this.readyState = 1;
    blob.text().then((text) => this._done(text));
  }
  abort() {
    this.readyState = 2;
  }
  _done(result) {
    if (this.readyState !== 1) return;
    this.readyState = 2;
    this.result = result;
    this.onload();
  }
};

/** One end of a fake data channel; what it sends reaches the other end a moment later. */
function end(sdpLocal, sdpRemote) {
  return {
    open: false, label: "dogs-data-train-v1", serialization: "raw", other: null, handlers: {},
    tap: (data) => data,
    peerConnection: { localDescription: { sdp: sdpLocal }, remoteDescription: { sdp: sdpRemote } },
    on(name, fn) {
      this.handlers[name] = fn;
    },
    send(data) {
      if (!this.open) throw new Error("closed");
      const copy = data instanceof ArrayBuffer ? data.slice(0) : data;
      this.sent.push(copy);
      const out = this.tap(copy);
      const other = this.other;
      if (out !== null) setImmediate(() => other.open && other.handlers.data && other.handlers.data(out));
    },
    close() {
      if (!this.open) return;
      this.open = false;
      this.other.open = false;
      setImmediate(() => this.other.handlers.close && this.other.handlers.close());
    },
    sent: [],
  };
}

/**
 * A host waiting on the invitation and a guest dialling it, wired together. The guest may hold
 * another secret, and the two may see different DTLS fingerprints (a middle man).
 */
function pair({ guestSecret = SECRET, middleMan = false } = {}) {
  const hostEnd = end(HOST_SDP, middleMan ? MIDDLE_SDP : GUEST_SDP);
  const guestEnd = end(GUEST_SDP, middleMan ? MIDDLE_SDP : HOST_SDP);
  hostEnd.other = guestEnd;
  guestEnd.other = hostEnd;
  const host = new TransferSession();
  const guest = new TransferSession();
  const logs = { host: [], guest: [] };
  host.onLog = (dir, kind, text) => logs.host.push(kind + ": " + text);
  guest.onLog = (dir, kind, text) => logs.guest.push(kind + ": " + text);
  Object.assign(host, { role: "host" });
  Object.assign(host.state, { code: CODE, secret: SECRET, status: "waiting" });
  Object.assign(guest, { role: "guest" });
  Object.assign(guest.state, { code: CODE, secret: guestSecret, status: "connecting" });
  host._attach(hostEnd);
  guest._attach(guestEnd);
  hostEnd.open = true;
  guestEnd.open = true;
  hostEnd.handlers.open();
  guestEnd.handlers.open();
  return { host, guest, hostEnd, guestEnd, logs };
}

/** Lets the event loop run until `done` holds (or gives up). */
async function until(done) {
  for (let round = 0; round < MAX_ROUNDS && !done(); round++) await new Promise((resolve) => setImmediate(resolve));
  return done();
}

/** Every byte and every string that crossed, as one text, to look for what must never cross. */
function wireText(...ends) {
  return ends.flatMap((e) => e.sent).map((data) => (typeof data === "string" ? data : Buffer.from(data).toString("latin1"))).join("\n");
}

function closeAll(...sessions) {
  sessions.forEach((session) => session.destroy());
}

test("two devices pair by proof, and a note and a file cross sealed", async () => {
  const { host, guest, hostEnd, guestEnd } = pair();
  assert.ok(await until(() => host.state.status === "pending"), "the host is asked to allow the guest");
  assert.ok(host.acceptPeer());
  assert.ok(await until(() => guest.state.status === "connected"));
  assert.equal(host.wide, true);
  assert.equal(guest.wide, true);

  assert.ok(guest.sendText(NOTE));
  assert.ok(await until(() => host.state.items.some((item) => item.status === "complete")));
  assert.equal(host.state.items[0].text, NOTE);

  const bytes = new Uint8Array(FILE_BYTES);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 7) % 251;
  assert.ok(host.sendFiles([new File([bytes], "photo.bin")]));
  assert.ok(await until(() => guest.state.items.some((item) => item.direction === "received" && item.status === "complete")));
  const got = new Uint8Array(await guest.state.items.find((item) => item.direction === "received").blob.arrayBuffer());
  assert.equal(got.length, FILE_BYTES);
  assert.deepEqual(got, bytes);

  const seen = wireText(hostEnd, guestEnd);
  assert.equal(seen.includes(SECRET), false, "the secret never crosses");
  assert.equal(seen.includes(NOTE), false, "the note never crosses in the clear");
  assert.equal(seen.includes("photo.bin"), false, "file names never cross in the clear");
  assert.ok(hostEnd.sent.concat(guestEnd.sent).filter((data) => typeof data === "string").length <= 3, "only the three pairing steps are text");
  assert.ok(hostEnd.sent.every((data) => typeof data === "string" || data.byteLength <= 64 * 1024), "every sealed piece fits in 64 KB");
  closeAll(host, guest);
});

test("a guest with the wrong secret is stopped before it sends anything", async () => {
  const { host, guest, guestEnd } = pair({ guestSecret: OTHER_SECRET });
  assert.ok(await until(() => guest.state.status === "error"));
  assert.equal(guest.state.error, PAIRING_ERRORS.wrongHost);
  assert.equal(guestEnd.sent.length, 1, "only its hello left");
  assert.equal(host.state.status, "waiting", "the host keeps waiting for the right device");
  closeAll(host, guest);
});

test("a middle man on the pairing service fails both proofs", async () => {
  const { host, guest } = pair({ middleMan: true });
  assert.ok(await until(() => guest.state.status === "error"));
  assert.equal(guest.state.error, PAIRING_ERRORS.wrongHost);
  assert.notEqual(host.state.status, "pending");
  closeAll(host, guest);
});

test("an older device that sends the secret in its hello is turned away", async () => {
  const { host, guest, hostEnd, guestEnd, logs } = pair();
  // Swap the new guest's hello for an old one
  guestEnd.sent.length = 0;
  hostEnd.handlers.data(JSON.stringify({ v: 1, type: "hello", secret: SECRET, name: "Old phone", caps: [] }));
  assert.ok(await until(() => logs.host.some((line) => line.includes(CRYPTO_ERRORS.oldPeer))));
  assert.equal(host.state.status, "waiting");
  assert.equal(host.state.pendingName, "");
  closeAll(host, guest);
});

test("a relay that changes one byte of a piece stops the transfer", async () => {
  const { host, guest, hostEnd } = pair();
  assert.ok(await until(() => host.state.status === "pending"));
  host.acceptPeer();
  assert.ok(await until(() => guest.state.status === "connected"));
  let changed = false;
  hostEnd.tap = (data) => {
    if (changed || !(data instanceof ArrayBuffer) || data.byteLength < 1000) return data;
    changed = true;
    const bytes = new Uint8Array(data);
    bytes[500] ^= 1;
    return data;
  };
  host.sendFiles([new File([new Uint8Array(200 * 1024)], "a.bin")]);
  assert.ok(await until(() => guest.state.status === "error"));
  assert.equal(guest.state.error, CRYPTO_ERRORS.tampered);
  assert.equal(guest.state.items.some((item) => item.status === "complete"), false);
  closeAll(host, guest);
});

test("a relay that drops a packet stops the transfer", async () => {
  const { host, guest, hostEnd } = pair();
  assert.ok(await until(() => host.state.status === "pending"));
  host.acceptPeer();
  assert.ok(await until(() => guest.state.status === "connected"));
  let dropped = false;
  hostEnd.tap = (data) => {
    if (dropped || !(data instanceof ArrayBuffer) || data.byteLength < 1000) return data;
    dropped = true;
    return null;
  };
  host.sendFiles([new File([new Uint8Array(200 * 1024)], "a.bin")]);
  assert.ok(await until(() => guest.state.status === "error"));
  assert.equal(guest.state.error, CRYPTO_ERRORS.outOfOrder);
  closeAll(host, guest);
});
