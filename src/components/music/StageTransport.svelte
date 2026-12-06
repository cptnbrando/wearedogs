<script>
  /**
   * StageTransport: the full-screen visualizer's transport, on one line.
   * Previous, play or pause, next, then the seek bar with the time either
   * side of it. It asks the player (lib/AudioCore.svelte.js) for everything,
   * so a tab or device that only follows the sound steers it the same way.
   */
  import { Play, Pause, SkipBack, SkipForward } from "lucide-svelte";
  import { audioCore } from "../../lib/AudioCore.svelte.js";
  import { formatSongTime } from "../../lib/songClock.js";

  const SEEK_STEP_S = 0.1;
  /** The bar's length before the song's own is known. */
  const UNKNOWN_LENGTH_S = 100;
  const PERCENT = 100;

  let length = $derived(audioCore.duration || UNKNOWN_LENGTH_S);
  let played = $derived(audioCore.duration > 0 ? Math.min(PERCENT, (audioCore.currentTime / audioCore.duration) * PERCENT) : 0);

  /** Dragging moves the song; letting go on a paused song starts it there, as the player's own bar does. */
  function seek(event, release) {
    const seconds = parseFloat(event.currentTarget.value);
    if (release && !audioCore.isPlaying) return audioCore.play(seconds);
    audioCore.seek(seconds);
  }
</script>

<div
  class="stage-transport flex w-full items-center gap-1 rounded-lg border border-white/10 bg-black/60 p-1 backdrop-blur-md sm:max-w-md md:max-w-lg lg:max-w-lg xl:max-w-xl 2xl:max-w-3xl 2xl:gap-2"
>
  <button type="button" class="stage-btn" onclick={() => audioCore.prevTrack()} aria-label="Previous" title="Previous">
    <SkipBack size={15} />
  </button>
  <button
    type="button"
    class="stage-btn stage-btn-play"
    onclick={() => audioCore.togglePlay()}
    aria-label={audioCore.isPlaying ? "Pause" : "Play"}
    title={audioCore.isPlaying ? "Pause" : "Play"}
  >
    {#if audioCore.isPlaying}<Pause size={15} fill="currentColor" />{:else}<Play size={15} fill="currentColor" />{/if}
  </button>
  <button type="button" class="stage-btn" onclick={() => audioCore.nextTrack()} aria-label="Next" title="Next">
    <SkipForward size={15} />
  </button>
  <span class="stage-time text-[10px] md:text-[11px] 2xl:text-[14px]">{formatSongTime(audioCore.currentTime)}</span>
  <input
    type="range"
    class="stage-seek min-w-0 flex-1"
    style="--played: {played}%"
    min="0"
    max={length}
    step={SEEK_STEP_S}
    value={audioCore.currentTime}
    oninput={(event) => seek(event, false)}
    onchange={(event) => seek(event, true)}
    aria-label="Seek"
  />
  <span class="stage-time text-[10px] md:text-[11px] 2xl:text-[14px]">{formatSongTime(audioCore.duration)}</span>
</div>

<style lang="scss">
  @use "../../styles/variables" as *;

  .stage-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    min-width: 30px;
    height: 30px;
    border-radius: 6px;
    color: $color-blog-ink;
    transition: background $transition-speed-fast ease, color $transition-speed-fast ease;

    &:hover,
    &:focus-visible {
      background: $bg-blog-hover;
      color: $color-blog-ink-strong;
    }
  }

  .stage-btn-play {
    color: $color-blog-ink-strong;
  }

  .stage-time {
    flex-shrink: 0;
    min-width: 2.6em;
    padding: 0 2px;
    text-align: center;
    font-family: monospace;
    color: $color-blog-ink;
    font-variant-numeric: tabular-nums;
  }

  // The bar: a thin track, filled up to where the song is, in the player's accent
  .stage-seek {
    -webkit-appearance: none;
    appearance: none;
    height: 30px;
    margin: 0 4px;
    background: transparent;
    cursor: pointer;

    &::-webkit-slider-runnable-track {
      height: 4px;
      border-radius: 2px;
      background: linear-gradient(
        to right,
        rgb(var(--mp-accent-rgb, 255, 255, 255)) var(--played),
        $stage-seek-rest var(--played)
      );
    }

    &::-moz-range-track {
      height: 4px;
      border-radius: 2px;
      background: $stage-seek-rest;
    }

    &::-moz-range-progress {
      height: 4px;
      border-radius: 2px;
      background: rgb(var(--mp-accent-rgb, 255, 255, 255));
    }

    &::-webkit-slider-thumb {
      -webkit-appearance: none;
      width: 12px;
      height: 12px;
      margin-top: -4px;
      border-radius: 50%;
      background: $color-blog-ink-strong;
    }

    &::-moz-range-thumb {
      width: 12px;
      height: 12px;
      border: none;
      border-radius: 50%;
      background: $color-blog-ink-strong;
    }

    &:focus-visible {
      outline: 1px solid rgb(var(--mp-accent-rgb, 255, 255, 255));
      outline-offset: 2px;
      border-radius: 4px;
    }
  }

  // TV and ultra-wide: bigger targets for a remote or a pointer across the room
  @media (min-width: 1536px) {
    .stage-btn {
      min-width: 44px;
      height: 44px;
    }

    .stage-seek {
      height: 44px;
    }
  }
</style>
