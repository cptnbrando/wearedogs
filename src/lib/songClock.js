/**
 * songClock.js
 * Where the song is, to the frame: for anything that must land on a beat (the
 * lyric line's words, the visualizer's choreographed preset changes).
 *
 * The player's own `currentTime` moves in ticks a few times a second. When
 * this tab makes the sound, its audio element knows the time to the sample.
 * When another tab or device plays it, the clock glides forward from the last
 * tick it reported.
 */
import { audioCore } from "./AudioCore.svelte.js";

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

let tickedTime = 0;
/** When the last report was seen; null until there has been one, so the glide never starts from the page's load. */
let tickedAt = null;
/** The last songTime() came from this tab's own audio element, to the sample, rather than a glide. */
let exact = false;

/**
 * A moment in a song as the player writes it: 1:07.
 * @param {number} seconds
 * @returns {string}
 */
export function formatSongTime(seconds) {
  if (!seconds || isNaN(seconds)) return "0:00";
  const whole = Math.floor(seconds % SECONDS_PER_MINUTE).toString().padStart(2, "0");
  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${whole}`;
}

/** @returns {boolean} the last songTime() was this tab's own sound, not a guess between another device's reports */
export function songTimeIsExact() {
  return exact;
}

/** @returns {number} where the song is, in seconds */
export function songTime() {
  const el = audioCore.primaryAudio();
  exact = !!(el && el.src && !el.paused);
  if (exact) {
    // Kept in step, so a moment's pause in the element (a new song loading) glides from here, not from long ago
    tickedTime = el.currentTime;
    tickedAt = performance.now();
    return tickedTime;
  }
  const reported = audioCore.currentTime;
  if (!audioCore.isPlaying) {
    // Paused: when it plays again, the glide starts from here and now, not from before the pause
    tickedTime = reported;
    tickedAt = performance.now();
    return reported;
  }
  if (tickedAt === null || reported !== tickedTime) {
    tickedTime = reported;
    tickedAt = performance.now();
  }
  return tickedTime + (performance.now() - tickedAt) / MS_PER_SECOND;
}
