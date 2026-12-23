/**
 * presetDeck.svelte.js
 * The listener's side of the MilkDrop show: which presets they love, which
 * they never want to see again, whether the show sticks to the loved ones,
 * whether it shuffles, and what moves it on to the next preset. One deck for
 * the whole site, so the full-screen controls and the player's PRESETS tab agree.
 *
 * What moves the show on (TIMER_MODES): the song's own choreography, a clock,
 * or nothing but the listener. A song is choreographed when its lyrics carry
 * breakpoints (set in the Captions app, kept by lib/lyrics.svelte.js): the
 * show moves on at each one as the song reaches it. A song with none falls
 * back to the clock, so a playlist never stands still.
 *
 * The engine (MilkdropEngine.js) does the drawing. It exists only while the
 * visualizer is on screen, so the deck is told when one arrives and leaves.
 *
 * Tethered to another device (lib/tether.svelte.js), the two show the same
 * preset: a change here is sent there and one from there is shown here. The
 * device with the sound leads the show, by the clock or by the choreography;
 * the other follows it, so the two never pick different presets at the same moment.
 */
import { audioCore } from "../AudioCore.svelte.js";
import { lyrics } from "../lyrics.svelte.js";
import { breakBetween } from "../lyricsFormat.js";
import { songTime, songTimeIsExact } from "../songClock.js";
import { RETIRED, readViews, recordView } from "./presetShuffle.js";
import { MAX_RECENT } from "./MilkdropEngine.js";

const STORAGE_KEY = "milkdrop_deck_v1";
/** The presets shown lately, kept apart from the deck: it is written at every change of preset. */
const RECENT_STORAGE_KEY = "milkdrop_recent_v1";
const MAX_FAVORITES = 500;
/** More than there are presets, so a listener can turn down every one they like. */
const MAX_DISLIKED = 2000;
/** Preset names are at most this long: anything longer from another device is not one. */
const MAX_NAME_LENGTH = 300;

/** The show moves on at the song's breakpoints. */
export const TIMER_CHOREO = "choreo";
/** The show moves on every half minute (MilkdropEngine AUTO_ADVANCE_MS). */
export const TIMER_CLOCK = "clock";
/** The show moves on only when the listener asks. */
export const TIMER_OFF = "off";
/** What can move the show on, in the order the timer button steps through them. */
export const TIMER_MODES = [TIMER_CHOREO, TIMER_CLOCK, TIMER_OFF];
/** How often the song's place is checked against its breakpoints. */
const CHOREO_TICK_MS = 40;
/**
 * The song may run on this far between two checks and still count as playing
 * straight through (a tab in the background checks about once a second). A
 * longer jump is a seek, and a seek crosses no breakpoint.
 */
const MAX_PLAYED_GAP_S = 1.5;
/** Seconds a choreographed change takes to melt in: quick, so it lands on its moment. */
const CHOREO_BLEND_SECONDS = 0.8;

function readStored() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") || {};
  } catch {
    // Storage blocked or corrupt: start with an empty deck
    return {};
  }
}

/** @returns {string[]} the presets earlier visits showed last, oldest first */
function readRecent() {
  try {
    const stored = JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || "null");
    if (!Array.isArray(stored)) return [];
    return stored.filter((name) => typeof name === "string" && !RETIRED.has(name) && name.length <= MAX_NAME_LENGTH).slice(-MAX_RECENT);
  } catch {
    // Storage blocked or corrupt: nothing counts as shown lately
    return [];
  }
}

class PresetDeck {
  /** Every preset loaded so far, sorted. Empty until the visualizer has started once. */
  names = $state.raw([]);
  /** The preset on screen. */
  current = $state("");
  /** The presets the listener hearted, oldest first. */
  favorites = $state.raw([]);
  /** The presets the listener turned down, oldest first: the show never puts them on by itself. */
  disliked = $state.raw([]);
  /** The show plays only the hearted presets. */
  favoritesOnly = $state(false);
  /** Moving on picks at random; off, it goes down the list. */
  shuffle = $state(true);
  /**
   * What the listener chose to move the show on: one of TIMER_MODES. `mode` is
   * what it comes to for the song playing.
   */
  timer = $state(TIMER_CHOREO);

