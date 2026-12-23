/**
 * lyricVideoSession.svelte.js
 * Everything the Lyric Video app is working on, in one place that outlives
 * the app's window: open Captions to fix a word and come back, and the file,
 * its lyrics, the look and a take that is still recording are all where they
 * were. The file, the lyrics and the settings are also kept in the browser
 * (lyricVideoKeep.js), so a reload brings them back too.
 *
 * A video runs from `from` to `to` (the end when 0). Where the browser has
 * the encoders it is drawn frame by frame, faster than the song plays and
 * whether or not the tab is in front (videoRenderer.js); elsewhere the song
 * plays through once and the screen is recorded (videoRecorder.js). Either
 * way the video is kept here until it is saved or replaced.
 *
 * The picture changes at the song's own moments (lyricVideoShow.js): at its
 * sections, each with a preset of its own if it was given one, or by a clock
 * counted in the song's time. The preview follows the same plan.
 */

import { CaptionsMedia, decodeSound } from "../captions/captionsMedia.svelte.js";
import { withBreak } from "../captions/captionsEdit.js";
import { resampleAudioBuffer } from "../../../lib/convert.js";
import { KIND_FILE, KIND_TRACK } from "../captions/captionsStore.js";
import { askCaptionsFor } from "../captions/captionsSongs.js";
import { lyrics as playerLyrics, LYRIC_FONTS, LYRIC_SIZES } from "../../../lib/lyrics.svelte.js";
import { splitLongLines, LYRICS_VERSION } from "../../../lib/lyricsFormat.js";
import { milkdropSupported } from "../../../lib/visualizer/MilkdropEngine.js";
import { presetDeck } from "../../../lib/visualizer/presetDeck.svelte.js";
import { openDogsPage } from "../../../lib/openDogsPage.js";
import { LyricVideoStage } from "./lyricVideoStage.js";
import { VideoRecorder, recordingFormat } from "./videoRecorder.js";
import { VideoRenderer, renderSetup, CAN_RENDER_FAST } from "./videoRenderer.js";
import { drawLyrics, drawPhoneGuides, lyricBox, MODE_WORDS, ALIGN_LEFT, ALIGN_CENTER, ALIGN_RIGHT } from "./lyricDraw.js";
import { sectionsOf, clockCuts, cutBetween, sectionAt, cleanCues, knownSettings, BLENDS, PRESETS_SONG, PRESETS_AUTO, PRESETS_ONE } from "./lyricVideoShow.js";
import { readKept, keep, readSettings, keepSettings, KEEP_MEDIA, KEEP_LYRICS } from "./lyricVideoKeep.js";
import { newerCaptions, songLyrics, readCaptionFile, seedCaptions, FROM_FILE, FROM_HERE } from "./lyricVideoLyrics.js";

