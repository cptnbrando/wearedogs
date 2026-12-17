/**
 * captionsProject.svelte.js
 * The captions being worked on in the Captions app: the lines, which word is
 * selected, tap along's place, the song's breakpoints (where the visualizer
 * changes preset), undo, and saving to the device as you go.
 *
 * Every change goes through a method here, so each one can be undone and each
 * one is saved (captionsStore.js) a moment later. The changes themselves are
 * the plain functions of captionsEdit.js.
 */
import * as edit from "./captionsEdit.js";
import { cleanBreaks } from "../../../lib/lyricsFormat.js";
import { saveProject, loadProject, projectKey } from "./captionsStore.js";
import { timeWrittenWords } from "./captionsAlign.js";

const MAX_UNDO = 60;
/** Two breakpoints closer than this are the same moment (times are kept to the hundredth). */
const BREAK_SAME_S = 0.005;
const SAVE_DELAY_MS = 700;

export class CaptionsProject {
  /** What the captions belong to: a file's name or a song's title. */
  name = $state("");
  /** captionsStore.js KIND_FILE or KIND_TRACK. */
  kind = $state("");
  /** The song's id in the player, when the source is a song. */
  trackId = $state("");
  /** @type {import("./captionsEdit.js").Line[]} */
  lines = $state([]);
  /** @type {import("./captionsEdit.js").Spot | null} the selected word */
  sel = $state(null);
  /**
   * The song's breakpoints, in order: the moments the visualizer moves on to
   * its next preset. They go out with the lyrics (lib/lyricsFormat.js, `b`).
   * @type {number[]}
   */
  breaks = $state.raw([]);
  /** The selected breakpoint's place in `breaks`, -1 for none. A word and a breakpoint are never selected together. */
  breakSel = $state(-1);
  /** Goes up with every change: the waveform redraws when it moves. */
  rev = $state(0);
  /** Tap along is listening for taps. */
  tapping = $state(false);
  /** @type {import("./captionsEdit.js").Spot | null} the word the next tap stamps */
  cursor = $state(null);
  canUndo = $state(false);
  /** False when the browser would not store the last change. */
  stored = $state(true);
  /**
   * Write's text while it is being edited, and the text it started from. Kept
   * with the project, so the edit outlives the Write tab, the app closing and
   * a reload until it is put in or thrown away. Both "" when nothing is being edited.
   */
  draft = $state("");
  draftBase = $state("");

  counts = $derived(edit.countWords(this.lines));
  selected = $derived(edit.wordAt(this.lines, this.sel));

  key = "";
  #undo = [];
  #saveTimer = null;
  #textSpot = "";

  /**
   * Starts on a source, bringing back what was saved for it on this device.
   * @param {{ kind: string, id: string, name: string, trackId?: string }} source
   */
  open(source) {
    this.flush();
    this.key = projectKey(source.kind, source.id);
    this.kind = source.kind;
    this.name = source.name;
    this.trackId = source.trackId || "";
    const kept = loadProject(this.key);
    this.lines = kept ? edit.linesFromStored(kept.lines) : [];
    this.breaks = cleanBreaks(kept && kept.breaks);
    this.breakSel = -1;
    const keptDraft = kept && kept.draft;
    const hasDraft = !!keptDraft && typeof keptDraft.text === "string" && typeof keptDraft.base === "string";
    this.draft = hasDraft ? keptDraft.text : "";
    this.draftBase = hasDraft ? keptDraft.base : "";
    this.sel = null;
    this.cursor = null;
    this.tapping = false;
    this.#undo = [];
    this.canUndo = false;
    this.rev++;
  }