  #engine = null;
  #choreoTick = null;
  /** The song and the place in it at the last check, to tell playing on from a seek or a new song. Undefined: not checked yet. */
  #followedId = undefined;
  #followedAt = 0;
  /** Whether that place came from this tab's own sound, or a glide between another device's reports. */
  #followedExact = false;
  /** The tether's link while two devices are in step: { send(name), leads() }, else null. */
  #link = null;
  /** A preset another device asked for, until it is on screen here (it is not sent back). */
  #fromPeer = "";
  /** The presets shown lately, oldest first (MilkdropEngine.recent), from this visit and the ones before. */
  #recent = readRecent();
  #views = readViews(this.#recent);

  constructor() {
    const stored = readStored();
    if (Array.isArray(stored.favorites)) {
      this.favorites = stored.favorites.filter((name) => typeof name === "string" && !RETIRED.has(name)).slice(0, MAX_FAVORITES);
    }
    if (Array.isArray(stored.disliked)) {
      this.disliked = stored.disliked.filter((name) => typeof name === "string" && !RETIRED.has(name)).slice(0, MAX_DISLIKED);
    }
    this.favoritesOnly = stored.favoritesOnly === true;
    this.shuffle = stored.shuffle !== false;
    // Before there was a choice of three, this was "auto": on or off
    if (TIMER_MODES.includes(stored.timer)) this.timer = stored.timer;
    else if (stored.auto === false) this.timer = TIMER_OFF;
    if ([stored.favorites, stored.disliked].some((list) => Array.isArray(list) && list.some((name) => RETIRED.has(name)))) {
      this.#save();
    }
  }

