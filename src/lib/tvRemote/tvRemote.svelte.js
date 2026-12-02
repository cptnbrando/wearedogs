/**
 * tvRemote.svelte.js
 * TV remote mode: the site driven by a pointer that is slow and clumsy, such
 * as the cursor a smart TV's remote moves in its browser. Copied from Castle's
 * app/src/lib/tv.svelte.js, where it works well, and fitted to this site.
 *
 * While it is on, the pointer stops being a pointer. A nudge in any direction
 * moves focus one step that way, as an arrow key would (spatialNav.js does the
 * moving), and a click anywhere presses what is focused. Keeping the pointer
 * moving the same way repeats the step, slowly, like a held key. The TV's Back
 * button is the browser's Back, which closes what is open on this site.
 *
 * Each nudge is first offered to the page as an arrow key on what is focused,
 * so a part of the site with arrows of its own (the toolbox's grid, the
 * visualizer's presets) moves the way it always does. Focus only jumps when
 * nobody took the key.
 *
 * A real mouse covers far more ground than a remote does, and a finger is not
 * a remote at all: either switches the mode off and says so. The strip across
 * the top (TvRemoteStrip.svelte) has an off button a mouse can always press,
 * and says how else to leave, so the mode never traps anyone.
 *
 * Couch mode is the same, full screen, with bigger focus rings and type for
 * across the room. The header's TV chip (TvRemoteChip.svelte) turns the mode on
 * with a click and couch mode with a double click; ?tv=1 in the address turns
 * it on and ?tv=0 off. The choice is kept on the device; couch mode is not
 * (full screen needs a press every time).
 */
import { move, accept, back, ownsArrow, keysAreaShown, stepSelect, stepRange, closestOf, scope } from "./spatialNav.js";

const SAVED_KEY = "dogs-tv-remote";
/** ?tv=1 or ?tv=0 in the address. Read with a pattern: URLSearchParams is newer than the oldest browsers served. */
const PARAM_PATTERN = /[?&]tv=([^&#]*)/;
const ON = "1";
const OFF = "0";
/** The TV chip, and the strip's off button: a real pointer can always press them, even while the mode swallows clicks. */
const CHIP = "[data-tv-chip]";

const NUDGE_PX = 3; // travel one way that counts as a nudge
const REST_MS = 220; // stillness that ends a nudge, so the next movement is a new one
const REPEAT_DELAY_MS = 650; // moving the same way this long starts repeating the step
const REPEAT_EVERY_MS = 320;
// A mouse: this much ground inside this long. A remote's cursor crawls; a hand does not.
const MOUSE_PX = 900;
const MOUSE_WINDOW_MS = 350;
/** How long a message about the mode stays up after it switches itself off. */
const NOTICE_MS = 2600;
const TOUCH = "touch";

const HAS_POINTER_EVENTS = typeof window !== "undefined" && "PointerEvent" in window;
const ARROW = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };
const DIRS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
const ESCAPE = "Escape";
/** The same keys by number: KeyboardEvent.key is Chrome 51+, and older TV browsers send only keyCode. */
const KEY_BY_CODE = { 37: "ArrowLeft", 38: "ArrowUp", 39: "ArrowRight", 40: "ArrowDown", 27: ESCAPE };
const SIGN = { up: "↑", down: "↓", left: "←", right: "→" };
const SWALLOWED = ["click", "dblclick", "auxclick", "pointerdown", "pointerup", "mousedown", "mouseup"];
/**
 * The cursor crossing things as it is nudged: the page must not take it for a mouse's hover,
 * or a part that follows the mouse (the toolbox's grid) would move under the remote.
 */
const HOVERS = ["mouseover", "mouseout", "mouseenter", "mouseleave", "pointerover", "pointerout", "pointerenter", "pointerleave"];

class TvRemote {
  on = $state(false);
  /** Full screen, bigger rings and type: for across the room. */
  couch = $state(false);
  /** The last thing the remote did, in a few words, for the strip (TvRemoteStrip.svelte). */
  last = $state("");
  /** A word about the mode itself ("switched off: that moved like a mouse"), shown for a moment. */
  notice = $state("");
}

export const tvRemote = new TvRemote();

let installed = false;
let nudge = null; // { dir, since, stepped, x, y, at }: the movement in progress
let lastPoint = null; // { x, y }: where the pointer was, for browsers with no movementX
let trail = []; // { t, d }: recent travel, to tell a mouse from a remote
let noticeTimer = null;
/**
 * True while the mode itself is sending an event (a replayed arrow, a press). Event.isTrusted is
 * Chrome 46+: on older browsers the mode cannot tell its own events from real ones, so it skips
 * whatever arrives while it is sending.
 */
let replaying = false;

/** Runs a job that dispatches events, so the mode's own listeners leave them alone. */
function replay(job) {
  replaying = true;
  try {
    return job();
  } finally {
    replaying = false;
  }
}

function save(on) {
  try {
    localStorage.setItem(SAVED_KEY, on ? ON : OFF);
  } catch (e) {
    // Storage blocked: the choice lasts for this visit only
  }
}

function readStart() {
  const found = PARAM_PATTERN.exec(location.search);
  const asked = found ? found[1] : null;
  if (asked === ON || asked === OFF) {
    save(asked === ON);
    return asked === ON;
  }
  try {
    return localStorage.getItem(SAVED_KEY) === ON;
  } catch (e) {
    return false;
  }
}

function say(text) {
  tvRemote.notice = text;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (tvRemote.notice = ""), NOTICE_MS);
}

const fullscreenElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;

function enterFullscreen() {
  const root = document.documentElement;
  const ask = root.requestFullscreen || root.webkitRequestFullscreen;
  if (!ask || fullscreenElement()) return;
  const asked = ask.call(root);
  if (asked && typeof asked.catch === "function") asked.catch(() => {});
}

function leaveFullscreen() {
  if (fullscreenElement() !== document.documentElement) return;
  const leave = document.exitFullscreen || document.webkitExitFullscreen;
  const left = leave && leave.call(document);
  if (left && typeof left.catch === "function") left.catch(() => {});
}

function setCouchFlag(on) {
  tvRemote.couch = on;
  document.documentElement.dataset.tvCouch = on ? ON : OFF;
}

/**
 * Turns the mode on or off.
 * @param {boolean} on
 * @param {string} [why] - said for a moment, when the mode switched itself off
 */
export function setTvRemote(on, why = "") {
  if (why) say(why);
  if (tvRemote.on === on) return;
  tvRemote.on = on;
  save(on);
  nudge = null;
  lastPoint = null;
  trail = [];
  document.documentElement.dataset.tvRemote = on ? ON : OFF;
  if (on) {
    tvRemote.last = "waiting for the remote";
    return;
  }
  if (tvRemote.couch) {
    setCouchFlag(false);
    leaveFullscreen();
  }
}

/** Couch mode: the remote, full screen, and everything bigger. Call it from a press: full screen needs one. */
export function startCouch() {
  setTvRemote(true);
  setCouchFlag(true);
  enterFullscreen();
}

/**
 * Moves focus as an arrow key would, after the page has had its chance at the key.
 * @param {string} dir
 * @param {KeyboardEvent} [real] - the TV's own key, when it sent one: its repeat goes along
 */
function step(dir, real) {
  const target = document.activeElement || document.body;
  // An arrow's code is its name, so a page that reads e.code sees the same key a keyboard sends
  const init = { key: ARROW[dir], code: ARROW[dir], repeat: !!(real && real.repeat), bubbles: true, cancelable: true, composed: true };
  const event = new KeyboardEvent("keydown", init);
  // Chrome before 51 (key) and 48 (code) leaves both out of a made-up key: they are set on it,
  // or the page (the toolbox grid, the song list, the landing) would not know the arrow
  for (const name of ["key", "code"]) {
    if (event[name] !== init[name]) Object.defineProperty(event, name, { value: init[name] });
  }
  // Dispatching runs every listener first: one that took the arrow (the toolbox's grid) prevents it
  if (!replay(() => target.dispatchEvent(event))) return;
  const el = document.activeElement;
  if (el && el.tagName === "SELECT" && (dir === "left" || dir === "right")) return stepSelect(el, dir === "right" ? 1 : -1);
  if (el && el.tagName === "INPUT" && el.type === "range" && (dir === "left" || dir === "right")) return stepRange(el, dir === "right" ? 1 : -1);
  move(dir);
}

function directionOf(x, y) {
  if (Math.abs(x) >= Math.abs(y)) return x > 0 ? "right" : "left";
  return y > 0 ? "down" : "up";
}

/** True when the pointer has just covered more ground than a remote's cursor could. */
function movesLikeAMouse(now, travelled) {
  trail.push({ t: now, d: travelled });
  while (trail.length && now - trail[0].t > MOUSE_WINDOW_MS) trail.shift();
  let total = 0;
  for (const leg of trail) total += leg.d;
  return total > MOUSE_PX;
}

function onMove(e) {
  if (!tvRemote.on || replaying || e.isTrusted === false) return;
  if (e.pointerType === TOUCH) return;
  // Where pointer events exist, each movement also arrives as a mouse event: count it once
  if (e.type === "mousemove" && HAS_POINTER_EVENTS) {
    e.stopPropagation();
    return;
  }
  let dx = e.movementX;
  let dy = e.movementY;
  // Older browsers leave movementX out: work it out from where the pointer was
  if (typeof dx !== "number" || typeof dy !== "number" || (!dx && !dy && lastPoint)) {
    dx = lastPoint ? e.clientX - lastPoint.x : 0;
    dy = lastPoint ? e.clientY - lastPoint.y : 0;
  }
  lastPoint = { x: e.clientX, y: e.clientY };
  if (!dx && !dy) return;
  const now = performance.now();
  if (movesLikeAMouse(now, Math.hypot(dx, dy))) {
    setTvRemote(false, "TV remote off: that moved like a mouse");
    return;
  }
  // The page must not treat this as a mouse: no hover effects
  e.stopPropagation();

  if (nudge && now - nudge.at > REST_MS) nudge = null;
  if (!nudge) nudge = { dir: null, since: now, stepped: 0, x: 0, y: 0, at: now };
  nudge.at = now;
  nudge.x += dx;
  nudge.y += dy;
  if (Math.max(Math.abs(nudge.x), Math.abs(nudge.y)) < NUDGE_PX) return;

  const dir = directionOf(nudge.x, nudge.y);
  if (dir !== nudge.dir) {
    // A first movement, or a turn: one step straight away
    nudge = { dir, since: now, stepped: now, x: 0, y: 0, at: now };
    tvRemote.last = `nudge ${SIGN[dir]}`;
    step(dir);
    return;
  }
  nudge.x = 0;
  nudge.y = 0;
  if (now - nudge.since > REPEAT_DELAY_MS && now - nudge.stepped > REPEAT_EVERY_MS) {
    nudge.stepped = now;
    tvRemote.last = `hold ${SIGN[dir]}`;
    step(dir);
  }
}