/** The video's shapes: vertical for phones and stories, horizontal for screens, square for feeds. */
export const SHAPE_VERTICAL = "vertical";
export const SHAPES = [
  { id: SHAPE_VERTICAL, name: "Vertical", ratio: "9:16", width: 9, height: 16 },
  { id: "horizontal", name: "Horizontal", ratio: "16:9", width: 16, height: 9 },
  { id: "square", name: "Square", ratio: "1:1", width: 1, height: 1 },
];
/** Sharpness: the video's short side in pixels. */
export const QUALITIES = [
  { id: "720", name: "720p", short: 720 },
  { id: "1080", name: "1080p", short: 1080 },
];
/** How long each preset plays before the next, with presets on auto. */
export const AUTO_SECONDS = [10, 20, 30, 60];
/** Where the line sits: quick picks for its height and its side. The ids are the player's own (lib/lyrics.svelte.js LYRIC_PLACES). */
export const PLACES = [
  { id: "top", name: "Top", y: 0.14, align: ALIGN_CENTER },
  { id: "middle", name: "Middle", y: 0.5, align: ALIGN_CENTER },
  { id: "bottom", name: "Bottom", y: 0.8, align: ALIGN_CENTER },
  { id: "top-left", name: "Top left", y: 0.14, align: ALIGN_LEFT },
  { id: "top-right", name: "Top right", y: 0.14, align: ALIGN_RIGHT },
  { id: "bottom-left", name: "Bottom left", y: 0.8, align: ALIGN_LEFT },
];
/** The song may run on this far between two frames and still count as playing straight through: more is a seek. */
const MAX_PLAYED_GAP_S = 1.5;
/** A video waits this long at most for the last preset packs, so a section's own preset is there when its turn comes. */
const PACKS_TIMEOUT_MS = 8000;
/** Sound decoded at a higher rate than this is brought down to it: AAC in an .mp4 goes no higher on every player. */
const MAX_SAMPLE_RATE = 48000;
const MP4 = "mp4";
const PLAN_SUFFIX = " (lyric video plan).json";
const TICK_MS = 200;
/** Within this of the end counts as the end: a take never waits on the last few samples. */
const END_SLACK_S = 0.05;
const FIRST_FRAME_TIMEOUT_MS = 4000;
const UNSAFE_FILENAME_CHARS = /[\\/:*?"<>|]+/g;
const EXTENSION = /\.[^.]+$/;
const CAPTIONS_APP = "captions";
export const APP_ID = "lyricvideo";
const DEFAULT_LOOK = {
  y: 0.8,
  align: ALIGN_CENTER,
  font: LYRIC_FONTS[0].id,
  scale: 1,
  color: "#ffffff",
  mode: MODE_WORDS,
  caps: false,
  shadow: true,
  shown: true,
  /** On a vertical video: kept clear of what Reels and TikTok lay over a clip. */
  safe: true,
};
const DEFAULT_SETTINGS = {
  shape: SHAPES[0].id,
  quality: QUALITIES[1].id,
  presets: PRESETS_SONG,
  preset: "",
  autoSeconds: 30,
  blend: BLENDS[1].id,
  hear: true,
  /** The preview shades the places phone video apps cover. */
  guides: false,
};
const NO_VIDEO_HERE = "This browser can't make videos. Try a recent Chrome, Edge, Firefox or Safari.";
const NO_MILKDROP = "This browser can't run the visualizer (it needs WebGL 2).";
const CANNOT_READ_CAPTIONS = "Nothing timed could be read from that file. Captions takes .srt, .vtt, .lrc or Captions' own .json.";
const NOT_KEPT = "Your browser wouldn't keep this file, so it will be gone after a reload.";
const EMPTY_TAKE = "That take came out empty. Try once more, with this tab in front while it records.";
const FAST_FAILED = "This browser's video encoder gave up part way. Press Make the video again: it will record as the song plays instead.";
const FAST_FAILED_FOR_GOOD = "This browser's video encoder gave up part way, and it has no other way to make a video.";
const PULLED = "Lyrics updated from Captions.";

/** First visit: the line looks the way the listener set it for the player (Settings, Lyrics). */
function lookFromPlayer() {
  const place = PLACES.find((entry) => entry.id === playerLyrics.place);
  const size = LYRIC_SIZES.find((entry) => entry.id === playerLyrics.size);
  const spot = place || PLACES[2];
  return { y: spot.y, align: spot.align, font: playerLyrics.font, scale: size ? size.scale : 1 };
}

class LyricVideoSession {
  media = new CaptionsMedia();
  /** @type {import("./lyricVideoLyrics.js").VideoSource | null} */
  source = $state(null);
  /** @type {import("../../../lib/lyricsFormat.js").Lyrics | null} the lyrics as given: for Captions and saving */
  lyrics = $state.raw(null);
  /** @type {import("../../../lib/lyricsFormat.js").LyricLine[]} the same, cut into one-row lines: what is drawn */
  rows = $state.raw([]);
  /** FROM_FILE, FROM_CAPTIONS or FROM_PUBLISHED; "" without lyrics. */
  lyricsFrom = $state("");
  look = $state({ ...DEFAULT_LOOK });
  settings = $state({ ...DEFAULT_SETTINGS });
  /** Where the take starts and ends, in seconds; `to` 0 means the end. */
  from = $state(0);
  to = $state(0);
  /** A video is being made, either way. */
  recording = $state(false);
  /** It is being made the fast way: drawn frame by frame, the song not playing. */
  rendering = $state(false);
  /** The fast way is there to use. Off where the browser lacks the encoders, and after they failed once. */
  fast = $state(CAN_RENDER_FAST);
  /** 0 to 1: how far through the video. */
  progress = $state(0);
  /** Section key -> the preset that section shows (lyricVideoShow.js). */
  cues = $state.raw({});
  /** The song's sections: the opening, then one from each breakpoint. */
  sections = $derived.by(() => sectionsOf(this.breaks, this.cues, this.media.duration));
  /** The moments the picture changes, the way the settings say. */
  cuts = $derived.by(() => {
    if (this.showMode === PRESETS_SONG) return this.sections.slice(1);
    if (this.showMode === PRESETS_AUTO) return clockCuts(this.from, this.end, this.settings.autoSeconds);
    return [];
  });
  /** @type {{ url: string, name: string, size: number, blob: Blob } | null} the last take */
  result = $state(null);
  note = $state("");
  error = $state("");
  /** The presets that have loaded, for the picker. */
  presetNames = $state.raw([]);
  presetOn = $state("");
  /** The file and lyrics kept from last time are back (or there were none). */
  ready = $state(false);
  canRecord = $state(CAN_RENDER_FAST || recordingFormat() !== null);
  canVisualize = milkdropSupported();

  lyricsAt = 0;
  /** @type {LyricVideoStage | null} */
  stage = null;
  /** @type {VideoRecorder | null} */
  #recorder = null;
  /** @type {VideoRenderer | null} */
  #renderer = null;
  #timer = null;
  #restoring = null;
  /** The app is on screen. */
  #shown = false;
  /** The moment being drawn while a video is made the fast way; null when the sound's own clock is the time. */
  #clock = null;
  /** Where the song was at the frame before: the picture changes when it plays across a cut. */
  #followedAt = 0;
  /** The open file's sound, decoded for the fast way, and the file it was decoded from. */
  #sound = null;
  #soundOf = null;

  constructor() {
    const kept = readSettings();
    if (kept.look && typeof kept.look === "object") this.look = { ...DEFAULT_LOOK, ...kept.look };
    else this.look = { ...DEFAULT_LOOK, ...lookFromPlayer() };
    if (kept.settings && typeof kept.settings === "object") this.settings = { ...DEFAULT_SETTINGS, ...kept.settings };
  }

  /** @returns {{ width: number, height: number }} the video's size in pixels, even numbers (encoders want them) */
  get size() {
    const shape = SHAPES.find((entry) => entry.id === this.settings.shape) || SHAPES[0];
    const quality = QUALITIES.find((entry) => entry.id === this.settings.quality) || QUALITIES[1];
    const unit = quality.short / Math.min(shape.width, shape.height);
    const even = (value) => Math.round(value / 2) * 2;
    return { width: even(shape.width * unit), height: even(shape.height * unit) };
  }

  /** @returns {number} where the take ends */
  get end() {
    return this.to > this.from ? this.to : this.media.duration;
  }

  /** @returns {number[]} the song's breakpoints: where its sections start */
  get breaks() {
    return (this.lyrics && this.lyrics.b) || [];
  }

  /** @returns {string} what moves the picture on. A song with no sections goes by the clock instead. */
  get showMode() {
    return this.settings.presets === PRESETS_SONG && !this.breaks.length ? PRESETS_AUTO : this.settings.presets;
  }

  /** @returns {boolean} true when the line is being kept clear of what phone video apps cover */
  get keptSafe() {
    return this.look.safe && this.settings.shape === SHAPE_VERTICAL;
  }

  /** Brings back last time's file and lyrics, once. */
  restore() {
    if (!this.#restoring) this.#restoring = this.#restore();
    return this.#restoring;
  }

  async #restore() {
    const [media, kept] = await Promise.all([readKept(KEEP_MEDIA), readKept(KEEP_LYRICS)]);
    if (media && media.blob && media.source) {
      const opened = await this.media.openBlob(media.blob, media.source.name);
      if (opened) {
        this.source = media.source;
        this.from = media.from || 0;
        this.to = media.to || 0;
      }
    }
    if (this.source && kept && kept.lyrics) this.#setLyrics(kept.lyrics, kept.from, kept.at, { store: false, cues: kept.cues });
    this.ready = true;
    this.pullFromCaptions();
  }

  /** The stage, made on first use: it needs the page's document. */
  #stage() {
    if (this.stage) return this.stage;
    this.stage = new LyricVideoStage((ctx, width, height) => this.#drawOverlay(ctx, width, height), {
      onPreset: (name) => {
        if (name !== this.presetOn) presetDeck.rememberPreset(name);
        this.presetOn = name;
      },
      onNames: (names) => (this.presetNames = names),
    });
    return this.stage;
  }

  /** @returns {HTMLCanvasElement} the finished frame, to put on the page */
  canvas() {
    return this.#stage().output;
  }

  /** The app is on screen with a file open: the visualizer runs. */
  show() {
    this.#shown = true;
    if (!this.media.el || !this.canVisualize) return;
    const stage = this.#stage();
    const { width, height } = this.size;
    stage.setSize(width, height);
    stage.connect(this.media.el);
    stage.hear(this.settings.hear || !this.recording);
    stage.start((engine) => this.#setUpEngine(engine));
  }

  /** The app was left: the visualizer stops, unless a take is recording. Playing sound pauses. */
  hide() {
    this.#shown = false;
    if (this.recording) return;
    this.media.pause();
    if (this.stage) this.stage.stop();
  }

  #setUpEngine(engine) {
    presetDeck.shareHistory(engine);
    engine.resume = this.settings.preset || presetDeck.current;
    this.#applyDeck(engine);
    // The picture changes at the song's moments (#follow), never by the engine's own wall clock
    engine.auto = false;
  }

  /** @returns {number} where the song is: the frame being drawn while a video is made the fast way, else the sound's own clock */
  #now() {
    return this.#clock === null ? this.media.now() : this.#clock;
  }

  /**
   * Once a frame: moves the picture on when the song has just played across a cut. A jump
   * (a seek, a tap on a section) crosses nothing; the section landed in shows its own preset.
   * @param {number} now - where the song is
   */
  #follow(now) {
    const engine = this.stage && this.stage.engine;
    const from = this.#followedAt;
    this.#followedAt = now;
    if (!engine || now === from) return;
    if (now < from || now - from > MAX_PLAYED_GAP_S) {
      this.#showSection(now);
      return;
    }
    const cut = cutBetween(this.cuts, from, now);
    if (!cut) return;
    const blend = (BLENDS.find((entry) => entry.id === this.settings.blend) || BLENDS[1]).seconds;
    if (cut.preset && engine.presets[cut.preset]) engine.loadPreset(cut.preset, blend);
    else engine.advance(blend);
  }

  /** Puts on the preset of the section a moment falls in, when it has one of its own. @param {number} seconds */
  #showSection(seconds) {
    const engine = this.stage && this.stage.engine;
    if (!engine || this.showMode !== PRESETS_SONG) return;
    const preset = sectionAt(this.sections, seconds).preset;
    if (preset && preset !== engine.current && engine.presets[preset]) engine.loadPreset(preset, 0);
  }

  /** The player's preset choices, shared with it both ways: hearts, presets turned down, favourites only, shuffle. */
  #applyDeck(engine) {
    engine.shuffle = presetDeck.shuffle;
    engine.setHidden(presetDeck.disliked);
    engine.setPool(presetDeck.favoritesOnly ? presetDeck.favorites : null);
  }

  /** Hearts the preset on screen, or takes the heart back. The player's list is the same list. */
  likePreset() {
    if (!this.presetOn) return;
    presetDeck.toggleFavorite(this.presetOn);
    if (this.stage && this.stage.engine) this.#applyDeck(this.stage.engine);
  }

  /** Turns the preset on screen down (the show moves on and never comes back to it), or lets it back in. */
  dislikePreset() {
    const engine = this.stage && this.stage.engine;
    if (!this.presetOn || !engine) return;
    const turningDown = !presetDeck.isDisliked(this.presetOn);
    presetDeck.toggleDislike(this.presetOn);
    this.#applyDeck(engine);
    if (turningDown) this.stepPreset("next");
  }

  /** @param {boolean} on - only the hearted presets, here and in the player */
  setFavoritesOnly(on) {
    presetDeck.setFavoritesOnly(on);
    if (this.stage && this.stage.engine) this.#applyDeck(this.stage.engine);
  }

  #drawOverlay(ctx, width, height) {
    const now = this.#now();
    this.#follow(now);
    if (this.look.shown && this.rows.length) {
      const font = LYRIC_FONTS.find((entry) => entry.id === this.look.font) || LYRIC_FONTS[0];
      const look = { ...this.look, fontStack: font.stack, box: lyricBox(this.keptSafe, this.look.y) };
      drawLyrics(ctx, width, height, this.rows, now, look, !this.media.playing && !this.recording);
    }
    // The guides are for the eye, never for the video
    if (this.settings.guides && !this.recording && this.settings.shape === SHAPE_VERTICAL) drawPhoneGuides(ctx, width, height);
  }

  #saveSettings() {
    keepSettings({ look: this.look, settings: this.settings });
  }

  /** @param {Partial<typeof DEFAULT_LOOK>} patch */
  setLook(patch) {
    this.look = { ...this.look, ...patch };
    this.#saveSettings();
  }

  /** @param {Partial<typeof DEFAULT_SETTINGS>} patch */
  setSettings(patch) {
    this.settings = { ...this.settings, ...patch };
    this.#saveSettings();
    const engine = this.stage && this.stage.engine;
    if (this.stage) {
      const { width, height } = this.size;
      this.stage.setSize(width, height);
      this.stage.hear(this.settings.hear || !this.recording);
    }
    if (engine && "preset" in patch && patch.preset && patch.preset !== engine.current) engine.loadPreset(patch.preset);
  }

  /** The visualizer's next or previous preset, or a random one. @param {"next" | "previous" | "random"} step */
  stepPreset(step) {
    const engine = this.stage && this.stage.engine;
    if (!engine) return;
    if (step === "random") engine.random();
    else engine[step]();
    this.setSettings({ preset: engine.current });
  }

  /** @param {number} from @param {number} to - 0 for the end */
  setRange(from, to) {
    this.from = Math.max(0, from);
    this.to = to > this.from ? to : 0;
    if (this.source) this.#keepMedia();
  }

  #keepMedia() {
    return keep(KEEP_MEDIA, { blob: this.media.blob, source: $state.snapshot(this.source), from: this.from, to: this.to });
  }

  /**
   * @param {import("../../../lib/lyricsFormat.js").Lyrics | null} lyrics
   * @param {string} from
   * @param {number} at - when they last changed
   * @param {{ store?: boolean, cues?: any }} [more] - store: false when they came from the browser's own keep;
   *   cues: the sections' presets to go with them (the ones there are, by default). Cues for sections the lyrics lack are dropped.
   */
  #setLyrics(lyrics, from, at, more = {}) {
    this.lyrics = lyrics;
    this.rows = lyrics ? splitLongLines(lyrics).lines : [];
    this.lyricsFrom = lyrics ? from : "";
    this.lyricsAt = at;
    this.cues = cleanCues(more.cues || this.cues, this.breaks);
    if (more.store !== false) this.#keepLyrics();
  }

  #keepLyrics() {
    return keep(KEEP_LYRICS, this.lyrics ? { lyrics: this.lyrics, from: this.lyricsFrom, at: this.lyricsAt, cues: this.cues } : null);
  }

  /** The song's breakpoints become these: the words stay as they are. @param {number[]} breaks */
  #setBreaks(breaks) {
    const lines = this.lyrics ? this.lyrics.lines : [];
    const lyrics = lines.length || breaks.length ? { v: LYRICS_VERSION, lines, b: breaks } : null;
    this.#setLyrics(lyrics, this.lyricsFrom || FROM_HERE, Date.now());
  }

  /** A new section starts at a moment of the song: where it is now, unless told. @param {number} [seconds] */
  addCut(seconds = this.media.now()) {
    if (this.recording) return;
    const breaks = withBreak(this.breaks, seconds);
    if (breaks !== this.breaks) this.#setBreaks(breaks);
  }

  /** A section joins the one before it. @param {number} at - where the section starts */
  removeCut(at) {
    if (this.recording) return;
    this.#setBreaks(this.breaks.filter((time) => time !== at));
  }

  /**
   * Gives a section a preset of its own, or ("") takes it back.
   * @param {string} key - the section's key
   * @param {string} preset
   */
  setCue(key, preset) {
    const cues = { ...this.cues, [key]: preset };
    if (!preset) delete cues[key];
    this.cues = cleanCues(cues, this.breaks);
    this.#keepLyrics();
    // The section the song is in shows its new preset at once
    if (preset && sectionAt(this.sections, this.#now()).key === key) this.#showSection(this.#now());
  }

  /** Lets go of the file, its lyrics and the last take. */
  clear() {
    if (this.recording) return;
    this.media.close();
    if (this.stage) this.stage.stop();
    this.source = null;
    this.from = 0;
    this.to = 0;
    this.#sound = null;
    this.#soundOf = null;
    this.#setLyrics(null, "", 0, { cues: {} });
    this.#dropResult();
    this.note = "";
    this.error = "";
    keep(KEEP_MEDIA, null);
  }

  /**
   * @param {Blob} blob
   * @param {import("./lyricVideoLyrics.js").VideoSource} source
   * @returns {Promise<boolean>}
   */
  async #open(blob, source) {
    if (this.recording) return false;
    this.clear();
    if (!(await this.media.openBlob(blob, source.name))) return false;
    this.source = source;
    this.note = (await this.#keepMedia()) ? "" : NOT_KEPT;
    return true;
  }

  /** Any audio file, or a video whose sound is used. @param {File} file */
  async openFile(file) {
    if (!(await this.#open(file, { kind: KIND_FILE, name: file.name, trackId: "" }))) return;
    this.pullFromCaptions();
  }

  /** A song from the music player. @param {{ id: string, title: string, src?: string, instrumental?: string }} track */
  async openTrack(track) {
    if (this.recording) return;
    this.clear();
    this.media.loading = true;
    let blob = null;
    try {
      const response = await fetch(track.src || track.instrumental);
      if (response.ok) blob = await response.blob();
    } catch (e) {
      blob = null;
    }
    this.media.loading = false;
    if (!blob) {
      this.media.error = "Could not load that song's audio. Check the connection and try again.";
      return;
    }
    const source = { kind: KIND_TRACK, name: track.title, trackId: track.id };
    if (!(await this.#open(blob, source))) return;
    if (this.pullFromCaptions()) return;
    const found = await songLyrics(track.id);
    if (found && this.source && this.source.trackId === track.id) this.#setLyrics(found.lyrics, found.from, found.at);
  }

  /**
   * A caption file's words become the lyrics, and its breakpoints the song's sections (a file
   * without any leaves the sections there are). A plan saved from here also brings back each
   * section's preset and how the video was set up.
   * @param {File} file
   */
  async importCaptions(file) {
    const found = await readCaptionFile(file);
    if (!found) {
      this.error = CANNOT_READ_CAPTIONS;
      return;
    }
    this.error = "";
    const breaks = found.lyrics.b || this.breaks;
    const lyrics = breaks.length ? { ...found.lyrics, b: breaks } : found.lyrics;
    const plan = found.video && typeof found.video === "object" ? found.video : null;
    this.#setLyrics(lyrics, FROM_FILE, Date.now(), { cues: plan ? plan.cues : this.cues });
    if (!plan) return;
    this.setLook(knownSettings(DEFAULT_LOOK, plan.look));
    this.setSettings(knownSettings(DEFAULT_SETTINGS, plan.settings));
  }

  /**
   * Everything the video is made from but the sound, as one file to keep or hand on: the words and
   * their times, the sections, each section's preset, the look and the settings. Opened here again
   * as a caption file, it sets all of it back; Captions and the player read its words and sections.
   * @returns {{ name: string, text: string }}
   */
  planFile() {
    const lyrics = this.lyrics || { v: LYRICS_VERSION, lines: [] };
    const plan = { ...lyrics, video: { cues: this.cues, look: this.look, settings: this.settings } };
    return { name: this.#baseName() + PLAN_SUFFIX, text: JSON.stringify(plan) };
  }

  /** Takes the words off the video. Its sections stay. */
  removeLyrics() {
    const breaks = this.breaks;
    this.#setLyrics(breaks.length ? { v: LYRICS_VERSION, lines: [], b: breaks } : null, this.lyricsFrom, Date.now());
  }

  /** @returns {boolean} true when Captions had newer words for this file, now taken */
  pullFromCaptions() {
    if (!this.source) return false;
    const found = newerCaptions(this.source, this.lyricsAt);
    if (!found) return false;
    this.#setLyrics(found.lyrics, found.from, found.at);
    this.note = PULLED;
    return true;
  }

  /** Opens this file in Captions to edit its words; Captions offers the way back. */
  editInCaptions() {
    if (!this.source || this.recording) return;
    seedCaptions(this.source, this.lyrics, this.lyricsAt);
    this.media.pause();
    if (this.source.kind === KIND_TRACK) askCaptionsFor(this.source.trackId, APP_ID);
    else askCaptionsFor("", APP_ID, { blob: this.media.blob, name: this.source.name });
    openDogsPage({ app: CAPTIONS_APP, force: true });
  }

  /**
   * Makes the video, from `from` to the end (or `to`): drawn frame by frame where the browser
   * has the encoders, else recorded while the song plays through once.
   */
  async startTake() {
    if (this.recording || !this.canRecord || !this.media.el || !this.stage || !this.stage.engine) return;
    this.stage.wake();
    this.#dropResult();
    this.error = "";
    this.note = "";
    this.recording = true;
    this.progress = 0;
    this.media.pause();
    const fast = this.fast ? await this.#fastSetup() : null;
    // Stopped, or the app closed, while the sound was being read
    if (!this.recording) return;
    if (fast) await this.#render(fast);
    else await this.#record();
  }

  /**
   * What the fast way needs: the song decoded, and encoder settings this browser takes for this video.
   * @returns {Promise<{ sound: AudioBuffer, setup: object } | null>} null when it cannot be done here: the video is recorded instead
   */
  async #fastSetup() {
    const blob = this.media.blob;
    if (this.#soundOf !== blob) {
      let sound = await decodeSound(blob);
      if (sound && sound.sampleRate > MAX_SAMPLE_RATE) sound = await resampleAudioBuffer(sound, MAX_SAMPLE_RATE);
      this.#sound = sound;
      this.#soundOf = blob;
    }
    if (!this.#sound) return null;
    const { width, height } = this.size;
    const setup = await renderSetup(width, height, this.#sound.sampleRate);
    return setup ? { sound: this.#sound, setup } : null;
  }

  /** The picture the video opens on: the one preset to hold, or the first section's own. */
  #openShow() {
    const engine = this.stage.engine;
    this.#followedAt = this.from;
    if (this.showMode !== PRESETS_ONE) {
      this.#showSection(this.from);
      return;
    }
    const preset = this.settings.preset;
    if (preset && preset !== engine.current && engine.presets[preset]) engine.loadPreset(preset, 0);
  }

  /**
   * The fast way: every frame drawn for its own moment and encoded, the song never playing.
   * @param {{ sound: AudioBuffer, setup: object }} fast
   */
  async #render(fast) {
    const stage = this.stage;
    const engine = stage.engine;
    this.rendering = true;
    // A section's own preset may be in a pack that is still on its way
    if (engine.allPacks) await Promise.race([engine.allPacks, new Promise((resolve) => setTimeout(resolve, PACKS_TIMEOUT_MS))]);
    let video = null;
    if (this.recording && stage.engine === engine) {
      engine.freeze();
      this.#clock = this.from;
      this.#openShow();
      this.#renderer = new VideoRenderer({
        canvas: stage.output,
        sound: fast.sound,
        from: this.from,
        to: this.end,
        setup: fast.setup,
        draw: (seconds, step, levels) => {
          this.#clock = seconds;
          engine.drawFrame({ elapsedTime: step, audioLevels: levels });
        },
        onProgress: (share) => (this.progress = share),
      });
      video = await this.#renderer.run();
      engine.thaw();
    }
    this.#renderer = null;
    this.#clock = null;
    this.rendering = false;
    this.recording = false;
    // The app was left while the video was made: the visualizer has no one to draw for
    if (!this.#shown) stage.stop();
    if (video) {
      this.#keepResult(video, MP4);
      return;
    }
    // The encoders failed: the next video is recorded as the song plays, where the browser can
    this.fast = false;
    this.canRecord = recordingFormat() !== null;
    this.error = this.canRecord ? FAST_FAILED : FAST_FAILED_FOR_GOOD;
  }

  /** The other way: the song plays through once, and the picture and the sound are recorded as they go. */
  async #record() {
    const stage = this.stage;
    const el = this.media.el;
    if (recordingFormat() === null) {
      this.recording = false;
      this.error = NO_VIDEO_HERE;
      return;
    }
    stage.hear(this.settings.hear);
    this.media.seek(this.from);
    this.#openShow();
    const playing = new Promise((resolve) => {
      el.addEventListener("playing", resolve, { once: true });
      setTimeout(resolve, FIRST_FRAME_TIMEOUT_MS);
    });
    this.media.play();
    await playing;
    if (!this.recording) return;
    this.#recorder = new VideoRecorder(stage.output, stage.record.stream);
    this.#recorder.start();
    this.#timer = setInterval(() => this.#tick(), TICK_MS);
  }

  /** A recorded take is over at its end, when the sound ends, or when it is paused. */
  #tick() {
    const end = this.end;
    const now = this.media.now();
    this.progress = end > this.from ? Math.min(1, (now - this.from) / (end - this.from)) : 0;
    if (now >= end - END_SLACK_S || !this.media.playing) this.stopTake();
  }

  /** Ends the video here and keeps what there is of it. Safe to call when none is being made. */
  async stopTake() {
    if (!this.recording) return;
    // The fast way finishes up by itself once its renderer is told to stop
    if (this.#renderer) {
      this.#renderer.stop();
      return;
    }
    this.recording = false;
    clearInterval(this.#timer);
    this.media.pause();
    if (this.stage) this.stage.hear(true);
    const recorder = this.#recorder;
    this.#recorder = null;
    // Stopped before anything started: nothing to keep, nothing wrong
    if (!recorder) return;
    const video = await recorder.stop();
    if (!this.#shown && this.stage) this.stage.stop();
    if (!video) {
      this.error = EMPTY_TAKE;
      return;
    }
    this.#keepResult(video, recorder.format.extension);
  }

  /** @returns {string} the open file's name without its ending, safe as a file name */
  #baseName() {
    return (this.source ? this.source.name.replace(EXTENSION, "") : "lyric video").replace(UNSAFE_FILENAME_CHARS, " ").trim();
  }

  /** @param {Blob} video @param {string} extension */
  #keepResult(video, extension) {
    this.result = { url: URL.createObjectURL(video), name: `${this.#baseName()} (lyric video).${extension}`, size: video.size, blob: video };
  }

  #dropResult() {
    if (this.result) URL.revokeObjectURL(this.result.url);
    this.result = null;
  }

  /** Why nothing can be made here, or "". */
  get unsupported() {
    if (!this.canVisualize) return NO_MILKDROP;
    return this.canRecord ? "" : NO_VIDEO_HERE;
  }
}

export const session = new LyricVideoSession();
