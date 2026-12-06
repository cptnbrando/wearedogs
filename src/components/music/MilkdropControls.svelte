<script>
  /**
   * MilkdropControls: the full-screen visualizer's MilkDrop deck. Previous and
   * next, the name of what is on (tap it for the list), a heart to keep it,
   * whole lyric lines or one word at a time, shuffle, a thumbs-down to never
   * see it again (kept two buttons away from the heart, so a thumb aiming for
   * one does not land on the other), and the timer: what moves the show on to
   * the next preset. "Hearts only" is in the list (PresetList), on its hearts tab.
   * The timer steps through choreographed (the song's own breakpoints, set in
   * the Captions app; only for a song that has them), the half-minute clock,
   * and off.
   * It only asks; the deck (lib/visualizer/presetDeck) and its engine do the work.
   */
  import { onDestroy } from "svelte";
  import { ChevronLeft, ChevronRight, Shuffle, Heart, ThumbsDown, ListMusic, Clapperboard, TimerOff } from "lucide-svelte";
  import { presetDeck, TIMER_CHOREO, TIMER_CLOCK, TIMER_OFF } from "../../lib/visualizer/presetDeck.svelte.js";
  import { lyrics } from "../../lib/lyrics.svelte.js";
  import { AUTO_ADVANCE_MS } from "../../lib/visualizer/MilkdropEngine.js";
  import PresetList from "./PresetList.svelte";

  const AUTO_SECONDS = AUTO_ADVANCE_MS / 1000;
  /** Each timer setting by name: shown in the deck for a moment when it is picked. */
  const TIMER_NAMES = {
    [TIMER_CHOREO]: "Choreographed",
    [TIMER_CLOCK]: `${AUTO_SECONDS} second timer`,
    [TIMER_OFF]: "Timer off",
  };
  const TIMER_HINTS = {
    [TIMER_CHOREO]: "Choreographed: the preset changes where this song says. Tap for the timer.",
    [TIMER_CLOCK]: `A new preset every ${AUTO_SECONDS} seconds. Tap to turn the timer off.`,
    [TIMER_OFF]: "The preset changes only when you ask. Tap to turn the timer on.",
  };
  const NO_CHOREO_HINT = " This song has no choreography yet.";
  /** How long the picked setting's name stays in the deck. */
  const TIMER_NAME_MS = 1800;

  let listOpen = $state(false);
  /** The timer setting just picked, by name, until it gives the preset's name its place back. */
  let timerName = $state("");
  let timerNameTimer = null;
  let hearted = $derived(presetDeck.isFavorite(presetDeck.current));
  let timerMode = $derived(presetDeck.mode);
  let timerHint = $derived(TIMER_HINTS[timerMode] + (presetDeck.choreographed ? "" : NO_CHOREO_HINT));

  function cycleTimer() {
    timerName = TIMER_NAMES[presetDeck.cycleTimer()];
    clearTimeout(timerNameTimer);
    timerNameTimer = setTimeout(() => (timerName = ""), TIMER_NAME_MS);
  }

  onDestroy(() => clearTimeout(timerNameTimer));
</script>

<div
  class="milkdrop-deck flex w-full flex-col gap-2 sm:max-w-md md:max-w-lg xl:max-w-xl 2xl:max-w-3xl 2xl:gap-3"