  /** @returns {string | null} the id of the song playing, as the player has it */
  #songId() {
    const track = audioCore.library[audioCore.currentTrackIndex];
    return track ? track.id : null;
  }

  /** True when the song playing has choreography to follow. */
  get choreographed() {
    return lyrics.breaks.length > 0 && lyrics.trackId === this.#songId();
  }

  /**
   * What moves the show on for the song playing: the listener's choice, except
   * that a song with no choreography goes by the clock instead.
   * @returns {string} one of TIMER_MODES
   */
  get mode() {
    return this.timer === TIMER_CHOREO && !this.choreographed ? TIMER_CLOCK : this.timer;
  }

  #save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        favorites: this.favorites, disliked: this.disliked,
        favoritesOnly: this.favoritesOnly, shuffle: this.shuffle, timer: this.timer,
      }));
    } catch {
      // Not kept: the choices last until the page closes
    }
  }

  /** Keeps what the engine has shown lately, for the next engine and the next visit. */
  rememberPreset(name) {
    recordView(this.#views, name);
    const index = this.#recent.indexOf(name);
    if (index >= 0) this.#recent.splice(index, 1);
    this.#recent.push(name);
    if (this.#recent.length > MAX_RECENT) this.#recent.shift();
    try {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(this.#recent));
    } catch {
      // Not kept: the next visit starts with nothing shown lately
    }
  }

  /** Both visualizers read the same in-memory history, even when storage is blocked. */
  shareHistory(engine) {
    engine.recent = this.#recent;
    engine.views = this.#views;
  }

  /** Hands the engine the listener's choices. */
  #apply() {
    const engine = this.#engine;
    if (!engine) return;
    engine.shuffle = this.shuffle;
    engine.setPool(this.favoritesOnly ? this.favorites : null);
    engine.setHidden(this.disliked);
    this.#applyTimer();
  }

  /** Starts or stops the engine's clock, when what moves the show on has changed. */
  #applyTimer() {
    const engine = this.#engine;
    const byClock = this.mode === TIMER_CLOCK;
    if (engine && engine.auto !== byClock) engine.setAuto(byClock);
  }

  /** What a new MilkdropEngine should be built with, so the deck hears from it. */
  listeners() {
    return {
      onPreset: (name) => {
        if (name !== this.current) this.rememberPreset(name);
        this.current = name;
        if (name === this.#fromPeer) {
          this.#fromPeer = "";
          return;
        }
        if (this.#link) this.#link.send(name);
      },
      onNames: (names) => (this.names = names),
    };
  }

  /** @param {object} engine - the MilkdropEngine now on screen */
  attach(engine) {
    this.#engine = engine;
    // The show carries on from the preset the last engine left on
    engine.resume = this.current;
    // A new engine starts from what the last one, or the last visit, had shown
    this.shareHistory(engine);
    engine.auto = this.mode === TIMER_CLOCK;
    engine.shuffle = this.shuffle;
    engine.setPool(this.favoritesOnly ? this.favorites : null);
    engine.setHidden(this.disliked);
    engine.canAdvance = () => !this.#link || this.#link.leads();
    this.#followedId = undefined;
    this.#syncTick();
  }

  /**
   * The choreography is checked against the song only while the listener chose it: with the
   * clock or nothing moving the show on, there is nothing to check and nothing wakes up.
   */
  #syncTick() {
    const wanted = !!this.#engine && this.timer === TIMER_CHOREO;
    if (wanted === !!this.#choreoTick) return;
    clearInterval(this.#choreoTick);
    this.#choreoTick = wanted ? setInterval(() => this.#follow(), CHOREO_TICK_MS) : null;
    // Picked up again later: the song's place is learned afresh, so the time between counts as a seek
    this.#followedId = undefined;
  }

  /** @param {object} engine - the engine that is going away */
  detach(engine) {
    if (this.#engine !== engine) return;
    this.#engine = null;
    this.#syncTick();
  }

  /**
   * One check of the song against its choreography, many times a second while
   * a visualizer is on screen. Moves the show on when the song has just played
   * across a breakpoint.
   */
  #follow() {
    const engine = this.#engine;
    if (!engine) return;
    const trackId = this.#songId();
    const now = songTime();
    const exact = songTimeIsExact();
    // The sound moving to or from this device is a handover, not playing on: it counts as a seek,
    // so a breakpoint the glide already passed is not crossed a second time
    const sameSong = this.#followedId === trackId && this.#followedExact === exact;
    this.#followedExact = exact;
    // The open player asks for each song's lyrics itself, before this check comes round. With only
    // the dogs' stage on screen nothing has: they are asked for here, once for the song
    if (!sameSong && lyrics.trackId !== trackId) {
      lyrics.refreshList();
      lyrics.load(trackId);
    }
    // A new song can change what moves the show on: the engine's clock is kept in step
    this.#applyTimer();
    const from = this.#followedAt;
    this.#followedId = trackId;
    // A clock gliding ahead between another device's reports gets pulled back a little: the song
    // counts from the furthest point reached, so a breakpoint is never crossed twice. Further back is a
    // seek. This tab's own sound is never a guess: going back there is always a seek.
    const pulledBack = sameSong && !exact && now < from && from - now <= MAX_PLAYED_GAP_S;
    if (!pulledBack) this.#followedAt = now;
    if (this.mode !== TIMER_CHOREO || !sameSong || !audioCore.isPlaying) return;
    if (now <= from || now - from > MAX_PLAYED_GAP_S) return;
    if (!breakBetween(lyrics.breaks, from, now)) return;
    // A device following another waits for that one's choice instead of picking its own
    if (engine.canAdvance && !engine.canAdvance()) return;
    engine.advance(CHOREO_BLEND_SECONDS);
  }

  /**
   * The tether joined two devices, or parted them (null).
   * @param {{ send: (name: string) => void, leads: () => boolean } | null} link
   *   send: hands a preset name to the other device; leads: this device picks the next preset by itself
   */
  setLink(link) {
    this.#link = link;
    this.#fromPeer = "";
    // The device that leads tells the other where the show is, so both start in step
    if (link && link.leads() && this.current) link.send(this.current);
  }

  /**
   * The other device moved to a preset. Shown here at once, or as soon as
   * this device has it (presets arrive pack by pack), or when the visualizer
   * next starts.
   * @param {unknown} name
   */
  showFromPeer(name) {
    if (RETIRED.has(name) || typeof name !== "string" || !name || name.length > MAX_NAME_LENGTH || name === this.current) return;
    const engine = this.#engine;
    if (engine && engine.presets[name]) {
      this.#fromPeer = name;
      engine.loadPreset(name);
      return;
    }
    // Not on screen, or its pack has not loaded yet: the engine puts it on when it can,
    // and that is not sent back either
    this.#fromPeer = name;
    this.current = name;
    if (engine) engine.resume = name;
  }

  /** True while a visualizer is running and can be told what to show. */
  get live() {
    return !!this.#engine;
  }

  /** @param {string} name @returns {boolean} */
  isFavorite(name) {
    return this.favorites.includes(name);
  }

  /** @param {string} name @returns {boolean} */
  isDisliked(name) {
    return this.disliked.includes(name);
  }

  /** Hearts a preset, or takes the heart back. With no name, the one on screen. A hearted preset is no longer turned down. */
  toggleFavorite(name = this.current) {
    if (!name) return;
    if (this.isFavorite(name)) {
      this.favorites = this.favorites.filter((favorite) => favorite !== name);
    } else {
      this.favorites = [...this.favorites, name].slice(-MAX_FAVORITES);
      this.disliked = this.disliked.filter((other) => other !== name);
    }
    this.#save();
    this.#apply();
  }

  /**
   * Turns a preset down so the show never puts it on again, or lets it back in.
   * With no name, the one on screen, which then gives way to the next.
   * Turning a preset down takes its heart off.
   */
  toggleDislike(name = this.current) {
    if (!name) return;
    if (this.isDisliked(name)) {
      this.disliked = this.disliked.filter((other) => other !== name);
      this.#save();
      this.#apply();
      return;
    }
    this.disliked = [...this.disliked, name].slice(-MAX_DISLIKED);
    this.favorites = this.favorites.filter((favorite) => favorite !== name);
    this.#save();
    this.#apply();
    if (name === this.current) this.next();
  }

  setFavoritesOnly(on) {
    this.favoritesOnly = !!on;
    this.#save();
    this.#apply();
  }

  setShuffle(on) {
    this.shuffle = !!on;
    this.#save();
    this.#apply();
  }

  /** @param {string} mode - one of TIMER_MODES */
  setTimer(mode) {
    if (!TIMER_MODES.includes(mode)) return;
    this.timer = mode;
    this.#save();
    this.#apply();
    this.#syncTick();
  }

  /**
   * The timer button: steps to the next of TIMER_MODES. A song with no
   * choreography has only on and off: on keeps the choreography chosen for the
   * songs that have one, and goes by the clock for this one.
   * @returns {string} what moves the show on now, for the song playing
   */
  cycleTimer() {
    if (this.choreographed) this.setTimer(TIMER_MODES[(TIMER_MODES.indexOf(this.timer) + 1) % TIMER_MODES.length]);
    else this.setTimer(this.timer === TIMER_OFF ? TIMER_CHOREO : TIMER_OFF);
    return this.mode;
  }

  /** The next preset: random with shuffle on, else the next in the list. */
  next() {
    if (this.#engine) this.#engine.advance();
  }

  previous() {
    if (this.#engine) this.#engine.previous();
  }

  /** @param {string} name - puts that preset on screen */
  pick(name) {
    if (this.#engine) this.#engine.loadPreset(name);
  }
}

export const presetDeck = new PresetDeck();
