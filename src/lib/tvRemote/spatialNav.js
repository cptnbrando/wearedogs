/**
 * spatialNav.js
 * Moving focus to whatever sits that way on screen (spatial navigation), and
 * pressing what is focused. TV remote mode (tvRemote.svelte.js) drives it: a
 * nudge of the remote's cursor is an arrow, a click is a press.
 *
 * Copied from Castle's app/src/lib/input.svelte.js (castle.dogs.red), which
 * runs the whole of Castle this way. Here it only ever acts while TV remote
 * mode is on: the site's own keyboard handling (games, the visualizer, the
 * Captions editor, the toolbox grid) is left exactly as it was.
 *
 * Where focus may go: the dialog on top ([aria-modal="true"]), else what is in
 * full screen, else the open panel (marked data-nav-scope), else the page. The
 * landing stays drawn behind an open panel, so without the panel's mark a
 * nudge could wander out of it. Anything covered by something else on screen
 * is passed over.
 */

const FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex], [contenteditable="true"]';
const SKIP = '[inert], [aria-hidden="true"], [data-nav-skip]';
const MODAL = '[aria-modal="true"]';
const PANEL = "[data-nav-scope]";
// A part of the page that reads the keys itself, a game most of all (the arcade's emulator,
// Snake): while one is on screen, a TV's real keys reach it untouched, key-up and repeats included
const KEYS_AREA = "[data-nav-keys]";
// A dialog's way out: marked data-nav-back, or labelled so. The labels are matched in script:
// the case-blind selector flag ([attr^="x" i]) is newer than the oldest browsers this site serves
const CLOSER_MARKED = "[data-nav-back]";
const LABELLED = "[aria-label]";
const CLOSER_LABELS = ["close", "cancel"];
const TEXT_TYPES = ["text", "search", "email", "url", "tel", "password", "number", ""];
const CROSS_WEIGHT = 2; // how much being out of line costs against being far away
const ALIGN_WEIGHT = 0.1; // breaks ties toward the one most in line
// Ranks for a candidate, best first: wholly that way and in line, wholly that way, partly that way
const TIER_IN_LINE = 0;
const TIER_AHEAD = 1;
const TIER_PARTLY = 2;
const CLIP_OVERFLOWS = ["auto", "scroll", "hidden", "clip"];

/**
 * The element or its nearest ancestor that matches a selector. Element.closest is newer than
 * the oldest browsers this site serves (Chrome 41): matches (Chrome 34) walks up instead.
 * @param {Element | null} el
 * @param {string} selector
 * @returns {Element | null}
 */
export function closestOf(el, selector) {
  if (el && el.closest) return el.closest(selector);
  for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
    const matches = node.matches || node.webkitMatchesSelector;
    if (matches && matches.call(node, selector)) return node;
  }
  return null;
}

/**
 * The index of the first item that passes, or -1. Array find and findIndex are newer than the
 * oldest browsers this site serves (Chrome 45), and this works on a NodeList too.
 * @param {ArrayLike<any>} list
 * @param {(item: any) => boolean} test
 * @returns {number}
 */
function firstIndex(list, test) {
  for (let i = 0; i < list.length; i++) if (test(list[i])) return i;
  return -1;
}

const rectOf = (el) => el.getBoundingClientRect();
const centre = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const last = (list) => (list.length ? list[list.length - 1] : null);
const shown = (el) => el.getClientRects().length > 0;

/** A dialog on its way out: Svelte marks what is leaving inert while it fades. */
const closing = (el) => el.inert || !!closestOf(el, "[inert]");

/** Every open dialog, in page order; the last is on top. */
function openModals() {
  return Array.prototype.filter.call(document.querySelectorAll(MODAL), (m) => !closing(m) && shown(m));
}

/** Where focus may go now. */
export function scope() {
  const modal = last(openModals());
  if (modal) return modal;
  const full = document.fullscreenElement || document.webkitFullscreenElement;
  if (full && full !== document.documentElement) return full;
  const panels = Array.prototype.filter.call(document.querySelectorAll(PANEL), (p) => !closing(p) && shown(p));
  return last(panels) || document.body;
}

/**
 * The part of an element its scrolling boxes let show, or null when they hide all of it.
 * @param {Element} el
 * @param {Map<Element, DOMRect | null>} clips - each ancestor's clipping box (null: it clips nothing),
 *   kept for one step, so a list of hundreds of rows reads each ancestor's style once
 * @returns {{ left: number, top: number, right: number, bottom: number } | null}
 */
