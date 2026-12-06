/**
 * /media: the owner's desk for the music on the data host. The Admin app's Music tab
 * (src/components/apps/admin/AdminMusic.svelte) talks to this, so a song goes up, or is swapped
 * for a new take, from the site itself. Every request here needs the owner's session (lib/admin.js).
 *
 *   GET    /media/catalog                 -> { catalog }
 *   PUT    /media/tracks/<id> { track }   -> { catalog }   lists the song, or changes it
 *   DELETE /media/tracks/<id>             -> { catalog }   unlists it (its files stay)
 *   PUT    /media/files/<key>  (the file) -> { key, size, version }
 *   DELETE /media/files/<key>             -> { deleted }
 *
 * The files live in the R2 bucket behind https://data.wearedogs.net (the DATA binding). Only song
 * and cover files can be written or deleted, and only in their own folders (lib/catalog.js): the
 * rest of the bucket is out of reach from here.
 *
 * The catalog (music/catalog.json in the same bucket) is the list the music player reads
 * (src/lib/musicCatalog.svelte.js). A swapped file keeps its name and its address gains a new
 * `?v=`, which the Admin app writes into the catalog: a new address is a file no browser, service
 * worker or edge has kept, so every listener gets the new take the next time the song loads.
 *
 * Free tier: R2 gives a million writes a month and this route makes a handful per song. Nothing
 * here touches D1 beyond the session check.
 */
import { reply, readBoundedBody, JSON_TYPE } from "../lib/http.js";
import { ADMIN_CORS, isAdmin } from "../lib/admin.js";
import { CATALOG_KEY, TRACK_ID_PATTERN, emptyCatalog, isCatalog, cleanTrack, fileRule, catalogUses } from "../lib/catalog.js";

const MAX_TRACK_BODY_BYTES = 8 * 1024;
const MAX_TRACKS = 500;
/** Shown to browsers and the edge for a song or cover. A swapped file gets a new address, so the old one may be kept. */
const FILE_CACHE_CONTROL = "public, max-age=86400";
/** The catalog is always asked for again: it is how a change reaches everyone. */
const CATALOG_CACHE_CONTROL = "no-cache";
const JSON_INDENT = 2;
const UNREADABLE = "The catalog on the data host is not one this can read. Nothing was changed.";
const CHANGED_MEANWHILE = "The catalog changed while this was saving. Try again.";
const FULL = "The catalog is full.";
const BAD_FILE = "Only .mp3 songs and .webp, .jpg or .png covers go here, in their own folders.";
const NEEDS_LENGTH = "The upload did not say how big it is.";
const STILL_LISTED = "A listed song still plays that file. Unlist or change the song first.";

export default {
  path: "/media",
  cors: ADMIN_CORS,

  /**
   * @param {Request} request
   * @param {object} env
   * @param {ExecutionContext} ctx
   * @param {{ ipKey: string, cors: object, url: URL }} visitor
   */
  async handle(request, env, ctx, { ipKey, cors, url }) {
    const { success } = await env.MEDIA_LIMITER.limit({ key: ipKey });
    if (!success) return reply(429, { error: "Slow down" }, cors);
    if (!(await isAdmin(request, env))) return reply(401, { error: "Sign in" }, cors);

    const [, , action, ...rest] = url.pathname.split("/");
    const method = request.method;
    if (action === "catalog" && method === "GET") return readCatalogReply(env, cors);
    if (action === "tracks" && rest.length === 1 && (method === "PUT" || method === "DELETE")) {
      return changeCatalog(request, env, cors, rest[0]);
    }
    if (action === "files" && method === "PUT") return saveFile(request, env, cors, decodeKey(rest));
    if (action === "files" && method === "DELETE") return deleteFile(env, cors, decodeKey(rest));
    return reply(404, { error: "Not found" }, cors);
  },
};

/** @param {string[]} parts the path after /media/files/ @returns {string} the bucket key, or "" when it is not readable */
function decodeKey(parts) {
  try {
    return parts.map(decodeURIComponent).join("/");
  } catch {
    return "";
  }
}

