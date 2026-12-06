/**
 * videoRenderer.js
 * Makes the video without playing the song. Every frame is drawn for its own
 * moment of the song and handed to the browser's encoders (WebCodecs), one
 * after the other as fast as the computer goes, so a three-minute song is
 * done in a fraction of that, and comes out the same whether the tab is in
 * front or not. The result is an .mp4 (H.264 picture, AAC sound), written by
 * mp4Writer.js. Nothing is uploaded.
 *
 * videoRecorder.js is the other way to make one: it records the screen's
 * canvas while the song plays, for browsers without these encoders.
 */

import { Mp4Writer } from "./mp4Writer.js";

export const FRAME_RATE = 30;
/** Enough for MilkDrop's fine detail at 1080p without the file ballooning. */
const VIDEO_BITS_PER_SECOND = 16000000;
const AUDIO_BITS_PER_SECOND = 192000;
/** A frame that needs no other to decode, this often: a video can be cut or scrubbed there. */
const KEY_FRAME_EVERY = FRAME_RATE * 2;
/** Frames waiting for the encoder before the drawing waits for it. */
const MAX_QUEUE = 6;
const MICROSECONDS = 1000000;
/** H.264 at level 4.0, best first: High, Main, Baseline. */
const VIDEO_CODECS = ["avc1.640028", "avc1.4d0028", "avc1.42e028"];
const AUDIO_CODEC = "mp4a.40.2";
const CHANNELS = 2;
/** The visualizer listens to this many of the latest samples each frame (Butterchurn's own number). */
const LEVEL_SAMPLES = 1024;
const BYTE_MIDDLE = 128;
const BYTE_TOP = 255;
/** AAC's sample rates, as the two bytes that tell a decoder about the sound name them. */
const AAC_RATE_INDEX = { 96000: 0, 88200: 1, 64000: 2, 48000: 3, 44100: 4, 32000: 5, 24000: 6, 22050: 7 };
const AAC_LOW_COMPLEXITY = 2;
const DEQUEUE = "dequeue";

/** True where this browser has the encoders to make a video this way. */
export const CAN_RENDER_FAST =
  typeof VideoEncoder === "function" && typeof AudioEncoder === "function" && typeof VideoFrame === "function" && typeof AudioData === "function";

/**
 * The encoder settings this browser takes for a video of this size and sound.
 * @param {number} width
 * @param {number} height
 * @param {number} sampleRate
 * @returns {Promise<{ video: VideoEncoderConfig, audio: AudioEncoderConfig } | null>} null when it takes none
 */
export async function renderSetup(width, height, sampleRate) {
  if (!CAN_RENDER_FAST || !(sampleRate in AAC_RATE_INDEX)) return null;
  const audio = { codec: AUDIO_CODEC, sampleRate, numberOfChannels: CHANNELS, bitrate: AUDIO_BITS_PER_SECOND };
  try {
    if (!(await AudioEncoder.isConfigSupported(audio)).supported) return null;
    for (const codec of VIDEO_CODECS) {
      const video = { codec, width, height, bitrate: VIDEO_BITS_PER_SECOND, framerate: FRAME_RATE, avc: { format: "avc" } };
      if ((await VideoEncoder.isConfigSupported(video)).supported) return { video, audio };
    }
  } catch (e) {
    return null;
  }
  return null;
}

/** One turn of the page's own work (a tap on Stop, the progress bar), without the wait a hidden tab puts on timers. */
function breathe() {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(0);
  });
}

/**
 * What an encoder handed over: the encoded bytes, and how to decode them when it says (it does with its first piece).
 * @param {EncodedVideoChunk | EncodedAudioChunk} chunk
 * @param {object} [meta]
 * @returns {{ data: Uint8Array, config: Uint8Array | null }}
 */
function handedOver(chunk, meta) {
  const data = new Uint8Array(chunk.byteLength);
  chunk.copyTo(data);
  const description = meta && meta.decoderConfig && meta.decoderConfig.description;
  if (!description) return { data, config: null };
  // A buffer, or a view of one
  return { data, config: new Uint8Array(description.buffer || description, description.byteOffset || 0, description.byteLength) };
}

/**
 * Waits while an encoder has more waiting than it should.
 * @param {VideoEncoder | AudioEncoder} encoder
 * @returns {Promise<void>}
 */
function settle(encoder) {
  if (encoder.state !== "configured" || encoder.encodeQueueSize <= MAX_QUEUE) return Promise.resolve();
  return new Promise((resolve) => encoder.addEventListener(DEQUEUE, () => resolve(settle(encoder)), { once: true }));
}