>
  {#if listOpen}
    <div
      class="flex max-h-[40vh] flex-col overflow-hidden rounded-lg border border-white/10 bg-black/75 backdrop-blur-md sm:max-h-[50vh] 2xl:max-h-[60vh]"
    >
      <PresetList />
    </div>
  {/if}

  <div
    class="flex items-center gap-1 rounded-lg border border-white/10 bg-black/60 p-1 backdrop-blur-md"
  >
    <button type="button" class="deck-btn" onclick={() => presetDeck.previous()} aria-label="Previous preset" title="Previous preset">
      <ChevronLeft size={16} />
    </button>
    <button type="button" class="deck-btn" onclick={() => presetDeck.next()} aria-label="Next preset" title="Next preset">
      <ChevronRight size={16} />
    </button>
    <button
      type="button"
      class="min-w-0 flex-1 truncate px-2 text-left font-mono text-[10px] uppercase tracking-wider text-white/80 hover:text-white md:text-[11px] 2xl:text-[14px]"
      aria-expanded={listOpen}
      title={listOpen ? "Hide the preset list" : "Browse presets"}
      onclick={() => (listOpen = !listOpen)}
    >
      {timerName || presetDeck.current || "Loading MilkDrop…"}
    </button>
    <span class="sr-only" role="status">{timerName}</span>
    <button
      type="button"
      class="deck-btn deck-heart"
      class:deck-hearted={hearted}
      aria-pressed={hearted}
      aria-label={hearted ? "Take the heart off this preset" : "Heart this preset"}
      title={hearted ? "In your hearts. Tap to take it out." : "Heart this preset"}
      onclick={() => presetDeck.toggleFavorite()}
    >
      <Heart size={14} fill={hearted ? "currentColor" : "none"} />
    </button>
    <button
      type="button"
      class="deck-btn"
      class:deck-btn-on={lyrics.whole}
      aria-pressed={lyrics.whole}
      aria-label="Show each lyric line whole"
      title={lyrics.whole ? "Lyrics: whole lines. Tap for one word at a time." : "Lyrics: one word at a time. Tap for whole lines."}
      onclick={() => lyrics.setPrefs({ whole: !lyrics.whole })}
    >
      <ListMusic size={14} />
    </button>
    <button
      type="button"
      class="deck-btn"
      class:deck-btn-on={presetDeck.shuffle}
      aria-pressed={presetDeck.shuffle}
      aria-label="Shuffle presets"
      title={presetDeck.shuffle ? "Shuffle: on" : "Shuffle: off, presets go in order"}
      onclick={() => presetDeck.setShuffle(!presetDeck.shuffle)}
    >
      <Shuffle size={14} />
    </button>
    <button
      type="button"
      class="deck-btn"
      aria-label="Never show this preset again"
      title="Never show this preset again (the PRESETS list keeps it, to bring back)"
      disabled={!presetDeck.current}
      onclick={() => presetDeck.toggleDislike()}
    >
      <ThumbsDown size={14} />
    </button>
    <button
      type="button"
      class="deck-btn"
      class:deck-btn-on={timerMode !== TIMER_OFF}
      aria-label={timerHint}
      title={timerHint}
      onclick={cycleTimer}
    >
      {#if timerMode === TIMER_CHOREO}
        <Clapperboard size={14} />
      {:else if timerMode === TIMER_OFF}
        <TimerOff size={14} />
      {:else}
      <!-- A stopwatch whose hand goes once round while a preset plays and is at
           the top when the next one comes on. Each new preset starts it over. -->
      {#key presetDeck.current}
        <svg
          class="deck-timer deck-timer-running"
          style="--auto-ms: {AUTO_ADVANCE_MS}ms"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <line x1="10" x2="14" y1="2" y2="2" />
          <circle cx="12" cy="14" r="8" />
          <line class="deck-timer-hand" x1="12" y1="14" x2="12" y2="8.5" />
        </svg>
      {/key}
      {/if}
    </button>
  </div>
</div>

<style lang="scss">
  @use "../../styles/variables" as *;

  .deck-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 30px;
    height: 30px;
    border-radius: 6px;
    color: $color-blog-ink;
    transition: background $transition-speed-fast ease, color $transition-speed-fast ease, transform $transition-speed-fast ease;

    &:hover,
    &:focus-visible {
      background: $bg-blog-hover;
      color: $color-blog-ink-strong;
    }

    &:active {
      transform: scale(0.88);
    }
  }

  .deck-btn-on {
    color: $color-neon-green;
  }

  .deck-hearted {
    color: $color-like-fill;
  }

  .deck-timer-hand {
    transform-box: view-box;
    transform-origin: 12px 14px;
  }

  // The hand sweeps once round; the watch gives a little kick when it reaches the top again
  .deck-timer-running {
    animation: deck-timer-kick 0.35s ease-out;

    .deck-timer-hand {
      animation: deck-timer-sweep var(--auto-ms) linear forwards;
    }
  }

  @keyframes deck-timer-sweep {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes deck-timer-kick {
    0% {
      transform: scale(1.3);
    }
    100% {
      transform: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .deck-timer-running,
    .deck-timer-running .deck-timer-hand {
      animation: none;
    }
  }

  // TV and ultra-wide: bigger targets for a remote or a pointer across the room
  @media (min-width: 1536px) {
    .deck-btn {
      width: 44px;
      height: 44px;
    }
  }
</style>
