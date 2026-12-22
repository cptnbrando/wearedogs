/**
 * Data Train protocol v2 pairing (transferSession.js): the two devices show each other that they
 * hold the invitation's secret without ever sending it, then everything else goes sealed through a
 * SecureChannel (secureChannel.js, keys from trainCrypto.js).
 *
 *   guest -> host   { v: 2, type: "hello", nonce }              in the clear: nothing secret in it
 *   host  -> guest  { v: 2, type: "challenge", nonce, proof }   the host's proof
 *   guest -> host   { v: 2, type: "proof", proof }              the guest's proof; sealed from here on
 *   guest => host   sealed hello (name, abilities, resume key), then the host's sealed welcome or reject
 *
 * The guest checks the host first, so a device that dialled the wrong host, or a middle man on the
 * pairing service, learns nothing and is told nothing. A proof covers both nonces and the DTLS
 * fingerprints each side sees, so a middle man who relays the proofs still fails them.
 *
 * Plain functions over the session, which keeps the state (as transferPieces.js does).
 */
import { CRYPTO_ERRORS, checkProof, deriveKeys, makeProof, sdpFingerprints, sessionNonce } from "./trainCrypto.js";
import { SecureChannel } from "./secureChannel.js";

export const SECURE_VERSION = 2;
const OLD_VERSION = 1;
const ROLE_HOST = "host";
const ROLE_GUEST = "guest";
const STEP_HELLO = "hello";
const STEP_CHALLENGE = "challenge";
const STEP_PROOF = "proof";
const NONCE_PATTERN = /^[a-f0-9]{32}$/;
const MAX_PLAIN_LENGTH = 512;

export const PAIRING_ERRORS = {
  wrongHost: "The device on the other end could not prove it holds this invitation. Nothing was sent. Scan a fresh QR code.",
};

/** The guest's data channel opened: it says hello with a fresh nonce, and nothing else. */
export function guestHello(session) {
  session.pairing = { nonce: sessionNonce(), keys: null, bound: null };
  sendPlain(session, { type: STEP_HELLO, nonce: session.pairing.nonce });
}

/**
 * Anything that arrives before the channel is sealed. Steps run one at a time, in arrival order
 * (key work is asynchronous), and data that comes once the channel is sealed goes to it.
 * @param {object} session @param {unknown} data
 */
export function receiveBeforeSeal(session, data) {
  const connection = session.connection;
  session.plainPending += 1;
  session.plainSteps = session.plainSteps
    .then(() => {
      if (session.connection !== connection || session.destroyed) return;
      if (session.channel) return session.channel.receive(data);
      return plainStep(session, data);
    })
    .catch(() => {
      if (session.connection === connection) refuse(session, CRYPTO_ERRORS.tampered);
    })
    .then(() => {
      session.plainPending -= 1;
    });
}

/** @param {object} session @param {unknown} data */
async function plainStep(session, data) {
  const packet = parsePlain(data);
  if (!packet) return refuse(session, CRYPTO_ERRORS.tampered);
  if (packet.v === OLD_VERSION) return refuse(session, CRYPTO_ERRORS.oldPeer);
  if (packet.v !== SECURE_VERSION) return refuse(session, CRYPTO_ERRORS.tampered);
  const waitingHost = session.role === ROLE_HOST && session.state.status === "waiting";
  if (waitingHost && packet.type === STEP_HELLO && !session.pairing) return hostChallenge(session, packet);
  if (waitingHost && packet.type === STEP_PROOF && session.pairing) return hostCheck(session, packet);
  const connectingGuest = session.role === ROLE_GUEST && session.state.status === "connecting";
  if (connectingGuest && packet.type === STEP_CHALLENGE && session.pairing && !session.pairing.keys) return guestAnswer(session, packet);
  refuse(session, CRYPTO_ERRORS.tampered);
}

/** @param {unknown} data @returns {object | null} */
function parsePlain(data) {
  if (typeof data !== "string" || data.length > MAX_PLAIN_LENGTH) return null;
  try {
    const packet = JSON.parse(data);
    return packet && typeof packet === "object" && typeof packet.type === "string" ? packet : null;
  } catch {
    return null;
  }
}