export class VideoRenderer {
  #stopped = false;
  #failed = false;
  /** The visualizer's ears for one frame: the newest samples as bytes, both channels and their mix. */
  #levels = {
    timeByteArray: new Uint8Array(LEVEL_SAMPLES),
    timeByteArrayL: new Uint8Array(LEVEL_SAMPLES),
    timeByteArrayR: new Uint8Array(LEVEL_SAMPLES),
  };

  /**
   * @param {object} job
   * @param {HTMLCanvasElement} job.canvas - the finished frame, drawn by `draw`
   * @param {AudioBuffer} job.sound - the song, decoded
   * @param {number} job.from - where the video starts in the song, in seconds
   * @param {number} job.to - where it ends
   * @param {{ video: VideoEncoderConfig, audio: AudioEncoderConfig }} job.setup - from renderSetup()
   * @param {(seconds: number, step: number, levels: object) => void} job.draw - draws the frame for that moment onto the canvas;
   *   step: seconds since the frame before; levels: the sound just before that moment, for Butterchurn's render()
   * @param {(share: number) => void} job.onProgress - 0 to 1
   */
  constructor(job) {
    this.job = job;
    const sound = job.sound;
    this.left = sound.getChannelData(0);
    this.right = sound.numberOfChannels > 1 ? sound.getChannelData(1) : this.left;
  }

  /** Ends the video here: what is drawn so far is kept. */
  stop() {
    this.#stopped = true;
  }

  /** @param {number} end - the sample the frame's moment falls on: the bytes are the LEVEL_SAMPLES before it */
  #listen(end) {
    const { timeByteArray, timeByteArrayL, timeByteArrayR } = this.#levels;
    for (let i = 0; i < LEVEL_SAMPLES; i++) {
      const at = end - LEVEL_SAMPLES + i;
      const left = at >= 0 && at < this.left.length ? this.left[at] : 0;
      const right = at >= 0 && at < this.right.length ? this.right[at] : 0;
      timeByteArrayL[i] = Math.max(0, Math.min(BYTE_TOP, Math.floor(BYTE_MIDDLE * (1 + left))));
      timeByteArrayR[i] = Math.max(0, Math.min(BYTE_TOP, Math.floor(BYTE_MIDDLE * (1 + right))));
      timeByteArray[i] = Math.max(0, Math.min(BYTE_TOP, Math.floor(BYTE_MIDDLE * (1 + (left + right) / 2))));
    }
  }

  /**
   * The song's samples from `start` to `end`, for the sound encoder.
   * @param {number} start - sample index
   * @param {number} end
   * @param {number} first - the video's first sample: times count from it
   * @returns {AudioData}
   */
  #slice(start, end, first) {
    const count = end - start;
    const data = new Float32Array(count * CHANNELS);
    data.set(this.left.subarray(start, end));
    data.set(this.right.subarray(start, end), count);
    return new AudioData({
      format: "f32-planar",
      sampleRate: this.job.sound.sampleRate,
      numberOfFrames: count,
      numberOfChannels: CHANNELS,
      timestamp: Math.round(((start - first) / this.job.sound.sampleRate) * MICROSECONDS),
      data,
    });
  }

  /**
   * Draws and encodes the whole video.
   * @returns {Promise<Blob | null>} the .mp4, or null when the encoders failed or nothing was drawn
   */
  async run() {
    const { canvas, sound, from, to, setup, draw, onProgress } = this.job;
    const rate = sound.sampleRate;
    const writer = new Mp4Writer({
      width: setup.video.width,
      height: setup.video.height,
      frameRate: FRAME_RATE,
      sampleRate: rate,
      channels: CHANNELS,
      audioBitrate: AUDIO_BITS_PER_SECOND,
    });
    // Encoders that do not say how to decode their sound get the standard two bytes for it
    writer.audioConfig = new Uint8Array([(AAC_LOW_COMPLEXITY << 3) | (AAC_RATE_INDEX[rate] >> 1), ((AAC_RATE_INDEX[rate] & 1) << 7) | (CHANNELS << 3)]);
    const fail = () => (this.#failed = true);
    const pictures = new VideoEncoder({
      output: (chunk, meta) => {
        const { data, config } = handedOver(chunk, meta);
        if (config) writer.videoConfig = config;
        writer.addVideo(data, chunk.type === "key", chunk.timestamp / MICROSECONDS);
      },
      error: fail,
    });
    const sounds = new AudioEncoder({
      output: (chunk, meta) => {
        const { data, config } = handedOver(chunk, meta);
        if (config) writer.audioConfig = config;
        writer.addAudio(data);
      },
      error: fail,
    });
    pictures.configure(setup.video);
    sounds.configure(setup.audio);

    const frames = Math.max(1, Math.round((to - from) * FRAME_RATE));
    const first = Math.round(from * rate);
    let heard = first;
    for (let i = 0; i < frames && !this.#stopped && !this.#failed && writer.hasRoom; i++) {
      const seconds = from + i / FRAME_RATE;
      this.#listen(Math.round(seconds * rate));
      draw(seconds, 1 / FRAME_RATE, this.#levels);
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * MICROSECONDS) / FRAME_RATE), duration: Math.round(MICROSECONDS / FRAME_RATE) });
      pictures.encode(frame, { keyFrame: i % KEY_FRAME_EVERY === 0 });
      frame.close();
      // The sound that goes with this frame
      const until = Math.min(this.left.length, first + Math.round(((i + 1) * rate) / FRAME_RATE));
      if (until > heard) {
        const piece = this.#slice(heard, until, first);
        sounds.encode(piece);
        piece.close();
        heard = until;
      }
      onProgress((i + 1) / frames);
      await settle(pictures);
      await breathe();
    }

    try {
      if (!this.#failed) await Promise.all([pictures.flush(), sounds.flush()]);
    } catch (e) {
      this.#failed = true;
    }
    if (pictures.state !== "closed") pictures.close();
    if (sounds.state !== "closed") sounds.close();
    return this.#failed ? null : writer.finish();
  }
}
