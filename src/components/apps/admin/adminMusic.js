/**
 * adminMusic.js
 * What the Admin app's Music tab (AdminMusic.svelte) does: put a song's files
 * on the data host, list the song in the music catalog, swap a file for a new
 * take, and unlist a song. All of it goes through the API Worker's /media
 * route (workers/api/src/routes/media.js), which only the owner's session opens.
 *
 * A swapped file keeps its name; its address in the catalog gains a new `?v=`
 * (the moment the bucket took the file). The player reads the catalog again
 * within a minute (src/lib/musicCatalog.svelte.js), and a new address is a
 * file nothing has kept, so every listener gets the new take.
 *
 * The built-in songs (src/data/music/tracks.js) can be swapped too: the
 * catalog lists a song under the built-in one's id and the player uses that.
 */
import { callApi } from "../../../lib/dogsApi.js";
import { musicCatalog, mergeLibrary } from "../../../lib/musicCatalog.svelte.js";
import { fullLibrary } from "../../../data/music/tracks.js";

const DATA_ORIGIN = "https://data.wearedogs.net/";
const SONG_FOLDER = "music/";
const COVER_FOLDER = "img/covers/";
/** Where the songs behind the passcode live, whatever the year. */
const LOCKUP_FOLDER = "lockup";
const INSTRUMENTAL_SUFFIX = "-ins";
const ID_MAX_LENGTH = 64;
export const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** A song is a few megabytes over what may be a phone's connection. */
const UPLOAD_TIMEOUT_MS = 30 * 60 * 1000;
/** Covers are shown at most this wide (a television's full-screen art). */
const COVER_MAX_EDGE = 1200;
const WEBP_TYPE = "image/webp";
const JPEG_TYPE = "image/jpeg";
const WEBP_QUALITY = 0.86;
const JPEG_QUALITY = 0.88;
/** The catalog's address fields, with what each is called on screen. */
export const FILE_FIELDS = [
  { field: "src", name: "Song" },
  { field: "instrumental", name: "Instrumental" },
  { field: "cover", name: "Cover" },
  { field: "altCover", name: "Cover for old browsers" },
];
const NOT_AN_IMAGE = "That cover could not be read as an image.";

/**
 * @typedef {{ ok: boolean, error: string }} Outcome
 * @typedef {{ id: string, track: object, builtIn: boolean, listed: boolean }} SongRow
 *   track: the song as the player has it now. builtIn: it is in tracks.js. listed: the catalog has it.
 * @typedef {{ title: string, artist: string, album: string, genre: string, year: number, attrib: string, public: boolean }} SongDetails
 * @typedef {{ song?: File | null, instrumental?: File | null, cover?: File | null }} SongFiles
 * @typedef {(text: string, sent?: number) => void} Progress - what is happening, and how much of an upload has gone (0 to 1)
 */

/**
 * A song id from a file name or a title: "My Song (v2).mp3" gives "my-song-v2".
 * @param {string} name
 * @returns {string} "" when nothing usable is left
 */
export function idFrom(name) {
  return String(name || "")
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, ID_MAX_LENGTH)
    .replace(/-+$/, "");
}

/**
 * The bucket key behind an address on the data host, whatever `?v=` it carries.
 * @param {string} url
 * @returns {string} "" for an address that is not on the data host
 */
export function keyOf(url) {
  if (typeof url !== "string" || url.indexOf(DATA_ORIGIN) !== 0) return "";
  return decodeURIComponent(url.slice(DATA_ORIGIN.length).split("?")[0]);
}

/** @param {string} key @param {number} version @returns {string} the file's address for that take */
function addressOf(key, version) {
  return `${DATA_ORIGIN}${key.split("/").map(encodeURIComponent).join("/")}?v=${version}`;
}

/**
 * Every song the console shows: the built-in ones and the catalog's, as the player merges them.
 * @param {object[]} catalogTracks - musicCatalog.tracks
 * @returns {SongRow[]}
 */
export function songRows(catalogTracks) {
  const builtIn = {};
  const listed = {};
  const shown = fullLibrary.filter((track) => !track.hidden);
  for (const track of shown) builtIn[track.id] = true;
  for (const track of catalogTracks) listed[track.id] = true;
  return mergeLibrary(shown, catalogTracks).map((track) => ({
    id: track.id,
    track,
    builtIn: !!builtIn[track.id],
    listed: !!listed[track.id],
  }));
}

/** @param {object} answer - callApi's @returns {Outcome} */
function outcomeOf(answer) {
  return { ok: answer.ok, error: answer.ok ? "" : answer.error };
}