/**
 * The catalog as the bucket holds it.
 * @returns {Promise<{ catalog: object | null, etag: string }>} catalog is null when the file there is not a catalog;
 *   etag is "" when there is no file yet
 */
async function loadCatalog(env) {
  const object = await env.DATA.get(CATALOG_KEY);
  if (!object) return { catalog: emptyCatalog(), etag: "" };
  const catalog = await object.json().catch(() => null);
  return { catalog: isCatalog(catalog) ? catalog : null, etag: object.etag };
}

async function readCatalogReply(env, cors) {
  const { catalog } = await loadCatalog(env);
  return catalog ? reply(200, { catalog }, cors) : reply(409, { error: UNREADABLE }, cors);
}

/** Lists, changes or unlists one song, and answers with the whole catalog as it now stands. */
async function changeCatalog(request, env, cors, id) {
  if (!TRACK_ID_PATTERN.test(id)) return reply(400, { error: "Bad request" }, cors);
  let track = null;
  if (request.method === "PUT") {
    const data = await readJson(request, MAX_TRACK_BODY_BYTES);
    track = cleanTrack(data && data.track, id);
    if (!track) return reply(400, { error: "That song is missing a title, an artist or a file." }, cors);
  }
  const { catalog, etag } = await loadCatalog(env);
  if (!catalog) return reply(409, { error: UNREADABLE }, cors);

  const now = new Date().toISOString();
  const at = catalog.tracks.findIndex((one) => one && one.id === id);
  if (!track) {
    if (at !== -1) catalog.tracks.splice(at, 1);
  } else if (at !== -1) {
    // A song keeps the day it was first listed
    catalog.tracks[at] = { ...track, dateAdded: track.dateAdded || catalog.tracks[at].dateAdded || now };
  } else {
    if (catalog.tracks.length >= MAX_TRACKS) return reply(409, { error: FULL }, cors);
    catalog.tracks.push({ ...track, dateAdded: track.dateAdded || now });
  }
  catalog.updated = now;

  // Saved only over the copy that was read: a save from somewhere else in between is never lost
  const options = { httpMetadata: { contentType: JSON_TYPE, cacheControl: CATALOG_CACHE_CONTROL } };
  if (etag) options.onlyIf = { etagMatches: etag };
  const saved = await env.DATA.put(CATALOG_KEY, JSON.stringify(catalog, null, JSON_INDENT) + "\n", options);
  return saved ? reply(200, { catalog }, cors) : reply(409, { error: CHANGED_MEANWHILE }, cors);
}

/** Streams one song or cover into the bucket, over whatever had that name. */
async function saveFile(request, env, cors, key) {
  const rule = fileRule(key);
  if (!rule) return reply(400, { error: BAD_FILE }, cors);
  const length = Number(request.headers.get("Content-Length"));
  if (!request.body || !Number.isInteger(length) || length < 1) return reply(411, { error: NEEDS_LENGTH }, cors);
  if (length > rule.maxBytes) {
    return reply(413, { error: `That file is too big: ${rule.label} can be ${Math.floor(rule.maxBytes / (1024 * 1024))} MB at most.` }, cors);
  }
  const object = await env.DATA.put(key, request.body, {
    httpMetadata: { contentType: rule.contentType, cacheControl: FILE_CACHE_CONTROL },
  });
  return reply(200, { key: object.key, size: object.size, version: object.uploaded.getTime() }, cors);
}

/** Deletes one song or cover file, unless a listed song still uses it. */
async function deleteFile(env, cors, key) {
  if (!fileRule(key)) return reply(400, { error: BAD_FILE }, cors);
  const { catalog } = await loadCatalog(env);
  if (catalog && catalogUses(catalog, key)) return reply(409, { error: STILL_LISTED }, cors);
  await env.DATA.delete(key);
  return reply(200, { deleted: true }, cors);
}

/** @returns {Promise<any>} the parsed JSON body, or null when it is too big or not JSON */
async function readJson(request, maxBytes) {
  if (!(request.headers.get("Content-Type") || "").startsWith(JSON_TYPE)) return null;
  const body = await readBoundedBody(request, maxBytes);
  if (body === null) return null;
  try {
    const data = JSON.parse(body);
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}
