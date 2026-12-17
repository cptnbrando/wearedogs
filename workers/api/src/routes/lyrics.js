/**
 * /lyrics: timed lyrics for the music player (src/lib/lyrics.svelte.js). Anyone reads; only the
 * owner writes (lib/admin.js), from the Captions app.
 *
 *   GET    /lyrics                   -> { lyrics: [{ id, updatedAt }] }   which tracks have lyrics
 *   GET    /lyrics/<track id>?v=<n>  -> { id, updatedAt, lyrics }
 *   PUT    /lyrics/<track id> { lyrics } -> { id, updatedAt }             the owner only
 *   DELETE /lyrics/<track id>        -> { deleted }                       the owner only
 *
 * Lyrics are { v: 1, lines: [{ w: [[seconds, "word"], ...], e: seconds }], b: [seconds, ...] }:
 * each line's words with the moment each one is sung, and the moment the line ends. `b`, when
 * given, is the song's choreography: the moments the visualizer moves on to its next preset.
 * A song with no voice has `b` and no lines. A line may carry `o`, its other readings, each a list
 * of words like `w`: the page shows one of them per play.
 *
 * Reads are kept off D1: the list is cached at the edge for LIST_CACHE_SECONDS, and one song's
 * lyrics, asked for with the `v` the list gave, never change, so browsers and the edge keep them.
 */
import { reply, readBoundedBody, JSON_TYPE } from "../lib/http.js";
import { spendWrites } from "../lib/budget.js";
import { ADMIN_CORS, isAdmin } from "../lib/admin.js";

const APP = "lyrics";
const LYRICS_WRITE_ROWS = 1;
const LYRICS_DAILY_WRITE_CAP = 400;
const MAX_BODY_BYTES = 300 * 1024;
const MAX_TRACKS = 600;
const MAX_LINES = 1500;
const MAX_WORDS_PER_LINE = 80;
const MAX_WORD_LENGTH = 80;
/** The most other readings one line carries. */
const MAX_READINGS = 4;
const MAX_SECONDS = 6 * 60 * 60;
const MAX_BREAKS = 400;
/** Times are kept to the hundredth of a second, as the page keeps them (src/lib/lyricsFormat.js). */
const TIME_STEPS_PER_SECOND = 100;
const FORMAT_VERSION = 1;
const LIST_CACHE_SECONDS = 120;
const VERSIONED_CACHE_SECONDS = 30 * 24 * 60 * 60;
const UNVERSIONED_CACHE_SECONDS = 60;
/** Track ids as tracks.js and the catalog write them. */
const TRACK_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const LIST_SQL = "SELECT track_id AS id, updated_at AS updatedAt FROM lyrics ORDER BY track_id LIMIT ?1";
const READ_SQL = "SELECT body, updated_at AS updatedAt FROM lyrics WHERE track_id = ?1";
const SAVE_SQL = `INSERT INTO lyrics (track_id, body, updated_at)
  SELECT ?1, ?2, ?3
  WHERE EXISTS (SELECT 1 FROM lyrics WHERE track_id = ?1) OR (SELECT COUNT(*) FROM lyrics) < ?4
  ON CONFLICT(track_id) DO UPDATE SET body = ?2, updated_at = ?3`;
const DELETE_SQL = "DELETE FROM lyrics WHERE track_id = ?1";

export default {
  path: "/lyrics",
  cors: ADMIN_CORS,

  /**
   * @param {Request} request
   * @param {object} env
   * @param {ExecutionContext} ctx
   * @param {{ ipKey: string, cors: object, url: URL }} visitor
   */
  async handle(request, env, ctx, { ipKey, cors, url }) {
    const id = url.pathname.split("/")[2] || "";
    if (id && !TRACK_ID_PATTERN.test(id)) return reply(400, { error: "Bad request" }, cors);
    const listKey = `${url.origin}/lyrics/list`;

    if (request.method === "GET") {
      const version = url.searchParams.get("v") || "";
      const cacheKey = id ? `${url.origin}/lyrics/one/${id}/${/^\d{1,16}$/.test(version) ? version : "latest"}` : listKey;
      const cached = await caches.default.match(cacheKey);
      if (cached) {
        // The lifetime is worked out again here: the edge may hand a kept answer back with the
        // zone's own, longer browser lifetime on it, and a browser would then sit on an old list
        const body = await cached.json();
        return reply(200, body, { ...cors, "Cache-Control": cacheControlFor(id, version, body.updatedAt) });
      }
      const { success } = await env.READ_LIMITER.limit({ key: ipKey });
      if (!success) return reply(429, { error: "Slow down" }, cors);
      return id ? readOne(env, ctx, cors, id, version, cacheKey) : readList(env, ctx, cors, cacheKey);
    }

    if (request.method !== "PUT" && request.method !== "DELETE") {
      return reply(405, { error: "Method not allowed" }, { ...cors, Allow: "GET, PUT, DELETE, OPTIONS" });
    }
    const { success } = await env.ADMIN_LIMITER.limit({ key: ipKey });
    if (!success) return reply(429, { error: "Slow down" }, cors);
    if (!(await isAdmin(request, env))) return reply(401, { error: "Sign in" }, cors);
    if (!id) return reply(400, { error: "Bad request" }, cors);
    // A body that is not lyrics is turned away before it costs a write or empties the cache
    const lyrics = request.method === "PUT" ? await readLyrics(request) : null;
    if (request.method === "PUT" && !lyrics) return reply(400, { error: "Those lyrics could not be read." }, cors);
    if (!(await spendWrites(env, APP, LYRICS_WRITE_ROWS, LYRICS_DAILY_WRITE_CAP))) {
      return reply(429, { error: "Too many saves today. Try again tomorrow." }, cors);
    }
    ctx.waitUntil(caches.default.delete(listKey));

    if (request.method === "DELETE") {
      const outcome = await env.DB.prepare(DELETE_SQL).bind(id).run();
      return reply(200, { deleted: outcome.meta.changes > 0 }, cors);
    }
    const updatedAt = Date.now();
    const outcome = await env.DB.prepare(SAVE_SQL).bind(id, JSON.stringify(lyrics), updatedAt, MAX_TRACKS).run();
    if (!outcome.meta.changes) return reply(409, { error: "The lyrics shelf is full." }, cors);
    return reply(200, { id, updatedAt }, cors);
  },
};