/** Takes the catalog a /media call answered with as the one this browser plays from. */
function adoptAnswer(answer) {
  if (answer.ok && answer.data && answer.data.catalog) musicCatalog.adopt(answer.data.catalog);
  return outcomeOf(answer);
}

/**
 * Reads the catalog straight from the bucket, so the console shows what is saved and not a kept copy.
 * @param {string} token - the owner's session
 * @returns {Promise<Outcome>}
 */
export async function loadCatalog(token) {
  return adoptAnswer(await callApi("GET", "/media/catalog", { token }));
}

/**
 * Sends one file to the bucket, over whatever had that key.
 * @param {string} key
 * @param {Blob} file
 * @param {string} token
 * @param {(sent: number) => void} [onProgress]
 * @returns {Promise<{ ok: boolean, error: string, address: string }>} address: the file's address for this take
 */
async function upload(key, file, token, onProgress) {
  const path = `/media/files/${key.split("/").map(encodeURIComponent).join("/")}`;
  const answer = await callApi("PUT", path, { file, token, onProgress, timeoutMs: UPLOAD_TIMEOUT_MS });
  const address = answer.ok && answer.data ? addressOf(answer.data.key, answer.data.version) : "";
  return { ok: !!address, error: address ? "" : answer.error, address };
}

/** @returns {Promise<HTMLImageElement>} the picked file, decoded */
function readImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(NOT_AN_IMAGE));
    };
    image.src = url;
  });
}

/** @returns {Promise<Blob | null>} the canvas as a file of that type; null when this browser cannot write it */
function canvasFile(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob && blob.type === type ? blob : null), type, quality);
  });
}

/**
 * One picked cover as the two files a song carries: a small WebP for nearly
 * every browser, and a JPEG for the old ones that cannot show WebP.
 * @param {File} file
 * @returns {Promise<{ webp: Blob | null, jpeg: Blob }>} webp is null on a browser that cannot write WebP (Safari)
 */
async function coverFiles(file) {
  const image = await readImage(file);
  const scale = Math.min(1, COVER_MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight, 1));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  const jpeg = await canvasFile(canvas, JPEG_TYPE, JPEG_QUALITY);
  if (!jpeg) throw new Error(NOT_AN_IMAGE);
  // A WebP that is already small enough goes up as it was made
  const keepAsIs = file.type === WEBP_TYPE && scale === 1;
  return { webp: keepAsIs ? file : await canvasFile(canvas, WEBP_TYPE, WEBP_QUALITY), jpeg };
}

/**
 * Uploads whichever of a song's files were picked and returns the addresses to list.
 * A file the song already has goes over its old key, so the bucket never fills with old takes.
 * @param {string} id
 * @param {object} track - the song so far (its current addresses), or {} for a new one
 * @param {SongFiles} files
 * @param {boolean} isPublic - a song that is not public goes in the lockup folder
 * @param {string} token
 * @param {Progress} say
 * @returns {Promise<{ ok: boolean, error: string, addresses: object }>}
 */
async function uploadFiles(id, track, files, isPublic, token, say) {
  const year = new Date().getFullYear();
  const songFolder = `${SONG_FOLDER}${isPublic ? year : LOCKUP_FOLDER}/`;
  const jobs = [];
  if (files.song) jobs.push({ field: "src", name: "song", file: files.song, key: keyOf(track.src) || `${songFolder}${id}.mp3` });
  if (files.instrumental) {
    jobs.push({ field: "instrumental", name: "instrumental", file: files.instrumental, key: keyOf(track.instrumental) || `${songFolder}${id}${INSTRUMENTAL_SUFFIX}.mp3` });
  }
  if (files.cover) {
    say("Getting the cover ready");
    let cover;
    try {
      cover = await coverFiles(files.cover);
    } catch (error) {
      return { ok: false, error: error.message, addresses: {} };
    }
    // New keys, so a cover that was a .png never ends up holding a JPEG
    const base = `${COVER_FOLDER}${year}/${id}`;
    if (cover.webp) jobs.push({ field: "cover", name: "cover", file: cover.webp, key: `${base}.webp` });
    jobs.push({ field: "altCover", name: "cover for old browsers", file: cover.jpeg, key: `${base}.jpg` });
    // Without a WebP the JPEG is the only cover
    if (!cover.webp) jobs.push({ field: "cover", copyOf: "altCover" });
  }
  const addresses = {};
  for (const job of jobs) {
    if (job.copyOf) {
      addresses[job.field] = addresses[job.copyOf];
      continue;
    }
    say(`Uploading the ${job.name}`, 0);
    const sent = await upload(job.key, job.file, token, (fraction) => say(`Uploading the ${job.name}`, fraction));
    if (!sent.ok) return { ok: false, error: `The ${job.name} did not upload: ${sent.error}`, addresses };
    addresses[job.field] = sent.address;
  }
  return { ok: true, error: "", addresses };
}

