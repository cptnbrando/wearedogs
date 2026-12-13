<script>
  /**
   * StageTimerButton: what moves the full-screen show on to the next preset.
   * It steps through choreographed (the song's own breakpoints, set in the
   * Captions app; only for a song that has them), the half-minute clock, and
   * off. Sits in the top row (StageLyricControls) and takes its look from
   * that row's .stage-btn.
   */
  import { Clapperboard, TimerOff } from "lucide-svelte";
  import { presetDeck, TIMER_CHOREO, TIMER_CLOCK, TIMER_OFF } from "../../lib/visualizer/presetDeck.svelte.js";
  import { AUTO_ADVANCE_MS } from "../../lib/visualizer/MilkdropEngine.js";
  import { AUTO_SECONDS, cycleStageTimer } from "./stageTimer.svelte.js";

  const TIMER_HINTS = {
    [TIMER_CHOREO]: "Choreographed: the preset changes where this song says. Tap for the timer.",
    [TIMER_CLOCK]: `A new preset every ${AUTO_SECONDS} seconds. Tap to turn the timer off.`,
    [TIMER_OFF]: "The preset changes only when you ask. Tap to turn the timer on.",
  };
  const NO_CHOREO_HINT = " This song has no choreography yet.";

  let timerMode = $derived(presetDeck.mode);
  let timerHint = $derived(TIMER_HINTS[timerMode] + (presetDeck.choreographed ? "" : NO_CHOREO_HINT));
</script>

<button
  type="button"
  class="stage-btn"
  class:timer-on={timerMode !== TIMER_OFF}
  aria-label={timerHint}
  title={timerHint}
  onclick={cycleStageTimer}
>
  {#if timerMode === TIMER_CHOREO}
    <Clapperboard size={15} />
  {:else if timerMode === TIMER_OFF}
    <TimerOff size={15} />
  {:else if timerMode === TIMER_CLOCK}
    <!-- A stopwatch whose hand goes once round while a preset plays and is at
         the top when the next one comes on. Each new preset starts it over. -->
    {#key presetDeck.current}
      <svg
        class="timer-running"
        style="--auto-ms: {AUTO_ADVANCE_MS}ms"
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <line x1="10" x2="14" y1="2" y2="2" />
        <circle cx="12" cy="14" r="8" />
        <line class="timer-hand" x1="12" y1="14" x2="12" y2="8.5" />
      </svg>
    {/key}
  {/if}
</button>

<style lang="scss">
  @use "../../styles/variables" as *;

  .timer-on {
    color: $color-neon-green;
  }

  .timer-hand {
    transform-box: view-box;
    transform-origin: 12px 14px;
  }

  // The hand sweeps once round; the watch gives a little kick when it reaches the top again
  .timer-running {
    animation: timer-kick 0.35s ease-out;

    .timer-hand {
      animation: timer-sweep var(--auto-ms) linear forwards;
    }
  }

  @keyframes timer-sweep {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes timer-kick {
    0% {
      transform: scale(1.3);
    }
    100% {
      transform: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .timer-running,
    .timer-running .timer-hand {
      animation: none;
    }
  }
</style>