/**
 * How long an answer may be kept: the list briefly, one song's lyrics for good when they were
 * asked for by the version they have, briefly otherwise.
 * @param {string} id - the track, or "" for the list
 * @param {string} version - the `v` asked for
 * @param {number} [updatedAt] - when that song's lyrics were last saved
 * @returns {string} a Cache-Control value
 */
function cacheControlFor(id, version, updatedAt) {
  if (!id) return `public, max-age=${LIST_CACHE_SECONDS}`;
  return `public, max-age=${version === String(updatedAt) ? VERSIONED_CACHE_SECONDS : UNVERSIONED_CACHE_SECONDS}`;
}

/** Which tracks have lyrics, and when each was last saved. */
async function readList(env, ctx, cors, cacheKey) {
  const { results } = await env.DB.prepare(LIST_SQL).bind(MAX_TRACKS).all();
  const cacheControl = cacheControlFor("", "");
  const body = { lyrics: results };
  ctx.waitUntil(keep(cacheKey, body, cacheControl));
  return reply(200, body, { ...cors, "Cache-Control": cacheControl });
}

/** One song's lyrics. Asked for with the current `v`, the answer can be kept for good. */
async function readOne(env, ctx, cors, id, version, cacheKey) {
  const row = await env.DB.prepare(READ_SQL).bind(id).first();
  if (!row) return reply(404, { error: "No lyrics for that track" }, cors);
  const cacheControl = cacheControlFor(id, version, row.updatedAt);
  const body = { id, updatedAt: row.updatedAt, lyrics: JSON.parse(row.body) };
  ctx.waitUntil(keep(cacheKey, body, cacheControl));
  return reply(200, body, { ...cors, "Cache-Control": cacheControl });
}

/** Stores an answer at the edge under its own key (no CORS headers: reply() adds the asker's). */
function keep(cacheKey, body, cacheControl) {
  return caches.default.put(cacheKey, new Response(JSON.stringify(body), {
    headers: { "Content-Type": JSON_TYPE, "Cache-Control": cacheControl },
  }));
}

const isTime = (value) => typeof value === "number" && value >= 0 && value <= MAX_SECONDS;

/**
 * A line's words, rebuilt.
 * @param {any} given
 * @returns {[number, string][] | null} null when any of it is not a timed word
 */
function readWords(given) {
  if (!Array.isArray(given) || !given.length || given.length > MAX_WORDS_PER_LINE) return null;
  const words = [];
  for (const word of given) {
    if (!Array.isArray(word) || !isTime(word[0]) || typeof word[1] !== "string") return null;
    if (!word[1] || word[1].length > MAX_WORD_LENGTH) return null;
    words.push([word[0], word[1]]);
  }
  return words;
}

/**
 * The lyrics in a PUT body, rebuilt from only the parts the player uses.
 * @param {Request} request
 * @returns {Promise<{ v: number, lines: { w: [number, string][], e: number, o?: [number, string][][] }[], b?: number[] } | null>} null when they are not lyrics
 */
async function readLyrics(request) {
  if (!(request.headers.get("Content-Type") || "").startsWith(JSON_TYPE)) return null;
  const text = await readBoundedBody(request, MAX_BODY_BYTES);
  if (text === null) return null;
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const given = data && data.lyrics;
  if (!given || given.v !== FORMAT_VERSION || !Array.isArray(given.lines)) return null;
  if (given.lines.length > MAX_LINES) return null;
  const lines = [];
  for (const line of given.lines) {
    const words = readWords(line && line.w);
    if (!words || !isTime(line.e)) return null;
    const kept = { w: words, e: line.e };
    if (line.o !== undefined) {
      if (!Array.isArray(line.o) || line.o.length > MAX_READINGS) return null;
      const readings = line.o.map(readWords);
      if (readings.indexOf(null) !== -1) return null;
      if (readings.length) kept.o = readings;
    }
    lines.push(kept);
  }
  if (given.b === undefined) return lines.length ? { v: FORMAT_VERSION, lines } : null;
  if (!Array.isArray(given.b) || given.b.length > MAX_BREAKS || !given.b.every(isTime)) return null;
  // Stored as the page keeps them: to the hundredth, in order, each moment once
  const sorted = given.b.map((time) => Math.round(time * TIME_STEPS_PER_SECOND) / TIME_STEPS_PER_SECOND).sort((a, b) => a - b);
  const breaks = sorted.filter((time, i) => i === 0 || time !== sorted[i - 1]);
  // Neither a word nor a breakpoint is not lyrics
  if (!lines.length && !breaks.length) return null;
  return { v: FORMAT_VERSION, lines, b: breaks };
}