  /** Saves now, if a save is waiting. */
  flush() {
    if (!this.#saveTimer) return;
    clearTimeout(this.#saveTimer);
    this.#save();
  }

  /** @returns {import("./captionsStore.js").StoredProject} the project as it is stored, on the device or in the cloud */
  snapshot() {
    const draft = this.draft !== this.draftBase ? { text: this.draft, base: this.draftBase } : null;
    return { key: this.key, name: this.name, kind: this.kind, trackId: this.trackId, at: Date.now(), lines: edit.linesToStored(this.lines), breaks: this.breaks, draft };
  }

  /**
   * A snapshot's lines and breakpoints replace what is here (Undo brings it back).
   * @param {any[]} stored - lines as linesToStored() gave them
   * @param {any} [breaks] - the snapshot's breakpoints
   */
  useStored(stored, breaks) {
    this.replaceLines(edit.linesFromStored(stored), cleanBreaks(breaks));
  }

  #save() {
    this.#saveTimer = null;
    if (!this.key) return;
    this.stored = saveProject(this.snapshot());
  }

  #touch() {
    this.rev++;
    this.#queueSave();
  }

  #queueSave() {
    clearTimeout(this.#saveTimer);
    this.#saveTimer = setTimeout(() => this.#save(), SAVE_DELAY_MS);
  }

  /**
   * Write's text changed, or was put in or thrown away ("", "").
   * @param {string} text - the text as edited
   * @param {string} base - the lines' text it was edited from
   */
  setDraft(text, base) {
    const editing = text !== base;
    this.draft = editing ? text : "";
    this.draftBase = editing ? base : "";
    this.#queueSave();
  }

  #remember() {
    this.#undo.push(JSON.stringify({ lines: edit.linesToStored(this.lines), sel: this.sel, breaks: this.breaks }));
    if (this.#undo.length > MAX_UNDO) this.#undo.shift();
    this.canUndo = true;
  }

