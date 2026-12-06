/**
 * analyze.js
 * A song's shape, read from its sound: loudness second by second, where its sections change,
 * its tempo and its strongest hits. Step 3 of scripts/lyrics/README.md: the numbers the
 * visualizer's breakpoints are picked from.
 *
 *   ffmpeg -v error -i song.mp3 -ac 1 -ar 22050 -f s16le song.pcm
 *   node scripts/lyrics/analyze.js song.pcm 22050
 *
 * Prints the tempo candidates, the section changes at three scales (seconds, with a strength
 * out of 100) and a loudness table, and writes song.analysis.json (per-second levels and
 * onsets) beside the PCM file for beats.js.
 */
import fs from "node:fs";

const [file, rateArg] = process.argv.slice(2);
const RATE = Number(rateArg) || 22050;
const N = 2048;
const HOP = 512;
const BANDS = 28;
const buf = fs.readFileSync(file);
const samples = new Float32Array(buf.length / 2);
for (let i = 0; i < samples.length; i++) samples[i] = buf.readInt16LE(i * 2) / 32768;

// Radix-2 FFT, in place
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}

const hann = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
const mel = (f) => 2595 * Math.log10(1 + f / 700);
const imel = (m) => 700 * (10 ** (m / 2595) - 1);
const edges = Array.from({ length: BANDS + 1 }, (_, i) => Math.round((imel(mel(40) + ((mel(RATE / 2) - mel(40)) * i) / BANDS) / RATE) * N));

const frames = Math.floor((samples.length - N) / HOP);
const bandLog = [];
const rms = new Float32Array(frames);
const flux = new Float32Array(frames);
const re = new Float32Array(N), im = new Float32Array(N);
for (let f = 0; f < frames; f++) {
  let sum = 0;
  for (let i = 0; i < N; i++) { const s = samples[f * HOP + i]; sum += s * s; re[i] = s * hann[i]; im[i] = 0; }
  rms[f] = Math.sqrt(sum / N);
  fft(re, im);
  const row = new Float32Array(BANDS);
  for (let b = 0; b < BANDS; b++) {
    let e = 0;
    for (let k = edges[b]; k < Math.max(edges[b] + 1, edges[b + 1]); k++) e += re[k] * re[k] + im[k] * im[k];
    row[b] = Math.log(1 + 1000 * Math.sqrt(e));
  }
  if (f) { let d = 0; for (let b = 0; b < BANDS; b++) d += Math.max(0, row[b] - bandLog[f - 1][b]); flux[f] = d; }
  bandLog.push(row);
}
const FPS = RATE / HOP;
const dur = samples.length / RATE;

// Per-second loudness and band balance (low < 200 Hz, mid 200-2k, high > 2k)
const db = (x) => Math.round(20 * Math.log10(x + 1e-6));
const hz = (b) => (edges[b] * RATE) / N;
const perSecond = [];
for (let s = 0; s < Math.floor(dur); s++) {
  const a = Math.floor(s * FPS), z = Math.min(frames, Math.floor((s + 1) * FPS));
  let r = 0, lo = 0, mid = 0, hi = 0, fl = 0;
  for (let f = a; f < z; f++) {
    r += rms[f] * rms[f]; fl += flux[f];
    for (let b = 0; b < BANDS; b++) { const v = bandLog[f][b]; if (hz(b) < 200) lo += v; else if (hz(b) < 2000) mid += v; else hi += v; }
  }
  const n = z - a;
  perSecond.push({ s, db: db(Math.sqrt(r / n)), lo: Math.round(lo / n), mid: Math.round(mid / n), hi: Math.round(hi / n), flux: Math.round(fl / n) });
}

