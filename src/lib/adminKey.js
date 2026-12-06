/**
 * adminKey.js
 * The owner's key: what proves to the API Worker (workers/api/src/lib/admin.js)
 * that the browser in front of it is the owner's.
 *
 * The key is a P-521 key pair made on the owner's own computer
 * (scripts/owner-key.js), never here: this page cannot make or register one.
 * The Worker holds the public half and nothing else. The private half lives
 * in the key file, and the file is the whole secret: there is no PIN and no
 * password. Whoever hands this page the file is the owner.
 *
 * So the page takes as little as it can. The file is read, its key signs one
 * sign-in challenge, and the key is dropped: nothing of it is stored on the
 * device, and the opened key cannot be read back out of the browser. Signing
 * in again means handing over the file again.
 *
 * Web Crypto only exists on secure pages (https and localhost).
 */
import { vaultSupported, toBase64, fromBase64 } from "./pinVault.js";

/** Where older versions kept a PIN-locked copy of the key; cleared on sight. */
const OLD_STORAGE_KEY = "dogs_admin_key_v1";
const FILE_KIND = "dogs-admin-key";
const FILE_VERSION = 2;
const OLD_FILE_VERSION = 1;
const KEY_ALGORITHM = { name: "ECDSA", namedCurve: "P-521" };
const SIGN_ALGORITHM = { name: "ECDSA", hash: "SHA-512" };
/** What is signed is this and the challenge (the Worker checks the same label). */
const LOGIN_LABEL = "dogs-admin-login:";
const BASE64_PATTERN = /^[A-Za-z0-9+/]+=*$/;
const MAX_FIELD_LENGTH = 2000;
const MAX_FILE_LENGTH = 8000;

export const BAD_KEY_FILE = "That is not a DOGS key file.";
export const OLD_KEY_FILE = "That key file is the old kind, locked with a PIN. It no longer opens anything: use the new key file.";

/** True when this page can use a key at all. */
export function adminKeySupported() {
  return vaultSupported();
}

/** Removes the PIN-locked copy of the key an older version of the site kept on this device. */
export function clearOldAdminKey() {
  try {
    localStorage.removeItem(OLD_STORAGE_KEY);
  } catch (e) {
    // Storage is blocked: there was nothing kept
  }
}

/**
 * Opens a key file, ready to sign one challenge with. Nothing is kept.
 * @param {string} text - the file's contents
 * @returns {Promise<CryptoKey>} a signing key that cannot be exported; throws BAD_KEY_FILE or OLD_KEY_FILE
 */
export async function openAdminKeyFile(text) {
  let record = null;
  try {
    record = typeof text === "string" && text.length <= MAX_FILE_LENGTH ? JSON.parse(text) : null;
  } catch (e) {
    record = null;
  }
  if (!record || record.kind !== FILE_KIND) throw new Error(BAD_KEY_FILE);
  if (record.v === OLD_FILE_VERSION) throw new Error(OLD_KEY_FILE);
  const key = record.privateKey;
  if (record.v !== FILE_VERSION || typeof key !== "string" || key.length > MAX_FIELD_LENGTH || !BASE64_PATTERN.test(key)) throw new Error(BAD_KEY_FILE);
  try {
    return await crypto.subtle.importKey("pkcs8", fromBase64(key), KEY_ALGORITHM, false, ["sign"]);
  } catch (e) {
    throw new Error(BAD_KEY_FILE);
  }
}

/**
 * Signs a sign-in challenge from the Worker.
 * @param {CryptoKey} signingKey - from openAdminKeyFile()
 * @param {string} challenge
 * @returns {Promise<string>} the signature, base64 (r and s side by side)
 */
export async function signChallenge(signingKey, challenge) {
  const signature = await crypto.subtle.sign(SIGN_ALGORITHM, signingKey, new TextEncoder().encode(LOGIN_LABEL + challenge));
  return toBase64(signature);
}
