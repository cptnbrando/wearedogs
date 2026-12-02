// node --test src/components/apps/datatrain/trainCrypto.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deriveKeys, sessionNonce, packetLabel, Sealer, Opener, sdpFingerprints, makeProof, checkProof, MAX_COUNTER, CRYPTO_ERRORS,
} from "./trainCrypto.js";

const CODE = "0123456789abcdef01234567";
const SECRET = "00112233445566778899aabbccddeeff";
const OTHER_SECRET = "ffeeddccbbaa99887766554433221100";
const TEXT = new TextEncoder();
const WORDS = new TextDecoder();

/** Both ends of one session. */
async function pair(secret = SECRET, guestSecret = secret) {
  const hostNonce = sessionNonce();
  const guestNonce = sessionNonce();
  const host = await deriveKeys({ role: "host", code: CODE, secret, hostNonce, guestNonce });
  const guest = await deriveKeys({ role: "guest", code: CODE, secret: guestSecret, hostNonce, guestNonce });
  return { host, guest, hostNonce, guestNonce };
}

test("a packet sealed on one side opens on the other, both ways", async () => {
  const { host, guest } = await pair();
  const label = packetLabel("job1", 0);
  const sealed = await host.sealer.seal(TEXT.encode("hello guest"), label);
  assert.equal(WORDS.decode(await guest.opener.open(sealed, label)), "hello guest");
  const back = await guest.sealer.seal(TEXT.encode("hello host"), packetLabel());
  assert.equal(WORDS.decode(await host.opener.open(back, packetLabel())), "hello host");
});

test("the wire holds no plain text", async () => {
  const { host } = await pair();
  const sealed = await host.sealer.seal(TEXT.encode("secret family photo"), packetLabel());
  assert.ok(!Buffer.from(sealed).toString("latin1").includes("secret family photo"));
});

test("a changed packet is refused", async () => {
  const { host, guest } = await pair();
  const sealed = await host.sealer.seal(TEXT.encode("piece"), packetLabel("job1", 0));
  sealed[sealed.length - 1] ^= 1;
  await assert.rejects(guest.opener.open(sealed, packetLabel("job1", 0)), { message: CRYPTO_ERRORS.tampered });
});

test("a piece moved to another offset or another transfer is refused", async () => {
  const { host, guest } = await pair();
  const sealed = await host.sealer.seal(TEXT.encode("piece"), packetLabel("job1", 0));
  await assert.rejects(guest.opener.open(sealed, packetLabel("job1", 16384)), { message: CRYPTO_ERRORS.tampered });
  const again = await pair();
  const other = await again.host.sealer.seal(TEXT.encode("piece"), packetLabel("job1", 0));
  await assert.rejects(again.guest.opener.open(other, packetLabel("job2", 0)), { message: CRYPTO_ERRORS.tampered });
});

test("a replayed packet is refused", async () => {
  const { host, guest } = await pair();
  const sealed = await host.sealer.seal(TEXT.encode("once"), packetLabel());
  await guest.opener.open(sealed, packetLabel());
  await assert.rejects(guest.opener.open(sealed, packetLabel()), { message: CRYPTO_ERRORS.outOfOrder });
});

test("packets out of order are refused", async () => {
  const { host, guest } = await pair();
  await host.sealer.seal(TEXT.encode("first"), packetLabel());
  const second = await host.sealer.seal(TEXT.encode("second"), packetLabel());
  await assert.rejects(guest.opener.open(second, packetLabel()), { message: CRYPTO_ERRORS.outOfOrder });
});

test("a packet sealed with another secret is refused", async () => {
  const { host, guest } = await pair(SECRET, OTHER_SECRET);
  const sealed = await host.sealer.seal(TEXT.encode("hi"), packetLabel());
  await assert.rejects(guest.opener.open(sealed, packetLabel()), { message: CRYPTO_ERRORS.tampered });
});

test("a session's own packets cannot be bounced back to it", async () => {
  const { host } = await pair();
  const sealed = await host.sealer.seal(TEXT.encode("mine"), packetLabel());
  await assert.rejects(host.opener.open(sealed, packetLabel()), { message: CRYPTO_ERRORS.tampered });
});

test("the same invitation used again gives new keys (fresh nonces)", async () => {
  const first = await pair();
  const second = await pair();
  const sealed = await first.host.sealer.seal(TEXT.encode("old ride"), packetLabel());
  await assert.rejects(second.guest.opener.open(sealed, packetLabel()), { message: CRYPTO_ERRORS.tampered });
});