function visiblePart(el, clips) {
  const r = rectOf(el);
  let box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    if (!clips.has(node)) {
      const style = getComputedStyle(node);
      const clipping = CLIP_OVERFLOWS.indexOf(style.overflowX) !== -1 || CLIP_OVERFLOWS.indexOf(style.overflowY) !== -1;
      clips.set(node, clipping ? rectOf(node) : null);
    }
    const c = clips.get(node);
    if (!c) continue;
    box = { left: Math.max(box.left, c.left), top: Math.max(box.top, c.top), right: Math.min(box.right, c.right), bottom: Math.min(box.bottom, c.bottom) };
    if (box.left >= box.right || box.top >= box.bottom) return null;
  }
  return box;
}

/**
 * Whether something else is drawn over the element. One scrolled out of its list,
 * or out of the window, is not covered: it is just further along.
 */
function covered(el, clips) {
  const part = visiblePart(el, clips);
  if (!part) return false;
  const x = (part.left + part.right) / 2;
  const y = (part.top + part.bottom) / 2;
  if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) return false;
  const hit = document.elementFromPoint(x, y);
  return !!hit && hit !== el && !el.contains(hit) && !hit.contains(el);
}

/** The quick checks: focusable, not switched off, on screen in the layout. */
function mightTake(el) {
  return !el.disabled && el.tabIndex >= 0 && !closestOf(el, SKIP) && shown(el);
}

/** The slow checks, run only for the few that win on position: drawn, and not under something else. */
function canTake(el, clips) {
  return getComputedStyle(el).visibility !== "hidden" && !covered(el, clips);
}

/** What could take focus in a scope, by the quick checks only. */
function roughCandidates(root) {
  const list = Array.prototype.filter.call(root.querySelectorAll(FOCUSABLE), mightTake);
  // With no dialog open, nothing inside a closed-but-fading one counts either
  return root === document.body ? list.filter((el) => !closestOf(el, MODAL)) : list;
}

/** Where focus starts in a scope: what it marks with data-autofocus, else the first thing in it. */
function startIn(root = scope()) {
  const clips = new Map();
  const marks = root.querySelectorAll("[data-autofocus]");
  const markedAt = firstIndex(marks, (el) => mightTake(el) && canTake(el, clips));
  if (markedAt !== -1) return marks[markedAt];
  const rough = roughCandidates(root);
  const roughAt = firstIndex(rough, (el) => canTake(el, clips));
  return roughAt === -1 ? null : rough[roughAt];
}

