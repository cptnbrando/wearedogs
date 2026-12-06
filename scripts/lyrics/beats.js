/**
 * beats.js
 * Snaps the moments picked for the visualizer onto the song's own hits. Step 4 of
 * scripts/lyrics/README.md.
 *
 *   node scripts/lyrics/beats.js song.analysis.json <bpm> <from s> <to s> <time> [<time>...]
 *
 * <bpm> is the tempo analyze.js printed first; <from> and <to> bound the stretch where the
 * beat is steady (skip a free intro or an outro that slows). For each time it prints the
 * nearest beat and the strongest onsets within reach: move the breakpoint to whichever the
 * ear agrees with.
 */
import fs from "node:fs";

/** How far either side of the given tempo the beat's length is searched, as a share of it. */
const PERIOD_SEARCH = 0.02;
const PERIOD_STEP_S = 0.0005;
const PHASE_STEP_S = 0.01;
/** An onset this close to a beat counts for that beat. */
const ON_BEAT_S = 0.05;
/** Onsets this far from a picked time are offered as places to snap to. */
const REACH_S = 0.6;
const OFFERED = 4;

const [file, bpmArg, fromArg, toArg, ...timeArgs] = process.argv.slice(2);
const onsets = JSON.parse(fs.readFileSync(file, "utf8")).onsets;
const guess = 60 / Number(bpmArg);
const from = Number(fromArg);
const to = Number(toArg);

let best = { score: -1, period: guess, phase: 0 };
for (let period = guess * (1 - PERIOD_SEARCH); period <= guess * (1 + PERIOD_SEARCH); period += PERIOD_STEP_S) {
  for (let phase = 0; phase < period; phase += PHASE_STEP_S) {
    let score = 0;
    for (const [time, strength] of onsets) {
      if (time < from || time > to) continue;
      const beats = (time - phase) / period;
      if (Math.abs(beats - Math.round(beats)) * period < ON_BEAT_S) score += strength;
    }
    if (score > best.score) best = { score, period, phase };
  }
}

console.log("beat every", best.period.toFixed(4), "s =", (60 / best.period).toFixed(2), "bpm, first at", best.phase.toFixed(2));
for (const picked of timeArgs.map(Number)) {
  const beat = best.phase + Math.round((picked - best.phase) / best.period) * best.period;
  const near = onsets
    .filter(([time]) => Math.abs(time - picked) <= REACH_S)
    .sort((a, b) => b[1] - a[1])
    .slice(0, OFFERED)
    .map(([time, strength]) => `${time}(${strength})`)
    .join(" ");
  console.log(String(picked).padStart(7), "beat", beat.toFixed(2), "| onsets:", near);
}
