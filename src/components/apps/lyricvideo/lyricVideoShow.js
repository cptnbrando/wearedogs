/**
 * lyricVideoShow.js
 * When the picture changes during a video, and to what.
 *
 * A song's breakpoints (the `b` of its lyrics, set in the Captions app or
 * here) cut it into sections: the opening, then one from each breakpoint to
 * the next. Each section may name the preset it shows (a "cue"); one that
 * names none gets whichever comes next. A song with no breakpoints changes by
 * the clock instead. The moments are the song's own, never the wall clock's,
 * so a video made faster than it plays changes where the preview did.
 */

import { cleanBreaks } from "../../../lib/lyricsFormat.js";

/** What moves the picture on: the song's sections, a clock, or nothing (one preset held). */
export const PRESETS_SONG = "song";
export const PRESETS_AUTO = "auto";
export const PRESETS_ONE = "one";
/** How a change comes in: seconds one preset takes to melt into the next. */
export const BLENDS = [
  { id: "cut", name: "Hard cut", seconds: 0 },
  { id: "quick", name: "Quick", seconds: 0.8 },
  { id: "slow", name: "Slow melt", seconds: 2.7 },
];
/** The cue key of the opening section; every other section's key is its breakpoint's time. */
export const OPENING_KEY = "start";
const MAX_PRESET_NAME = 300;

/**
 * @typedef {{ at: number, preset: string }} Cut - a moment the picture changes; preset "" for whichever comes next
 * @typedef {{ key: string, at: number, to: number, preset: string }} Section
 */

/**
 * The song cut into sections at its breakpoints.
 * @param {number[]} breaks - in order
 * @param {Record<string, string>} cues - section key -> preset name
 * @param {number} duration - the song's length, in seconds
 * @returns {Section[]} at least the opening
 */
export function sectionsOf(breaks, cues, duration) {
  const starts = [0].concat(breaks.filter((at) => at > 0 && (!duration || at < duration)));
  return starts.map((at, i) => {
    const key = i === 0 ? OPENING_KEY : String(at);
    return { key, at, to: i + 1 < starts.length ? starts[i + 1] : duration, preset: cues[key] || "" };
  });
}

/**
 * Changes by the clock: one every so often, counted from where the video starts.
 * @param {number} from - seconds
 * @param {number} end
 * @param {number} every
 * @returns {Cut[]}
 */
export function clockCuts(from, end, every) {
  const cuts = [];
  for (let at = from + every; every > 0 && at < end; at += every) cuts.push({ at, preset: "" });
  return cuts;
}

/**
 * The cut the song just played across: the last one after `from` and no later than `to`.
 * @param {Cut[]} cuts - in order
 * @param {number} from - seconds
 * @param {number} to
 * @returns {Cut | null}
 */
export function cutBetween(cuts, from, to) {
  let low = 0;
  let high = cuts.length - 1;
  let found = null;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if (cuts[middle].at > to) {
      high = middle - 1;
    } else {
      found = cuts[middle];
      low = middle + 1;
    }
  }
  return found && found.at > from ? found : null;
}

/**
 * The section a moment falls in.
 * @param {Section[]} sections - in order, never empty
 * @param {number} seconds
 * @returns {Section}
 */
export function sectionAt(sections, seconds) {
  let found = sections[0];
  for (const section of sections) {
    if (section.at > seconds) break;
    found = section;
  }
  return found;
}

/**
 * Cues rebuilt from anything: only the ones for sections the song has, each a preset's name.
 * @param {any} raw
 * @param {number[]} breaks
 * @returns {Record<string, string>}
 */
export function cleanCues(raw, breaks) {
  const cues = {};
  if (!raw || typeof raw !== "object") return cues;
  for (const key of [OPENING_KEY].concat(cleanBreaks(breaks).map(String))) {
    const name = raw[key];
    if (typeof name === "string" && name && name.length <= MAX_PRESET_NAME) cues[key] = name;
  }
  return cues;
}

/**
 * The settings a plan file carries, checked against the ones this app knows:
 * only known names, and only values of the kind the default is.
 * @param {object} defaults
 * @param {any} raw
 * @returns {object} the part of `raw` that can be trusted
 */
export function knownSettings(defaults, raw) {
  const known = {};
  if (!raw || typeof raw !== "object") return known;
  for (const key of Object.keys(defaults)) {
    const value = raw[key];
    if (typeof value !== typeof defaults[key]) continue;
    if (typeof value === "number" && !isFinite(value)) continue;
    if (typeof value === "string" && value.length > MAX_PRESET_NAME) continue;
    known[key] = value;
  }
  return known;
}