/** The host answers a hello: its own nonce, and proof that it holds the secret. */
async function hostChallenge(session, packet) {
  if (!NONCE_PATTERN.test(packet.nonce)) return refuse(session, CRYPTO_ERRORS.tampered);
  const connection = session.connection;
  const hostNonce = sessionNonce();
  const keys = await deriveKeys({ role: ROLE_HOST, code: session.state.code, secret: session.state.secret, hostNonce, guestNonce: packet.nonce });
  const bound = binding(session, hostNonce, packet.nonce);
  const proof = await makeProof(keys.proofKey, ROLE_HOST, bound);
  if (session.connection !== connection) return;
  session.pairing = { nonce: hostNonce, keys, bound };
  sendPlain(session, { type: STEP_CHALLENGE, nonce: hostNonce, proof });
}

/** The host checks the guest's proof; a good one seals the channel and the sealed hello comes next. */
async function hostCheck(session, packet) {
  const { keys, bound } = session.pairing;
  const connection = session.connection;
  const good = await checkProof(keys.proofKey, ROLE_GUEST, bound, packet.proof);
  if (session.connection !== connection) return;
  if (!good) return refuse(session, CRYPTO_ERRORS.tampered);
  seal(session, keys);
}

/** The guest checks the host, answers with its own proof, seals the channel and says hello inside it. */
async function guestAnswer(session, packet) {
  if (!NONCE_PATTERN.test(packet.nonce)) return refuse(session, PAIRING_ERRORS.wrongHost);
  const connection = session.connection;
  const guestNonce = session.pairing.nonce;
  const keys = await deriveKeys({ role: ROLE_GUEST, code: session.state.code, secret: session.state.secret, hostNonce: packet.nonce, guestNonce });
  const bound = binding(session, packet.nonce, guestNonce);
  const good = await checkProof(keys.proofKey, ROLE_HOST, bound, packet.proof);
  if (session.connection !== connection) return;
  if (!good) return refuse(session, PAIRING_ERRORS.wrongHost);
  const proof = await makeProof(keys.proofKey, ROLE_GUEST, bound);
  if (session.connection !== connection) return;
  session.pairing.keys = keys;
  sendPlain(session, { type: STEP_PROOF, proof });
  seal(session, keys);
  session._sendHello();
}

/**
 * What both proofs are bound to: both nonces and the DTLS fingerprints of each side, as this side
 * sees them. A middle man has two connections, so the two sides see different fingerprints.
 */
function binding(session, hostNonce, guestNonce) {
  const pc = session.connection && session.connection.peerConnection;
  const local = sdpFingerprints(pc && pc.localDescription && pc.localDescription.sdp);
  const remote = sdpFingerprints(pc && pc.remoteDescription && pc.remoteDescription.sdp);
  const host = session.role === ROLE_HOST;
  return { hostNonce, guestNonce, hostFingerprints: host ? local : remote, guestFingerprints: host ? remote : local };
}

/** From here every message on this connection goes through the channel. */
function seal(session, keys) {
  const channel = new SecureChannel(session.connection, keys, {
    onControl: (text) => {
      if (session.channel === channel) session._receiveControl(text);
    },
    onPiece: (buffer) => {
      if (session.channel === channel) session._receiveChunk(buffer);
    },
    onFail: (reason) => {
      if (session.channel !== channel) return;
      // A packet that fails its seal is an attack or a broken line, not a dropped phone: no quiet way back in
      session.resumeKey = "";
      refuse(session, reason);
    },
  });
  session.channel = channel;
}

/** A message in the clear: only the three pairing steps ever go this way. */
function sendPlain(session, packet) {
  if (!session.connection || !session.connection.open) return;
  try {
    session.connection.send(JSON.stringify({ v: SECURE_VERSION, ...packet }));
  } catch {
    // The connection is going: its close event ends things.
  }
}

/** A host lets the candidate go and keeps waiting; a guest stops with the reason. */
function refuse(session, reason) {
  session._log("info", "pairing", reason);
  if (session.role === ROLE_HOST && session.state.status !== "connected") {
    session._releaseCandidate();
    return;
  }
  session._endConnection("error", reason);
}
