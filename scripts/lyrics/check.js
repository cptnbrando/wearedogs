/**
 * check.js
 * Turns a draft into the lyrics the player takes, or says what is wrong with it. Step 5 of
 * scripts/lyrics/README.md.
 *
 *   node scripts/lyrics/check.js draft.json out.json
 *
 * The draft is { "lines": [{ "w": [[seconds, "word"], ...], "e": seconds }, ...], "b": [seconds, ...] }:
 * each line's words with the moment each is sung, when the line ends, and the breakpoints
 * where the visualizer moves on. The same code the player and the API Worker use cleans it
 * (src/lib/lyricsFormat.js), so what comes out is what they accept.
 */
import fs from "node:fs";
import { cleanLyrics, splitLongLines, lineText, MAX_LINE_CHARS } from "../../src/lib/lyricsFormat.js";

const [draftFile, outFile] = process.argv.slice(2);
const given = JSON.parse(fs.readFileSync(draftFile, "utf8"));
// A song with no words is a draft with no lines: its breakpoints are the whole of it
const draft = { lines: given.lines || [], b: given.b || [] };
const clean = cleanLyrics({ v: 1, lines: draft.lines, b: draft.b });
if (!clean) {
  console.error("Not lyrics: the draft needs lines of [seconds, word] pairs, or breakpoints for a song with no words.");
  process.exit(1);
}

const problems = [];
clean.lines.forEach((line, i) => {
  const first = line.w[0][0];
  const last = line.w[line.w.length - 1][0];
  if (line.w.some((word, k) => k > 0 && word[0] < line.w[k - 1][0])) problems.push(`line ${i + 1}: a word is timed before the one in front of it`);
  if (line.e < last) problems.push(`line ${i + 1}: ends before its last word`);
  if (i > 0 && first < clean.lines[i - 1].w[clean.lines[i - 1].w.length - 1][0]) problems.push(`line ${i + 1}: starts before the line above has finished`);
});
const droppedWords = draft.lines.reduce((count, line) => count + line.w.length, 0) - clean.lines.reduce((count, line) => count + line.w.length, 0);
if (droppedWords) problems.push(`${droppedWords} words were dropped as not [seconds, word]`);
const breaks = clean.b || [];
if (draft.b.length !== breaks.length) problems.push(`${draft.b.length - breaks.length} breakpoints were dropped (not a time, or twice)`);

const readingsOf = (lines) => lines.reduce((count, line) => count + (line.o ? line.o.length : 0), 0);
const droppedReadings = readingsOf(draft.lines) - readingsOf(clean.lines);
if (droppedReadings) problems.push(`${droppedReadings} other readings were dropped (no timed word, or too many for one line)`);
clean.lines.forEach((line, i) => {
  if (!line.o) return;
  for (const w of [line.w, ...line.o]) {
    if (lineText({ w }).length > MAX_LINE_CHARS) problems.push(`line ${i + 1}: has other readings, so each has to fit one row (${MAX_LINE_CHARS} characters): "${lineText({ w })}"`);
  }
});

const split = splitLongLines(clean);
const tooLong = split.lines.filter((line) => lineText(line).length > MAX_LINE_CHARS);
tooLong.forEach((line) => problems.push(`still over ${MAX_LINE_CHARS} characters: "${lineText(line)}"`));

console.log(`${clean.lines.length} lines (${split.lines.length} as the player shows them), ${clean.lines.reduce((count, line) => count + line.w.length, 0)} words, ${breaks.length} breakpoints`);
if (problems.length) {
  problems.forEach((problem) => console.error("  " + problem));
  process.exit(1);
}
fs.writeFileSync(outFile, JSON.stringify(split));
console.log("wrote", outFile, fs.statSync(outFile).size, "bytes");
