/**
 * mp4Writer.js
 * Puts encoded pictures (H.264) and sound (AAC) into one .mp4 file, in the
 * browser. The encoders are the browser's own (WebCodecs, see
 * videoRenderer.js); this only writes the container round what they hand
 * over, so no library is needed for it.
 *
 * The file is laid out for the web and for phones: the index (moov) first,
 * then the data (mdat) with picture and sound in turns, half a second each.
 * Pictures come at a steady frame rate; sound comes in AAC frames of 1024
 * samples.
 */

const MOVIE_TIMESCALE = 1000;
/** A picture's length in the video track's own clock: the clock ticks FRAME_TICKS times per frame. */
const FRAME_TICKS = 1000;
const AAC_FRAME_SAMPLES = 1024;
/** Picture and sound take turns in the file this often. */
const CHUNK_SECONDS = 0.5;
/** A 32-bit file: sizes and offsets past this cannot be written. */
const MAX_FILE_BYTES = 0xfff00000;
const FIXED_ONE = 0x10000;
const FULL_VOLUME = 0x100;
const DPI_72 = 0x480000;
const LANGUAGE_UNDETERMINED = 0x55c4;
const COLOUR_DEPTH = 0x18;
const TRACK_ENABLED_IN_MOVIE = 3;
const VIDEO_TRACK_ID = 1;
const AUDIO_TRACK_ID = 2;
const HANDLER_VIDEO = "vide";
const HANDLER_AUDIO = "soun";
const MIME = "video/mp4";
/** MPEG-4 descriptor tags and values for AAC sound (the esds box). */
const TAG_ES = 0x03;
const TAG_DECODER_CONFIG = 0x04;
const TAG_DECODER_SPECIFIC = 0x05;
const TAG_SL_CONFIG = 0x06;
const OBJECT_TYPE_AAC = 0x40;
const STREAM_TYPE_AUDIO = 0x15;
const SL_PREDEFINED_MP4 = 0x02;
const MAX_INT_BYTES = 4;

/**
 * A run of bytes from a list of fields. Each field is [size in bytes, value]:
 * a number is written big-endian (size 1 to 4; a bigger size with 0 writes
 * that many zeros), a string as its ASCII letters, zero-padded to the size.
 * @param {[number, number | string][]} list
 * @returns {Uint8Array}
 */
function fields(list) {
  const total = list.reduce((sum, field) => sum + field[0], 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const [size, value] of list) {
    if (typeof value === "string") {
      for (let i = 0; i < value.length && i < size; i++) out[at + i] = value.charCodeAt(i);
    } else if (size <= MAX_INT_BYTES) {
      for (let i = 0; i < size; i++) out[at + size - 1 - i] = Math.floor(value / 2 ** (8 * i)) & 0xff;
    }
    at += size;
  }
  return out;
}

/**
 * One MP4 box: its size, its four-letter type, then its parts end to end.
 * @param {string} type
 * @param {...Uint8Array} parts
 * @returns {Uint8Array}
 */
