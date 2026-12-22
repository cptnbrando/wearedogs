// Data Train protocol v2: end-to-end encryption keyed from the invitation's secret.
//
// The QR link carries a 128-bit secret that never leaves the two devices. Every packet is sealed
// with keys drawn from it, so a sniffer, the TURN relay or the signaling server sees only
// ciphertext, even if it sits in the middle of WebRTC's own DTLS.
//
//   keys:  HKDF-SHA256 over the secret, salted with the code and a fresh random nonce from each
//          side (the same invitation can be used again), one AES-GCM key per direction and an
//          HMAC key for the handshake proof.
//   IVs:   96 bits: a 32-bit direction prefix, then a 64-bit counter that only goes up. The
//          counter travels in front of each sealed packet; the receiver takes only the next one,
//          so a replayed, dropped or reordered packet stops the transfer. It never wraps: past
//          MAX_COUNTER sealing fails.
//   AAD:   what a packet is for (a control message, or a piece of a transfer at an offset), so a
//          piece cannot be moved to another place or another transfer.
//   proof: each side shows it holds the secret with an HMAC over both nonces and both DTLS
//          fingerprints (channel binding). The secret itself is never sent, so a middle man on
//          signaling learns nothing it can use.
//
// Only WebCrypto (crypto.subtle) is used: no dependency.

const PROTOCOL_NAME = "dogs-train-v2";
const INFO_HOST_TO_GUEST = PROTOCOL_NAME + " host->guest";
const INFO_GUEST_TO_HOST = PROTOCOL_NAME + " guest->host";
const INFO_PROOF = PROTOCOL_NAME + " proof";
const ROLE_HOST = "host";
const ROLE_GUEST = "guest";
const PREFIX_HOST_TO_GUEST = 1;
const PREFIX_GUEST_TO_HOST = 2;
const SECRET_PATTERN = /^[a-f0-9]{32}$/;
const CODE_PATTERN = /^[a-f0-9]{24}$/;
const NONCE_PATTERN = /^[a-f0-9]{32}$/;
const NONCE_BYTES = 16;
const IV_BYTES = 12;
const COUNTER_BYTES = 8;
const KEY_BITS = 256;
const TAG_BITS = 128;
/** The highest counter used. JavaScript counts exactly to 2^53 - 1; the transfer ends long before. */
export const MAX_COUNTER = Number.MAX_SAFE_INTEGER;
const TWO_TO_32 = 4294967296;
const FINGERPRINT_LINE = /^a=fingerprint:(\S+) ([0-9A-Fa-f:]+)\s*$/gm;
const AAD_CONTROL = "control";
const AAD_PIECE = "piece";

export const CRYPTO_ERRORS = {
  badInput: "Data Train could not set up encryption: the invitation is not valid.",
  noCrypto: "This browser cannot encrypt Data Train transfers (it has no WebCrypto).",
  overflow: "This connection has sent all it safely can. Pair again to keep going.",
  outOfOrder: "A packet came out of order or twice. The transfer was stopped.",
  tampered: "A packet failed its check: it was changed, or sealed with another key. The transfer was stopped.",
  oldPeer: "The other device runs an older Data Train without end-to-end encryption. Reload it and pair again.",
};

const ENCODER = new TextEncoder();

/** @returns {SubtleCrypto} */
function subtle() {
  const found = globalThis.crypto && globalThis.crypto.subtle;
  if (!found) throw new Error(CRYPTO_ERRORS.noCrypto);
  return found;
}

/** @param {string} hex @returns {Uint8Array} */
function hexBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

/** @param {...Uint8Array} parts @returns {Uint8Array} */
function joined(...parts) {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** A fresh random nonce for this side of a session, as hex. */
export function sessionNonce() {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
  return Array.prototype.map.call(bytes, (b) => (b < 16 ? "0" : "") + b.toString(16)).join("");
}

/**
 * Draws this side's keys from the invitation.
 * @param {{ role: string, code: string, secret: string, hostNonce: string, guestNonce: string }} invite
 * @returns {Promise<{ sealer: Sealer, opener: Opener, proofKey: CryptoKey }>}
 */
export async function deriveKeys(invite) {
  const { role, code, secret, hostNonce, guestNonce } = invite;
  const valid = (role === ROLE_HOST || role === ROLE_GUEST) && CODE_PATTERN.test(code) && SECRET_PATTERN.test(secret) && NONCE_PATTERN.test(hostNonce) && NONCE_PATTERN.test(guestNonce);
  if (!valid) throw new Error(CRYPTO_ERRORS.badInput);
  const base = await subtle().importKey("raw", hexBytes(secret), "HKDF", false, ["deriveKey"]);
  const salt = joined(ENCODER.encode(code), hexBytes(hostNonce), hexBytes(guestNonce));
  const derive = (info, algorithm, uses) => subtle().deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: ENCODER.encode(info) }, base, algorithm, false, uses);
  const aes = { name: "AES-GCM", length: KEY_BITS };
  const [hostToGuest, guestToHost, proofKey] = await Promise.all([
    derive(INFO_HOST_TO_GUEST, aes, ["encrypt", "decrypt"]),
    derive(INFO_GUEST_TO_HOST, aes, ["encrypt", "decrypt"]),
    derive(INFO_PROOF, { name: "HMAC", hash: "SHA-256", length: KEY_BITS }, ["sign", "verify"]),
  ]);
  if (role === ROLE_HOST) return { sealer: new Sealer(hostToGuest, PREFIX_HOST_TO_GUEST), opener: new Opener(guestToHost, PREFIX_GUEST_TO_HOST), proofKey };
  return { sealer: new Sealer(guestToHost, PREFIX_GUEST_TO_HOST), opener: new Opener(hostToGuest, PREFIX_HOST_TO_GUEST), proofKey };
}