/** A click anywhere presses what is focused: the cursor is not where the person is looking. */
function onClick(e) {
  if (!tvRemote.on || replaying || e.isTrusted === false) return;
  // A click the browser made from a key (Enter in a form, the remote's OK on a button) already
  // lands on what is focused: it goes through, so forms submit and nothing is pressed twice
  if (e.type === "click" && e.detail === 0) return;
  // The TV chip always answers its own presses, so the mode can be turned off or to couch
  if (closestOf(e.target, CHIP)) return;
  // A finger is not a remote: the mode steps aside and the tap goes where it was aimed
  if (e.pointerType === TOUCH) {
    setTvRemote(false, "TV remote off: that was a touch");
    return;
  }
  e.preventDefault();
  e.stopPropagation();
  if (e.type !== "click") return; // the press and release that led to it are only swallowed
  tvRemote.last = "press";
  replay(() => accept(document.activeElement));
}

/**
 * Keys from the TV itself, while the mode is on. Many TV browsers send the
 * remote's arrows as keys. Each one is taken before anything else sees it (so
 * the browser does not scroll as well) and sent on exactly as a nudge is: to
 * the page first, then focus moves if nobody took it. A field's caret keeps
 * its arrows. Escape that nobody took closes the dialog on top.
 */
function onKey(e) {
  // Only an event the browser marks untrusted is skipped: older browsers mark none (isTrusted is Chrome 46+)
  if (!tvRemote.on || replaying || e.isTrusted === false) return;
  // By number first: some TV browsers name their arrows "Unidentified", and older ones not at all
  const key = KEY_BY_CODE[e.keyCode] || e.key;
  const dir = DIRS[key];
  // Only the keys the mode acts on are shown: never what is typed (a PIN, a password)
  if (dir || key === ESCAPE) tvRemote.last = `key ${key}`;
  if (dir) {
    // A game on screen reads the keys itself: they reach it untouched
    if (keysAreaShown() || ownsArrow(document.activeElement, dir, e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    step(dir, e);
    return;
  }
  if (key !== ESCAPE) return;
  // Listeners added later than this one run after it: look once they all have
  setTimeout(() => {
    if (e.defaultPrevented || back()) return;
    // Nothing to close, and no panel open (the landing): focus is let go, so the
    // page's own keys (the letters, the flag) are its again
    const el = document.activeElement;
    if (scope() === document.body && el && el !== document.body && el.blur) el.blur();
  }, 0);
}

/** The cursor crossing things while the mode is on: no hover reaches the page. */
function onHover(e) {
  if (tvRemote.on && !replaying && e.isTrusted !== false && e.pointerType !== TOUCH) e.stopPropagation();
}

/** Browsers too old for pointer events say a finger touched only this way: the mode steps aside. */
function onTouch(e) {
  if (tvRemote.on && e.isTrusted !== false) setTvRemote(false, "TV remote off: that was a touch");
}

function onFullscreenChange() {
  // Full screen left by the TV's Back or Escape: couch mode ends, the remote stays on
  if (tvRemote.couch && !fullscreenElement()) setCouchFlag(false);
}

/** Starts TV remote mode's listeners, once. They do nothing until the mode is on. */
export function installTvRemote() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  // Capture, on the window: before anything on the page sees the movement or the click
  for (const type of ["pointermove", "mousemove"]) window.addEventListener(type, onMove, true);
  for (const type of SWALLOWED) window.addEventListener(type, onClick, true);
  // Capture reaches even the events that do not bubble (mouseenter), before their element does
  for (const type of HOVERS) window.addEventListener(type, onHover, true);
  // Capture, so a TV's arrow is taken before the page or the browser acts on it
  window.addEventListener("keydown", onKey, true);
  if (!HAS_POINTER_EVENTS) window.addEventListener("touchstart", onTouch, { capture: true, passive: true });
  document.addEventListener("fullscreenchange", onFullscreenChange);
  document.addEventListener("webkitfullscreenchange", onFullscreenChange);
  if (readStart()) setTvRemote(true);
}