function box(type, ...parts) {
  const size = parts.reduce((sum, part) => sum + part.length, 8);
  const out = new Uint8Array(size);
  out.set(fields([[4, size], [4, type]]));
  let at = 8;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/**
 * A table box: version and flags, then 32-bit numbers.
 * @param {string} type
 * @param {number[]} numbers
 * @returns {Uint8Array}
 */
function table(type, numbers) {
  const body = new Uint8Array(4 + numbers.length * 4);
  const view = new DataView(body.buffer);
  numbers.forEach((value, i) => view.setUint32(4 + i * 4, value));
  return box(type, body);
}

/** The matrix every track and the movie carry: no turn, no stretch. */
const UNITY_MATRIX = fields([[4, FIXED_ONE], [12, 0], [4, FIXED_ONE], [12, 0], [4, 0x40000000]]);

/**
 * An MPEG-4 descriptor: a tag, its length, its bytes (short ones only: under 128).
 * @param {number} tag
 * @param {...Uint8Array} parts
 * @returns {Uint8Array}
 */
function descriptor(tag, ...parts) {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(2 + size);
  out.set([tag, size]);
  let at = 2;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/**
 * How a track's samples fall into chunks: so many in each, the last one with what is left.
 * @param {number} count - the track's samples
 * @param {number} perChunk
 * @returns {number[]} samples in each chunk
 */
function chunkSizes(count, perChunk) {
  const sizes = [];
  for (let done = 0; done < count; done += perChunk) sizes.push(Math.min(perChunk, count - done));
  return sizes;
}

export class Mp4Writer {
  /** @type {{ data: Uint8Array, key: boolean, at: number }[]} pictures in the order they decode; at: when each shows, in FRAME_TICKS */
  #pictures = [];
  /** @type {Uint8Array[]} AAC frames */
  #sounds = [];
  /** @type {Uint8Array | null} the picture decoder's set-up (avcC) */
  videoConfig = null;
  /** @type {Uint8Array | null} the sound decoder's set-up (AudioSpecificConfig) */
  audioConfig = null;
  bytes = 0;

  /**
   * @param {{ width: number, height: number, frameRate: number, sampleRate: number, channels: number, audioBitrate: number }} shape
   */
  constructor(shape) {
    this.shape = shape;
  }

  /**
   * @param {Uint8Array} data - one encoded picture
   * @param {boolean} key - a picture that needs no other to decode
   * @param {number} seconds - when it shows, from the video's start
   */
  addVideo(data, key, seconds) {
    this.#pictures.push({ data, key, at: Math.round(seconds * this.shape.frameRate * FRAME_TICKS) });
    this.bytes += data.length;
  }

  /** @param {Uint8Array} data - one AAC frame */
  addAudio(data) {
    this.#sounds.push(data);
    this.bytes += data.length;
  }

  /** @returns {boolean} true while the file can still take more */
  get hasRoom() {
    return this.bytes < MAX_FILE_BYTES;
  }

  /**
   * The picture track's timing. Encoders may hand pictures over out of showing order;
   * each then carries how much later than its turn it shows, and the track starts that much in.
   * @returns {{ offsets: number[], lead: number, reordered: boolean }}
   */
  #pictureTiming() {
    const late = this.#pictures.map((picture, i) => picture.at - i * FRAME_TICKS);
    const lead = late.reduce((most, value) => Math.max(most, -value), 0);
    const offsets = late.map((value) => value + lead);
    return { offsets, lead, reordered: offsets.some((value) => value !== 0) };
  }

  /**
   * The sample table every track has: where its chunks are and how big its samples are.
   * @param {Uint8Array[]} samples
   * @param {number[]} sizes - samples in each chunk
   * @param {number[]} offsets - where each chunk starts in the file
   * @returns {Uint8Array[]} stsc, stsz, stco
   */
  #sampleTables(samples, sizes, offsets) {
    // Runs of chunks holding the same number of samples: [first chunk, samples per chunk, description]
    const runs = [];
    sizes.forEach((size, i) => {
      if (i === 0 || size !== sizes[i - 1]) runs.push(i + 1, size, 1);
    });
    return [
      table("stsc", [runs.length / 3, ...runs]),
      table("stsz", [0, samples.length, ...samples.map((sample) => sample.length)]),
      table("stco", [offsets.length, ...offsets]),
    ];
  }

  /**
   * One track, whole.
   * @param {{ id: number, handler: string, timescale: number, duration: number, header: Uint8Array, entry: Uint8Array, tables: Uint8Array[], lead: number }} track
   *   duration in the track's own clock; lead: how far in the track starts, in its clock (0: no edit list)
   * @returns {Uint8Array}
   */
  #track(track) {
    const { width, height } = this.shape;
    const video = track.handler === HANDLER_VIDEO;
    const movieDuration = Math.round((track.duration / track.timescale) * MOVIE_TIMESCALE);
    const tkhd = box(
      "tkhd",
      fields([[4, TRACK_ENABLED_IN_MOVIE], [8, 0], [4, track.id], [4, 0], [4, movieDuration], [8, 0], [4, 0], [2, video ? 0 : FULL_VOLUME], [2, 0]]),
      UNITY_MATRIX,
      fields([[4, video ? width * FIXED_ONE : 0], [4, video ? height * FIXED_ONE : 0]]),
    );
    const edits = track.lead
      ? [box("edts", box("elst", fields([[4, 0], [4, 1], [4, movieDuration], [4, track.lead], [4, FIXED_ONE]])))]
      : [];
    const mdhd = box("mdhd", fields([[12, 0], [4, track.timescale], [4, track.duration], [2, LANGUAGE_UNDETERMINED], [2, 0]]));
    const hdlr = box("hdlr", fields([[8, 0], [4, track.handler], [12, 0], [1, 0]]));
    const dinf = box("dinf", box("dref", fields([[4, 0], [4, 1]]), box("url ", fields([[4, 1]]))));
    const stbl = box("stbl", box("stsd", fields([[4, 0], [4, 1]]), track.entry), ...track.tables);
    return box("trak", tkhd, ...edits, box("mdia", mdhd, hdlr, box("minf", track.header, dinf, stbl)));
  }

  /**
   * The index: both tracks and the movie's header.
   * @param {{ video: number[], audio: number[] }} sizes - samples in each chunk
   * @param {{ video: number[], audio: number[] }} offsets - where each chunk starts in the file
   * @returns {Uint8Array}
   */
  #moov(sizes, offsets) {
    const { width, height, frameRate, sampleRate, channels, audioBitrate } = this.shape;
    const timing = this.#pictureTiming();
    const pictures = this.#pictures;
    const keys = [];
    pictures.forEach((picture, i) => {
      if (picture.key) keys.push(i + 1);
    });
    const avc1 = box(
      "avc1",
      fields([[6, 0], [2, 1], [16, 0], [2, width], [2, height], [4, DPI_72], [4, DPI_72], [4, 0], [2, 1], [32, 0], [2, COLOUR_DEPTH], [2, 0xffff]]),
      box("avcC", this.videoConfig),
    );
    const videoTables = [table("stts", [1, pictures.length, FRAME_TICKS])];
    // Only pictures handed over out of order need their own showing times
    if (timing.reordered) videoTables.push(table("ctts", [timing.offsets.length, ...timing.offsets.flatMap((offset) => [1, offset])]));
    videoTables.push(table("stss", [keys.length, ...keys]));
    videoTables.push(...this.#sampleTables(pictures.map((picture) => picture.data), sizes.video, offsets.video));
    const videoTrack = this.#track({
      id: VIDEO_TRACK_ID,
      handler: HANDLER_VIDEO,
      timescale: frameRate * FRAME_TICKS,
      duration: pictures.length * FRAME_TICKS,
      header: box("vmhd", fields([[4, 1], [8, 0]])),
      entry: avc1,
      tables: videoTables,
      lead: timing.lead,
    });

    const decoder = descriptor(
      TAG_DECODER_CONFIG,
      fields([[1, OBJECT_TYPE_AAC], [1, STREAM_TYPE_AUDIO], [3, 0], [4, audioBitrate], [4, audioBitrate]]),
      descriptor(TAG_DECODER_SPECIFIC, this.audioConfig),
    );
    const esds = box("esds", fields([[4, 0]]), descriptor(TAG_ES, fields([[3, 0]]), decoder, descriptor(TAG_SL_CONFIG, fields([[1, SL_PREDEFINED_MP4]]))));
    const mp4a = box("mp4a", fields([[6, 0], [2, 1], [8, 0], [2, channels], [2, 16], [4, 0], [2, sampleRate], [2, 0]]), esds);
    const audioTrack = this.#track({
      id: AUDIO_TRACK_ID,
      handler: HANDLER_AUDIO,
      timescale: sampleRate,
      duration: this.#sounds.length * AAC_FRAME_SAMPLES,
      header: box("smhd", fields([[8, 0]])),
      entry: mp4a,
      tables: [table("stts", [1, this.#sounds.length, AAC_FRAME_SAMPLES]), ...this.#sampleTables(this.#sounds, sizes.audio, offsets.audio)],
      lead: 0,
    });

    const seconds = Math.max(pictures.length / frameRate, (this.#sounds.length * AAC_FRAME_SAMPLES) / sampleRate);
    const mvhd = box(
      "mvhd",
      fields([[12, 0], [4, MOVIE_TIMESCALE], [4, Math.round(seconds * MOVIE_TIMESCALE)], [4, FIXED_ONE], [2, FULL_VOLUME], [10, 0]]),
      UNITY_MATRIX,
      fields([[24, 0], [4, AUDIO_TRACK_ID + 1]]),
    );
    return box("moov", mvhd, videoTrack, audioTrack);
  }

  /**
   * The finished file.
   * @returns {Blob | null} null when there is no picture, no sound, or an encoder never said how to decode its work
   */
  finish() {
    if (!this.#pictures.length || !this.#sounds.length || !this.videoConfig || !this.audioConfig) return null;
    const { frameRate, sampleRate } = this.shape;
    const sizes = {
      video: chunkSizes(this.#pictures.length, Math.max(1, Math.round(frameRate * CHUNK_SECONDS))),
      audio: chunkSizes(this.#sounds.length, Math.max(1, Math.round((sampleRate / AAC_FRAME_SAMPLES) * CHUNK_SECONDS))),
    };
    // The data, in file order: a chunk of pictures, a chunk of sound, and so on. Offsets count from the data's start.
    const data = [];
    const offsets = { video: [], audio: [] };
    const taken = { video: 0, audio: 0 };
    const samples = { video: this.#pictures.map((picture) => picture.data), audio: this.#sounds };
    let at = 0;
    for (let turn = 0; turn < Math.max(sizes.video.length, sizes.audio.length); turn++) {
      for (const kind of ["video", "audio"]) {
        if (turn >= sizes[kind].length) continue;
        offsets[kind].push(at);
        for (const sample of samples[kind].slice(taken[kind], taken[kind] + sizes[kind][turn])) {
          data.push(sample);
          at += sample.length;
        }
        taken[kind] += sizes[kind][turn];
      }
    }
    const ftyp = box("ftyp", fields([[4, "isom"], [4, 0x200], [4, "isom"], [4, "iso2"], [4, "avc1"], [4, "mp41"]]));
    // The index comes first, so its own size moves the data: it is built once to learn that size, then for real
    const dataStart = ftyp.length + this.#moov(sizes, offsets).length + 8;
    const placed = { video: offsets.video.map((offset) => offset + dataStart), audio: offsets.audio.map((offset) => offset + dataStart) };
    const moov = this.#moov(sizes, placed);
    return new Blob([ftyp, moov, fields([[4, at + 8], [4, "mdat"]]), ...data], { type: MIME });
  }
}
