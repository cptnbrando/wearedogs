/**
 * screenWake.js
 * Keeps the screen on while something is being watched: the full-screen
 * visualizer with a song playing, the way a full-screen video does.
 *
 * The browser's Screen Wake Lock does the work where there is one (Chrome 84,
 * Safari 16.4, Firefox 126, and only on https pages). The browser takes the
 * lock back whenever the page is hidden, so it is asked for again when the
 * page comes back. Where there is no such lock, or the phone's battery saver
 * refuses it, the screen dims on the device's own timer as it always did.
 */

const WAKE_TYPE = "screen";
const VISIBLE = "visible";

class ScreenWake {
  /** How many callers want the screen on right now. */
  #holders = 0;
  /** @type {{ release: () => Promise<void> } | null} the browser's lock, while it is held */
  #lock = null;
  #asking = false;

  constructor() {
    if (typeof document === "undefined") return;
    document.addEventListener("visibilitychange", () => this.#ask());
  }

  /**
   * Keeps the screen on until the returned function is called.
   * @returns {() => void} lets the screen go again; calling it twice does nothing more
   */
  hold() {
    let held = true;
    this.#holders += 1;
    this.#ask();
    return () => {
      if (!held) return;
      held = false;
      this.#holders -= 1;
      if (!this.#holders) this.#drop();
    };
  }

  #drop() {
    const lock = this.#lock;
    this.#lock = null;
    if (lock) lock.release().catch(() => {});
  }

  async #ask() {
    if (!this.#holders || this.#lock || this.#asking) return;
    if (typeof navigator === "undefined" || !navigator.wakeLock || document.visibilityState !== VISIBLE) return;
    this.#asking = true;
    try {
      const lock = await navigator.wakeLock.request(WAKE_TYPE);
      // The browser lets go by itself when the page is hidden: forget the lock, and when the page is
      // already back by the time that is said, ask again now (the visibility change came first)
      lock.addEventListener("release", () => {
        if (this.#lock !== lock) return;
        this.#lock = null;
        this.#ask();
      });
      this.#lock = lock;
    } catch (e) {
      // Battery saver, or the page left the screen meanwhile: the device's own timer stands
    }
    this.#asking = false;
    // Nobody wants it any more: it was let go of while the browser was still answering
    if (!this.#holders) this.#drop();
  }
}

export const screenWake = new ScreenWake();
