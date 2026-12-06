/**
 * The music catalog and the files it points at, as routes/media.js writes them.
 *
 * The catalog is music/catalog.json in the data bucket: the songs the music player lists beyond
 * its built-in ones. The player reads it with src/lib/musicCatalog.svelte.js, and what is written
 * here follows the same rules, so a song this saves is a song the player accepts.
 */

export const CATALOG_KEY = "music/catalog.json";
const CATALOG_KIND = "dogs-music";
const CATALOG_VERSION = 1;
const AUDIO_FOLDER = "music/{year}/";
const COVER_FOLDER = "img/covers/{year}/";
/** Short enough for the lyrics route's ids too (routes/lyrics.js). */
export const TRACK_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MAX_TEXT_LENGTH = 200;
const MAX_URL_LENGTH = 500;
const DATA_ORIGIN = "https://data.wearedogs.net/";
/** A catalog may only point at our own hosts, or at a file of the site itself. */
const TRUSTED_URL_PREFIXES = [DATA_ORIGIN, "https://wearedogs.net/", "https://www.wearedogs.net/", "https://dogs.red/"];
const TEXT_FIELDS = ["title", "artist", "album"];
const FILE_FIELDS = ["cover", "altCover", "src", "instrumental"];
const HTTPS = "https://";

const MEGABYTE = 1024 * 1024;
/** Songs: a year's folder, or the lockup for the ones behind the passcode. */
const SONG_KEY_PATTERN = /^music\/(\d{4}|lockup)\/[A-Za-z0-9][A-Za-z0-9._-]{0,79}\.mp3$/;
const COVER_KEY_PATTERN = /^img\/covers\/\d{4}\/[A-Za-z0-9][A-Za-z0-9._-]{0,79}\.(webp|png|jpe?g)$/;
const SONG_RULE = { label: "a song", maxBytes: 60 * MEGABYTE, contentType: "audio/mpeg" };
const COVER_MAX_BYTES = 12 * MEGABYTE;
const COVER_TYPES = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };

/** @returns {object} a catalog with no songs, for a bucket that has none yet */
export function emptyCatalog() {
  return { version: CATALOG_VERSION, kind: CATALOG_KIND, audioFolder: AUDIO_FOLDER, coverFolder: COVER_FOLDER, tracks: [] };
}

/** @param {any} raw @returns {boolean} true when it is a catalog this can change */
export function isCatalog(raw) {
  return !!raw && raw.kind === CATALOG_KIND && Array.isArray(raw.tracks);
}

/**
 * What a bucket key may hold, or null when files are not written there.
 * @param {string} key
 * @returns {{ label: string, maxBytes: number, contentType: string } | null}
 */
export function fileRule(key) {
  if (typeof key !== "string") return null;
  if (SONG_KEY_PATTERN.test(key)) return SONG_RULE;
  const cover = COVER_KEY_PATTERN.exec(key);
  return cover ? { label: "a cover", maxBytes: COVER_MAX_BYTES, contentType: COVER_TYPES[cover[1]] } : null;
}

/** @returns {string} the address, or "" when it is not one the player would load */
function cleanUrl(value, anyHttps) {
  if (typeof value !== "string" || value.length > MAX_URL_LENGTH) return "";
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  if (anyHttps) return value.startsWith(HTTPS) ? value : "";
  return TRUSTED_URL_PREFIXES.some((prefix) => value.startsWith(prefix)) ? value : "";
}

const cleanText = (value) => (typeof value === "string" ? value.trim().slice(0, MAX_TEXT_LENGTH) : "");

/**
 * One song as the catalog keeps it, rebuilt from only the fields the player knows.
 * @param {any} raw
 * @param {string} id the song's id, from the request's path
 * @returns {object | null} null when it has no title, no artist or nothing to play
 */
export function cleanTrack(raw, id) {
  if (!raw || typeof raw !== "object") return null;
  const track = { id };
  for (const field of TEXT_FIELDS) track[field] = cleanText(raw[field]);
  for (const field of FILE_FIELDS) track[field] = cleanUrl(raw[field], false);
  if (!track.title || !track.artist || (!track.src && !track.instrumental)) return null;
  track.dateAdded = cleanText(raw.dateAdded);
  track.genre = cleanText(raw.genre);
  track.year = Number.isFinite(raw.year) ? Math.round(raw.year) : new Date().getFullYear();
  const attrib = cleanUrl(raw.attrib, true);
  if (attrib) track.attrib = attrib;
  track.public = raw.public !== false;
  return track;
}

/**
 * Whether a listed song still points at a file.
 * @param {{ tracks: any[] }} catalog
 * @param {string} key the file's bucket key
 * @returns {boolean}
 */
export function catalogUses(catalog, key) {
  const address = DATA_ORIGIN + key;
  return catalog.tracks.some((track) => track && FILE_FIELDS.some((field) => {
    const value = typeof track[field] === "string" ? track[field] : "";
    // The same file whatever `?v=` its address carries
    return value === address || value.startsWith(address + "?");
  }));
}