/** The fields the catalog keeps, from a song and whatever changes. */
function catalogTrack(track, changes) {
  const merged = { ...track, ...changes };
  return {
    title: merged.title || "",
    artist: merged.artist || "",
    album: merged.album || "",
    cover: merged.cover || "",
    altCover: merged.altCover || "",
    src: merged.src || "",
    instrumental: merged.instrumental || "",
    dateAdded: merged.dateAdded || "",
    genre: merged.genre || "",
    year: Number(merged.year) || new Date().getFullYear(),
    attrib: merged.attrib || "",
    public: merged.public !== false,
  };
}

/**
 * Lists a song in the catalog as it is given, and takes the saved catalog as this browser's.
 * @param {string} id
 * @param {object} track
 * @param {string} token
 * @returns {Promise<Outcome>}
 */
async function saveTrack(id, track, token) {
  return adoptAnswer(await callApi("PUT", `/media/tracks/${id}`, { body: { track }, token }));
}

/**
 * A new song: its files go up, then it is listed for everyone.
 * @param {string} id
 * @param {SongDetails} details
 * @param {SongFiles} files - a song or an instrumental at least
 * @param {string} token
 * @param {Progress} say
 * @returns {Promise<Outcome>}
 */
export async function addSong(id, details, files, token, say) {
  const sent = await uploadFiles(id, {}, files, details.public, token, say);
  if (!sent.ok) return sent;
  say("Listing the song");
  return saveTrack(id, catalogTrack(details, sent.addresses), token);
}

/**
 * New details or new files for a song that is already there. A built-in song
 * is listed in the catalog the first time it changes, and plays from there on.
 * @param {SongRow} row
 * @param {Partial<SongDetails>} details - only what changed
 * @param {SongFiles} files - only the ones to swap
 * @param {string} token
 * @param {Progress} say
 * @returns {Promise<Outcome>}
 */
export async function changeSong(row, details, files, token, say) {
  const sent = await uploadFiles(row.id, row.track, files, row.track.public !== false, token, say);
  if (!sent.ok) return sent;
  say("Saving");
  return saveTrack(row.id, catalogTrack(row.track, { ...details, ...sent.addresses }), token);
}

/**
 * Gives every file of a song a new address, for files that were swapped
 * somewhere else (the Cloudflare dashboard): everyone fetches them again.
 * @param {SongRow} row
 * @param {string} token
 * @returns {Promise<Outcome>}
 */
export function refetchSong(row, token) {
  const version = Date.now();
  const changes = {};
  for (const { field } of FILE_FIELDS) {
    const key = keyOf(row.track[field]);
    if (key) changes[field] = addressOf(key, version);
  }
  return saveTrack(row.id, catalogTrack(row.track, changes), token);
}

/**
 * Takes a song out of the catalog. A built-in song goes back to its built-in
 * files; any other song leaves the site.
 * @param {SongRow} row
 * @param {boolean} deleteFiles - also delete its files from the bucket (never one another song uses)
 * @param {string} token
 * @returns {Promise<Outcome>}
 */
export async function unlistSong(row, deleteFiles, token) {
  const unlisted = adoptAnswer(await callApi("DELETE", `/media/tracks/${row.id}`, { token }));
  if (!unlisted.ok || !deleteFiles) return unlisted;
  const stillUsed = {};
  for (const other of songRows(musicCatalog.tracks)) {
    for (const { field } of FILE_FIELDS) stillUsed[keyOf(other.track[field])] = true;
  }
  // The built-in list may name the same files (a built-in song the catalog had changed)
  for (const track of fullLibrary) {
    for (const { field } of FILE_FIELDS) stillUsed[keyOf(track[field])] = true;
  }
  const keys = FILE_FIELDS.map(({ field }) => keyOf(row.track[field])).filter((key, at, all) => key && !stillUsed[key] && all.indexOf(key) === at);
  for (const key of keys) {
    const path = `/media/files/${key.split("/").map(encodeURIComponent).join("/")}`;
    const deleted = await callApi("DELETE", path, { token });
    if (!deleted.ok) return { ok: false, error: `The song is unlisted, but ${key} was not deleted: ${deleted.error}` };
  }
  return unlisted;
}
