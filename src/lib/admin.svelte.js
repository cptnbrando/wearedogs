/**
 * admin.svelte.js
 * The owner's sign-in: who this browser is to the API Worker's owner-only
 * routes (workers/api/src/routes/admin.js). Settings has the card for it
 * (src/components/apps/settings/AdminCard.svelte); the Captions app reads
 * `unlocked` and `token` to publish lyrics.
 *
 * The owner holds a key file (made by scripts/owner-key.js on their own
 * computer). There is no password, no PIN and no set-up here: handing the
 * page that file is the only way in. The page signs one challenge with it,
 * gets a session token good for twelve hours, and keeps nothing of the key.
 * The token is kept in memory and in sessionStorage only, so closing the
 * browser signs out, and signing in again takes the file again.
 *
 * A visitor's browser asks the Worker nothing: `check()` runs only when
 * somebody opens the owner's card on purpose, or a session is already held.
 */
import { callApi } from "./dogsApi.js";
import { adminKeySupported, clearOldAdminKey, openAdminKeyFile, signChallenge } from "./adminKey.js";

const SESSION_KEY = "dogs_admin_session_v1";
const TOKEN_PATTERN = /^\d{13}\.[0-9a-f]{64}$/;
/** setTimeout cannot wait longer than this. */
const MAX_TIMER_MS = 2147483647;
const STATUS_REFUSED = 401;
const STATUS_NOT_SET_UP = 409;
const NO_SECURE_PAGE = "This needs a secure page (https).";
const KEY_REFUSED = "The site did not accept this key file. It is not the registered one.";

/** @typedef {{ ok: boolean, error: string }} Outcome */

const done = () => ({ ok: true, error: "" });
const failed = (error) => ({ ok: false, error: error || "Something went wrong." });

function readSession() {
  try {
    const session = JSON.parse(sessionStorage.getItem(SESSION_KEY));
    const live = session && TOKEN_PATTERN.test(session.token) && session.expires > Date.now();
    return live ? session : null;
  } catch (e) {
    return null;
  }
}

function writeSession(session) {
  try {
    if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch (e) {
    // Storage is blocked: the session lasts until the page is closed
  }
}

class Admin {
  /** This page can hold a key at all (Web Crypto: https or localhost). */
  supported = adminKeySupported();
  /** A key is registered with the Worker. null until check() has asked. */
  enrolled = $state(null);
  /** The session token for "Authorization: Bearer", or "" when locked. */
  token = $state("");
  /** When the session ends, in ms since 1970. */
  expires = $state(0);
  /** A request to the Worker is under way. */
  busy = $state(false);
  unlocked = $derived(!!this.token);

  #expiryTimer = null;

  constructor() {
    if (typeof window === "undefined" || !this.supported) return;
    clearOldAdminKey();
    const session = readSession();
    if (session) this.#open(session);
  }

  #open(session) {
    this.token = session.token;
    this.expires = session.expires;
    writeSession({ token: session.token, expires: session.expires });
    clearTimeout(this.#expiryTimer);
    this.#expiryTimer = setTimeout(() => this.lock(), Math.min(MAX_TIMER_MS, Math.max(0, session.expires - Date.now())));
  }

  /** Signs out of this browser. */
  lock() {
    clearTimeout(this.#expiryTimer);
    this.token = "";
    this.expires = 0;
    writeSession(null);
  }

  /**
   * Asks the Worker whether a key is registered and whether the session still holds.
   * @returns {Promise<Outcome>}
   */
  async check() {
    const answer = await callApi("GET", "/admin/session", { token: this.token });
    if (!answer.ok || !answer.data) return failed(answer.error);
    this.enrolled = !!answer.data.enrolled;
    if (this.token && !answer.data.admin) this.lock();
    return done();
  }

  /** Runs one piece of work with `busy` set, turning a thrown error into an Outcome. */
  async #work(job) {
    if (!this.supported) return failed(NO_SECURE_PAGE);
    if (this.busy) return failed("Still working on the last request.");
    this.busy = true;
    try {
      return await job();
    } catch (error) {
      return failed(error && error.message);
    } finally {
      this.busy = false;
    }
  }

  /** Challenge, signature, session: the whole sign-in with an opened key. */
  async #signIn(signingKey) {
    const asked = await callApi("POST", "/admin/challenge");
    // The Worker holds no key at all (it was reset): this one is of no use, and setting up is open again
    if (asked.status === STATUS_NOT_SET_UP) this.enrolled = false;
    if (!asked.ok || !asked.data) return asked;
    this.enrolled = true;
    const signature = await signChallenge(signingKey, asked.data.challenge);
    const answer = await callApi("POST", "/admin/login", { body: { challenge: asked.data.challenge, signature } });
    if (answer.ok && answer.data) this.#open(answer.data);
    return answer;
  }

  /**
   * Signs in with the key file. Nothing of the file is kept.
   * @param {string} text - the key file's contents
   * @returns {Promise<Outcome>}
   */
  signIn(text) {
    return this.#work(async () => {
      const answer = await this.#signIn(await openAdminKeyFile(text));
      if (answer.ok) return done();
      return failed(answer.status === STATUS_REFUSED ? KEY_REFUSED : answer.error);
    });
  }
}

export const admin = new Admin();