function reducedMotion() {
  return window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Focuses an element and scrolls it into view. */
export function focusEl(el) {
  if (!el) return false;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
  return document.activeElement === el;
}

/**
 * How far `to` is from `from` going `dir`, or null when it is not that way at all.
 * @returns {{ score: number, tier: number } | null} tier: TIER_IN_LINE when wholly that way and
 *   level with it (sharing some of its row for left and right, its column for up and down),
 *   TIER_AHEAD when wholly that way, TIER_PARTLY when it overlaps
 */
function distance(dir, from, to) {
  const a = centre(from);
  const b = centre(to);
  let main;
  let cross;
  if (dir === "right" || dir === "left") {
    const ahead = dir === "right" ? to.left >= from.right - 1 : to.right <= from.left + 1;
    const past = dir === "right" ? b.x > a.x + 1 : b.x < a.x - 1;
    if (!ahead && !past) return null;
    main = dir === "right" ? Math.max(0, to.left - from.right) : Math.max(0, from.left - to.right);
    cross = Math.max(0, to.top - from.bottom, from.top - to.bottom);
    if (!ahead) main += Math.abs(b.x - a.x);
    const inLine = to.bottom > from.top && to.top < from.bottom;
    return { score: main + CROSS_WEIGHT * cross + ALIGN_WEIGHT * Math.abs(b.y - a.y), tier: tierOf(ahead, inLine) };
  }
  const ahead = dir === "down" ? to.top >= from.bottom - 1 : to.bottom <= from.top + 1;
  const past = dir === "down" ? b.y > a.y + 1 : b.y < a.y - 1;
  if (!ahead && !past) return null;
  main = dir === "down" ? Math.max(0, to.top - from.bottom) : Math.max(0, from.top - to.bottom);
  cross = Math.max(0, to.left - from.right, from.left - to.right);
  if (!ahead) main += Math.abs(b.y - a.y);
  const inLine = to.right > from.left && to.left < from.right;
  return { score: main + CROSS_WEIGHT * cross + ALIGN_WEIGHT * Math.abs(b.x - a.x), tier: tierOf(ahead, inLine) };
}

function tierOf(ahead, inLine) {
  if (!ahead) return TIER_PARTLY;
  return inLine ? TIER_IN_LINE : TIER_AHEAD;
}

/**
 * Moves focus to the nearest thing `dir` of the focused one.
 * @param {"up" | "down" | "left" | "right"} dir
 * @returns {boolean} whether it moved
 */
export function move(dir) {
  const root = scope();
  const current = document.activeElement;
  if (!current || current === document.body || !root.contains(current) || !(mightTake(current) && canTake(current, new Map()))) {
    return focusEl(startIn(root));
  }
  const from = rectOf(current);
  // Ranked by position first, which costs one box each. A better tier wins however far:
  // along the header goes to the next thing in the header, not to a nearer tile a row below.
  const ranked = [];
  for (const el of roughCandidates(root)) {
    if (el === current || el.contains(current) || current.contains(el)) continue;
    const found = distance(dir, from, rectOf(el));
    if (found) ranked.push({ el, tier: found.tier, score: found.score });
  }
  ranked.sort((a, b) => a.tier - b.tier || a.score - b.score);
  // Then the slow checks, best first, until one passes: usually the first does
  const clips = new Map();
  const nextAt = firstIndex(ranked, (entry) => canTake(entry.el, clips));
  return nextAt === -1 ? false : focusEl(ranked[nextAt].el);
}

/** @returns {boolean} the element is a field that is typed into */
export const isTextField = (el) =>
  !!el && (el.tagName === "TEXTAREA" || el.isContentEditable || (el.tagName === "INPUT" && TEXT_TYPES.indexOf(el.type) !== -1));

function fire(el) {
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

/** Moves a dropdown one option along: a remote cannot open the browser's own list. */
export function stepSelect(el, by) {
  const options = Array.prototype.filter.call(el.options, (o) => !o.disabled);
  const at = firstIndex(options, (o) => o.value === el.value);
  const next = options[(at + by + options.length) % options.length];
  if (!next || next.value === el.value) return;
  el.value = next.value;
  fire(el);
}

/** Moves a slider one step. */
export function stepRange(el, by) {
  if (by > 0) el.stepUp();
  else el.stepDown();
  fire(el);
}

/** Presses what is focused, or with nothing focused, focuses where to start. */
export function accept(el) {
  if (!el || el === document.body || !scope().contains(el)) return focusEl(startIn());
  if (el.tagName === "SELECT") return stepSelect(el, 1);
  if (isTextField(el) || (el.tagName === "INPUT" && el.type === "range")) return el.focus();
  el.click();
}

/** Escape that nobody took: closes the dialog on top through its own close button. */
export function back() {
  const top = last(openModals());
  if (!top) return false;
  const labelledAll = top.querySelectorAll(LABELLED);
  const labelledAt = firstIndex(labelledAll, (el) => {
    const label = el.getAttribute("aria-label").toLowerCase();
    return CLOSER_LABELS.some((word) => label.indexOf(word) === 0);
  });
  const closer = top.querySelector(CLOSER_MARKED) || (labelledAt === -1 ? null : labelledAll[labelledAt]);
  if (!closer) return false;
  closer.click();
  return true;
}

/** True when a part of the page that reads the keys itself (KEYS_AREA) is on screen where focus may go. */
export function keysAreaShown() {
  const area = scope().querySelector(KEYS_AREA);
  return !!area && shown(area);
}

/** Whether an element keeps an arrow key for itself (a caret to move, a value to change). */
export function ownsArrow(el, dir, e) {
  if (!el || el === document.body) return false;
  if (el.tagName === "TEXTAREA" || el.isContentEditable) return true;
  if (el.tagName === "SELECT") return dir === "up" || dir === "down";
  if (el.tagName === "INPUT") {
    if (el.type === "range") return true;
    if (el.type === "number") return dir === "up" || dir === "down";
    if (TEXT_TYPES.indexOf(el.type) !== -1) {
      if (dir === "up" || dir === "down") return false;
      // Some fields (email) keep their caret to themselves: they keep both left and right
      if (el.selectionStart === null) return true;
      if (el.selectionStart !== el.selectionEnd || e.shiftKey) return true;
      return dir === "left" ? el.selectionStart > 0 : el.selectionEnd < el.value.length;
    }
  }
  return el.tagName === "VIDEO" || el.tagName === "AUDIO";
}