// Section novelty: blocks of BLOCK_S, cosine self-similarity, checkerboard kernel of +-KERNEL_S
const BLOCK_S = 0.5;
const blocks = Math.floor(dur / BLOCK_S);
const feats = [];
for (let i = 0; i < blocks; i++) {
  const a = Math.floor(i * BLOCK_S * FPS), z = Math.min(frames, Math.floor((i + 1) * BLOCK_S * FPS));
  const v = new Float32Array(BANDS + 2);
  for (let f = a; f < z; f++) { for (let b = 0; b < BANDS; b++) v[b] += bandLog[f][b]; v[BANDS] += flux[f] * 0.3; v[BANDS + 1] += Math.log(1 + 1000 * rms[f]) * 3; }
  for (let b = 0; b < v.length; b++) v[b] /= z - a;
  feats.push(v);
}
const meanV = new Float32Array(BANDS + 2);
feats.forEach((v) => v.forEach((x, i) => (meanV[i] += x / blocks)));
const normed = feats.map((v) => { const c = v.map((x, i) => x - meanV[i]); const len = Math.hypot(...c) || 1; return c.map((x) => x / len); });
const sim = (i, j) => { let d = 0; for (let k = 0; k < normed[i].length; k++) d += normed[i][k] * normed[j][k]; return d; };
function novelty(kernelS) {
  const L = Math.round(kernelS / BLOCK_S);
  const out = new Float32Array(blocks);
  for (let t = L; t < blocks - L; t++) {
    let v = 0;
    for (let a = -L; a < L; a++) for (let b = -L; b < L; b++) {
      const g = Math.exp(-((a + 0.5) ** 2 + (b + 0.5) ** 2) / (2 * (L / 2) ** 2));
      v += ((a < 0) === (b < 0) ? 1 : -1) * g * sim(t + a, t + b);
    }
    out[t] = v;
  }
  return out;
}
function peaks(curve, minGapBlocks, count) {
  const found = [];
  for (let t = 1; t < curve.length - 1; t++) if (curve[t] > curve[t - 1] && curve[t] >= curve[t + 1] && curve[t] > 0) found.push({ t: t * BLOCK_S, v: curve[t] });
  found.sort((a, b) => b.v - a.v);
  const kept = [];
  for (const p of found) if (kept.every((k) => Math.abs(k.t - p.t) >= minGapBlocks * BLOCK_S)) kept.push(p);
  const top = kept[0] ? kept[0].v : 1;
  return kept.slice(0, count).map((p) => ({ t: p.t, v: Math.round((p.v / top) * 100) })).sort((a, b) => a.t - b.t);
}

// Tempo from the onset envelope's autocorrelation, 60-180 BPM
const env = Float32Array.from(flux);
const meanFlux = env.reduce((a, b) => a + b, 0) / frames;
for (let i = 0; i < frames; i++) env[i] = Math.max(0, env[i] - meanFlux);
let best = { bpm: 0, v: 0 };
const tempos = [];
for (let bpm = 60; bpm <= 180; bpm += 0.5) {
  const lag = (60 / bpm) * FPS;
  let v = 0;
  for (let i = 0; i + Math.round(lag * 4) < frames; i++) v += env[i] * (env[i + Math.round(lag)] + 0.5 * env[i + Math.round(lag * 2)] + 0.25 * env[i + Math.round(lag * 4)]);
  tempos.push({ bpm, v });
  if (v > best.v) best = { bpm, v };
}
tempos.sort((a, b) => b.v - a.v);

// Strongest onsets (local maxima of flux, at least 0.25 s apart), with strength relative to the local median
const onsetList = [];
for (let f = 2; f < frames - 2; f++) if (flux[f] > flux[f - 1] && flux[f] >= flux[f + 1]) onsetList.push({ t: Math.round((f * HOP / RATE) * 100) / 100, v: flux[f] });
const strong = [...onsetList].sort((a, b) => b.v - a.v);
const keptOn = [];
for (const o of strong) { if (keptOn.length >= 400) break; if (keptOn.every((k) => Math.abs(k.t - o.t) >= 0.2)) keptOn.push(o); }
keptOn.sort((a, b) => a.t - b.t);

fs.writeFileSync(file.replace(/\.[^.]+$/, "") + ".analysis.json", JSON.stringify({ dur, fps: FPS, perSecond, onsets: keptOn.map((o) => [o.t, Math.round(o.v)]) }));
console.log("duration", dur.toFixed(2), "tempo candidates", tempos.slice(0, 6).map((t) => `${t.bpm}`).join(" "));
console.log("novelty 8s :", peaks(novelty(8), 10, 14).map((p) => `${p.t}(${p.v})`).join(" "));
console.log("novelty 4s :", peaks(novelty(4), 6, 22).map((p) => `${p.t}(${p.v})`).join(" "));
console.log("novelty 2s :", peaks(novelty(2), 4, 30).map((p) => `${p.t}(${p.v})`).join(" "));
console.log("sec  dB  lo mid  hi flux");
for (const p of perSecond) console.log(String(p.s).padStart(3), String(p.db).padStart(4), String(p.lo).padStart(3), String(p.mid).padStart(3), String(p.hi).padStart(3), String(p.flux).padStart(4), "#".repeat(Math.max(0, p.db + 45)));