test("every IV is used once: counters only go up, and the two directions never meet", async () => {
  const { host, guest } = await pair();
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    const a = await host.sealer.seal(TEXT.encode("x"), packetLabel());
    const b = await guest.sealer.seal(TEXT.encode("x"), packetLabel());
    seen.add("h" + Buffer.from(a.subarray(0, 8)).toString("hex"));
    seen.add("g" + Buffer.from(b.subarray(0, 8)).toString("hex"));
  }
  assert.equal(seen.size, 400);
  assert.notEqual(host.sealer.prefix, guest.sealer.prefix);
});

test("sealing stops before the counter could wrap", async () => {
  const { host } = await pair();
  const nearEnd = new Sealer(host.sealer.key, host.sealer.prefix, MAX_COUNTER);
  await nearEnd.seal(TEXT.encode("last"), packetLabel());
  await assert.rejects(nearEnd.seal(TEXT.encode("one too many"), packetLabel()), { message: CRYPTO_ERRORS.overflow });
});

test("the counter reads back across its full width", async () => {
  const { host, guest } = await pair();
  const big = 2 ** 40 + 7;
  const sealer = new Sealer(host.sealer.key, host.sealer.prefix, big);
  const opener = new Opener(guest.opener.key, guest.opener.prefix);
  opener.next = big;
  const sealed = await sealer.seal(TEXT.encode("far along"), packetLabel());
  assert.equal(WORDS.decode(await opener.open(sealed, packetLabel())), "far along");
});

test("bad invitations and short packets are refused", async () => {
  await assert.rejects(deriveKeys({ role: "host", code: CODE, secret: "short", hostNonce: sessionNonce(), guestNonce: sessionNonce() }), { message: CRYPTO_ERRORS.badInput });
  await assert.rejects(deriveKeys({ role: "admin", code: CODE, secret: SECRET, hostNonce: sessionNonce(), guestNonce: sessionNonce() }), { message: CRYPTO_ERRORS.badInput });
  const { guest } = await pair();
  await assert.rejects(guest.opener.open(new Uint8Array(10), packetLabel()), { message: CRYPTO_ERRORS.tampered });
  await assert.rejects(guest.opener.open("text", packetLabel()), { message: CRYPTO_ERRORS.tampered });
});

const HOST_SDP = "v=0\r\na=fingerprint:sha-256 AA:BB:CC\r\nm=application\r\n";
const GUEST_SDP = "v=0\r\na=fingerprint:sha-256 11:22:33\r\n";
const MIDDLE_SDP = "v=0\r\na=fingerprint:sha-256 99:99:99\r\n";

test("DTLS fingerprints are read from an SDP", () => {
  assert.equal(sdpFingerprints(HOST_SDP), "sha-256 aa:bb:cc");
  assert.equal(sdpFingerprints("a=fingerprint:sha-256 0A:0B\na=fingerprint:sha-1 FF\n"), "sha-1 ff,sha-256 0a:0b");
  assert.equal(sdpFingerprints(undefined), "");
});

test("the handshake proves the secret without sending it, and is bound to the connection", async () => {
  const { host, guest, hostNonce, guestNonce } = await pair();
  // Each side sees its own and the other's fingerprint from its own connection.
  const asHostSees = { hostNonce, guestNonce, hostFingerprints: sdpFingerprints(HOST_SDP), guestFingerprints: sdpFingerprints(GUEST_SDP) };
  const proof = await makeProof(guest.proofKey, "guest", asHostSees);
  assert.ok(!proof.includes(SECRET));
  assert.equal(await checkProof(host.proofKey, "guest", asHostSees, proof), true);
  // The host's own proof cannot be played back as the guest's.
  const hostProof = await makeProof(host.proofKey, "host", asHostSees);
  assert.equal(await checkProof(host.proofKey, "guest", asHostSees, hostProof), false);
  // A middle man on signaling swapped in its own DTLS: the two sides see different
  // fingerprints, and the proof made on one side fails on the other.
  const asMiddleSees = { ...asHostSees, hostFingerprints: sdpFingerprints(MIDDLE_SDP) };
  const relayed = await makeProof(guest.proofKey, "guest", asMiddleSees);
  assert.equal(await checkProof(host.proofKey, "guest", asHostSees, relayed), false);
  // Without the secret, no proof passes.
  const stranger = await pair(OTHER_SECRET);
  const guessed = await makeProof(stranger.guest.proofKey, "guest", asHostSees);
  assert.equal(await checkProof(host.proofKey, "guest", asHostSees, guessed), false);
  assert.equal(await checkProof(host.proofKey, "guest", asHostSees, "not hex"), false);
});