/** @param {number} prefix @param {number} counter @returns {Uint8Array} */
function ivFor(prefix, counter) {
  const iv = new Uint8Array(IV_BYTES);
  const view = new DataView(iv.buffer);
  view.setUint32(0, prefix);
  view.setUint32(4, Math.floor(counter / TWO_TO_32));
  view.setUint32(8, counter % TWO_TO_32);
  return iv;
}

/**
 * What a packet is for, bound into its seal: a control message, or the piece of transfer `id`
 * that starts at `offset`.
 * @param {string} [id] @param {number} [offset] @returns {Uint8Array}
 */
export function packetLabel(id, offset) {
  if (id === undefined) return ENCODER.encode(PROTOCOL_NAME + "|" + AAD_CONTROL);
  return ENCODER.encode(PROTOCOL_NAME + "|" + AAD_PIECE + "|" + id + "|" + offset);
}

/** Seals this side's packets, one counter each. */
export class Sealer {
  /** @param {CryptoKey} key @param {number} prefix @param {number} [next] the first counter (tests start near the end) */
  constructor(key, prefix, next = 0) {
    this.key = key;
    this.prefix = prefix;
    this.next = next;
  }

  /**
   * @param {Uint8Array} plain @param {Uint8Array} label from packetLabel
   * @returns {Promise<Uint8Array>} the counter (8 bytes) then the ciphertext and its tag
   */
  async seal(plain, label) {
    if (this.next > MAX_COUNTER) throw new Error(CRYPTO_ERRORS.overflow);
    const counter = this.next;
    this.next += 1;
    const iv = ivFor(this.prefix, counter);
    const sealed = await subtle().encrypt({ name: "AES-GCM", iv, additionalData: label, tagLength: TAG_BITS }, this.key, plain);
    return joined(iv.subarray(IV_BYTES - COUNTER_BYTES), new Uint8Array(sealed));
  }
}

/** Opens the other side's packets, and only the next one in line. */
export class Opener {
  /** @param {CryptoKey} key @param {number} prefix */
  constructor(key, prefix) {
    this.key = key;
    this.prefix = prefix;
    this.next = 0;
  }

  /**
   * @param {Uint8Array} packet as Sealer.seal made it @param {Uint8Array} label the label it must carry
   * @returns {Promise<Uint8Array>} what was sealed; throws when it is out of order, changed or not ours
   */
  async open(packet, label) {
    if (!(packet instanceof Uint8Array) || packet.length < COUNTER_BYTES + TAG_BITS / 8) throw new Error(CRYPTO_ERRORS.tampered);
    const head = new DataView(packet.buffer, packet.byteOffset, COUNTER_BYTES);
    const counter = head.getUint32(0) * TWO_TO_32 + head.getUint32(4);
    if (counter !== this.next) throw new Error(CRYPTO_ERRORS.outOfOrder);
    let plain;
    try {
      plain = await subtle().decrypt({ name: "AES-GCM", iv: ivFor(this.prefix, counter), additionalData: label, tagLength: TAG_BITS }, this.key, packet.subarray(COUNTER_BYTES));
    } catch (err) {
      throw new Error(CRYPTO_ERRORS.tampered);
    }
    this.next += 1;
    return new Uint8Array(plain);
  }
}

/**
 * The DTLS fingerprints in an SDP, lower case, sorted: what this connection's encryption is
 * keyed to. A middle man on signaling has to change them.
 * @param {string} sdp @returns {string}
 */
export function sdpFingerprints(sdp) {
  const found = [];
  let match;
  FINGERPRINT_LINE.lastIndex = 0;
  while ((match = FINGERPRINT_LINE.exec(String(sdp || "")))) found.push(match[1].toLowerCase() + " " + match[2].toLowerCase());
  return found.sort().join(",");
}

/** @param {string} role @param {{ hostNonce: string, guestNonce: string, hostFingerprints: string, guestFingerprints: string }} bound */
function proofText(role, bound) {
  return ENCODER.encode([PROTOCOL_NAME, "proof", role, bound.hostNonce, bound.guestNonce, bound.hostFingerprints, bound.guestFingerprints].join("|"));
}

/**
 * This side's proof that it holds the secret, bound to both nonces and both DTLS fingerprints.
 * @param {CryptoKey} proofKey @param {string} role @param {{ hostNonce: string, guestNonce: string, hostFingerprints: string, guestFingerprints: string }} bound
 * @returns {Promise<string>} hex
 */
export async function makeProof(proofKey, role, bound) {
  const mac = new Uint8Array(await subtle().sign("HMAC", proofKey, proofText(role, bound)));
  return Array.prototype.map.call(mac, (b) => (b < 16 ? "0" : "") + b.toString(16)).join("");
}

/**
 * Checks the other side's proof (WebCrypto compares in constant time).
 * @param {CryptoKey} proofKey @param {string} role the other side's role @param {object} bound as makeProof @param {string} proof hex
 * @returns {Promise<boolean>}
 */
export async function checkProof(proofKey, role, bound, proof) {
  if (typeof proof !== "string" || !/^[a-f0-9]{64}$/.test(proof)) return false;
  return subtle().verify("HMAC", proofKey, hexBytes(proof), proofText(role, bound));
}