  /** One undoable change. */
  #change(job) {
    this.#remember();
    this.#textSpot = "";
    job();
    this.sel = edit.clampSpot(this.lines, this.sel);
    this.#touch();
  }

  undo() {
    const last = this.#undo.pop();
    this.canUndo = this.#undo.length > 0;
    if (!last) return;
    const kept = JSON.parse(last);
    this.lines = edit.linesFromStored(kept.lines);
    this.sel = edit.clampSpot(this.lines, kept.sel);
    this.breaks = cleanBreaks(kept.breaks);
    this.breakSel = -1;
    this.cursor = null;
    this.tapping = false;
    this.#textSpot = "";
    this.#touch();
  }

  /** @returns {import("../../../lib/lyricsFormat.js").Lyrics | null} what is timed so far, as lyrics */
  lyrics() {
    return edit.toLyrics(this.lines, this.breaks);
  }

  /** @param {import("./captionsEdit.js").Spot | null} spot */
  select(spot) {
    this.sel = edit.clampSpot(this.lines, spot);
    this.#textSpot = "";
    if (this.sel) this.breakSel = -1;
  }

  /** @param {number} index - the breakpoint to select, -1 for none */
  selectBreak(index) {
    this.breakSel = index >= 0 && index < this.breaks.length ? index : -1;
    if (this.breakSel === -1) return;
    this.sel = null;
    this.#textSpot = "";
  }

  /**
   * Puts a breakpoint at a moment (the playhead) and selects it. Where there
   * already is one, that one is selected.
   * @param {number} seconds
   * @returns {boolean} false when the song already has as many as it can keep (MAX_BREAKS)
   */
  addBreak(seconds) {
    const next = edit.withBreak(this.breaks, seconds);
    if (next !== this.breaks) this.#change(() => (this.breaks = next));
    const at = edit.breakNear(this.breaks, seconds);
    this.selectBreak(at);
    return at !== -1;
  }

  /**
   * A breakpoint at a moment (a word's time) goes in, or comes out when one is there.
   * @param {number} seconds
   */
  toggleBreak(seconds) {
    const at = edit.breakNear(this.breaks, seconds);
    if (at !== -1) return this.removeBreak(at);
    this.#change(() => (this.breaks = edit.withBreak(this.breaks, seconds)));
  }

  /** @param {number} [index] - the breakpoint to take out: the selected one by default */
  removeBreak(index = this.breakSel) {
    if (index < 0 || index >= this.breaks.length) return;
    this.#change(() => (this.breaks = this.breaks.filter((time, i) => i !== index)));
    this.breakSel = -1;
  }

  /**
   * @param {number} seconds - the selected breakpoint's new time
   * @param {boolean} [continued] - part of a drag already under way: nothing new to undo
   * @returns {boolean} false when it did not move (nothing selected, or another breakpoint is there)
   */
  setBreakTime(seconds, continued = false) {
    if (this.breakSel === -1) return false;
    const moved = edit.roundTime(Math.max(0, seconds));
    // Where it already is: nothing changes, and nothing goes on the undo list
    if (moved === this.breaks[this.breakSel]) return false;
    // Landing on another breakpoint would merge the two: it stays where it was instead
    const others = this.breaks.filter((time, i) => i !== this.breakSel);
    if (edit.breakNear(others, moved, BREAK_SAME_S) !== -1) return false;
    const move = () => {
      this.breaks = cleanBreaks(this.breaks.filter((time, i) => i !== this.breakSel).concat(moved));
      this.breakSel = this.breaks.indexOf(moved);
    };
    if (continued) {
      move();
      this.#touch();
    } else {
      this.#change(move);
    }
    return true;
  }

  /** @param {number} delta - seconds to move the selected breakpoint by */
  nudgeBreak(delta) {
    if (this.breakSel !== -1) this.setBreakTime(this.breaks[this.breakSel] + delta);
  }

  /** @param {number[]} breaks - they replace every breakpoint here (Undo brings them back) */
  setBreaks(breaks) {
    this.#change(() => (this.breaks = cleanBreaks(breaks)));
    this.breakSel = -1;
  }

  /** Selects the word before (-1) or after (1) the selected one. */
  step(direction) {
    if (!this.lines.length) return;
    if (!this.sel) return this.select({ li: 0, wi: 0 });
    const next = direction < 0 ? edit.spotBefore(this.lines, this.sel) : edit.spotAfter(this.lines, this.sel);
    if (next) this.select(next);
  }

  /**
   * Replaces everything: an import, pasted words, or a transcription.
   * @param {import("./captionsEdit.js").Line[]} lines
   * @param {number[] | null} [breaks] - breakpoints that came with the lines; null keeps the ones here
   */
  replaceLines(lines, breaks = null) {
    this.#change(() => {
      this.lines = lines;
      if (breaks) this.breaks = cleanBreaks(breaks);
      this.breakSel = -1;
      this.sel = null;
      this.cursor = null;
      this.tapping = false;
    });
  }

  /**
   * The lines as written out by hand (Write, in the lines panel): a row per
   * line, blank rows between verses. The times move onto the new words: a
   * word still there keeps its time, a word changed in place takes the old
   * one's, and a new word sits evenly between its neighbours. Undo brings
   * back what was there.
   * @param {string} text
   * @returns {{ kept: number, total: number, timed: boolean, lost: number }} how many words kept a time, of all of them;
   *   timed: there were times to move (with none, the words go in waiting for Tap along or Transcribe);
   *   lost: how many lines' other readings had no line left to go with
   */
  rewrite(text) {
    const rows = edit.rowsFromText(text);
    const heard = [];
    for (const line of this.lines) for (const word of line.words) if (word.t !== null) heard.push({ w: word.x, s: word.t });
    const timed = heard.length ? timeWrittenWords(rows.map((row) => row.words), heard) : null;
    const lines = timed ? timed.lines : rows.map((row) => edit.makeLine(row.words.map((x) => ({ t: null, x }))));
    lines.forEach((line, li) => (line.gap = rows[li].gap));
    const lost = edit.keepReadings(this.lines, lines);
    this.replaceLines(lines);
    return { kept: timed ? timed.matched : 0, total: timed ? timed.total : edit.countWords(lines).words, timed: !!timed, lost };
  }

  /** @param {string} text - the selected word's new text */
  setText(text) {
    if (!this.selected) return;
    // Typing a word is one change to undo, not one per letter
    const spot = `${this.sel.li}:${this.sel.wi}`;
    if (this.#textSpot !== spot) this.#remember();
    this.#textSpot = spot;
    this.selected.x = text;
    this.#touch();
  }

  /** @param {number} delta - seconds to move the selected word by */
  nudge(delta) {
    if (!this.selected || this.selected.t === null) return;
    this.#change(() => edit.setWordTime(this.lines, this.sel, this.selected.t + delta));
  }

  /**
   * @param {number} seconds - the selected word's new time
   * @param {boolean} [continued] - part of a drag already under way: nothing new to undo
   */
  setTime(seconds, continued = false) {
    if (!this.selected) return;
    if (continued) {
      edit.setWordTime(this.lines, this.sel, seconds);
      return this.#touch();
    }
    this.#change(() => edit.setWordTime(this.lines, this.sel, seconds));
  }

  /** @param {number} delta - seconds to move every word by */
  shiftAll(delta) {
    this.#change(() => edit.shiftAll(this.lines, delta));
  }

  /** The selected word starts a new line. */
  split() {
    if (!this.sel) return;
    this.#change(() => {
      if (edit.splitLine(this.lines, this.sel)) this.sel = { li: this.sel.li + 1, wi: 0 };
    });
  }

  /** The selected word's line takes the next line's words. */
  join() {
    if (this.sel) this.#change(() => edit.joinLines(this.lines, this.sel.li));
  }

  addWord() {
    if (!this.sel) return;
    this.#change(() => {
      this.sel = edit.addWordAfter(this.lines, this.sel);
    });
  }

  removeWord() {
    if (this.sel) this.#change(() => edit.deleteWord(this.lines, this.sel));
  }

  /** @param {number | null} seconds - when the new line is said (the playhead), null for no time yet */
  addLine(seconds) {
    this.#change(() => {
      this.sel = edit.addLineAfter(this.lines, this.sel ? this.sel.li : this.lines.length - 1, seconds);
    });
  }

  removeLine() {
    if (!this.sel) return;
    this.#change(() => {
      this.lines.splice(this.sel.li, 1);
      this.sel = { li: this.sel.li, wi: 0 };
    });
  }

  /**
   * Tap along starts listening. The first tap stamps the selected word, or the
   * first word still waiting for a time, or the very first word.
   * @param {boolean} [fromTop] - forget every time and start at the first word
   */
  startTap(fromTop = false) {
    if (!this.lines.length) return;
    this.#remember();
    if (fromTop) {
      for (const line of this.lines) {
        line.e = null;
        for (const word of line.words) word.t = null;
      }
    }
    this.cursor = fromTop ? { li: 0, wi: 0 } : this.sel || edit.firstUntimed(this.lines) || { li: 0, wi: 0 };
    this.sel = this.cursor;
    this.tapping = true;
    this.#touch();
  }

  stopTap() {
    this.tapping = false;
  }

  /**
   * One tap: the word under the cursor is said now.
   * @param {number} seconds - the audio's own clock at the tap
   */
  tap(seconds) {
    if (!this.tapping || !this.cursor) return;
    edit.setWordTime(this.lines, this.cursor, seconds);
    // The line's old end no longer fits its new words: it follows them again
    this.lines[this.cursor.li].e = null;
    this.cursor = edit.spotAfter(this.lines, this.cursor);
    if (this.cursor) this.sel = this.cursor;
    else this.tapping = false;
    this.#touch();
  }

  /** Steps tap along back one word, taking that word's time away. */
  tapBack() {
    if (!this.lines.length) return;
    const last = this.lines.length - 1;
    const back = this.cursor ? edit.spotBefore(this.lines, this.cursor) : { li: last, wi: this.lines[last].words.length - 1 };
    if (!back) return;
    edit.wordAt(this.lines, back).t = null;
    this.cursor = back;
    this.sel = back;
    this.tapping = true;
    this.#touch();
  }
}
