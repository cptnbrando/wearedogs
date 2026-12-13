<script>
  /**
   * MilkdropControls: the full-screen visualizer's MilkDrop deck. Previous and
   * next, the name of what is on (tap it for the list), a heart to keep it,
   * shuffle, a thumbs-down to never see it again (kept a button away from the
   * heart, so a thumb aiming for one does not land on the other), and leaving
   * full screen on the far right. "Hearts only" is in the list (PresetList), on
   * its hearts tab. The timer sits in the top row (StageTimerButton); the
   * setting it picks is named here for a moment (stageTimer).
   * It only asks; the deck (lib/visualizer/presetDeck) and its engine do the work.
   */
  import { ChevronLeft, ChevronRight, Shuffle, Heart, ThumbsDown, Minimize } from "lucide-svelte";
  import { presetDeck } from "../../lib/visualizer/presetDeck.svelte.js";
  import { stageTimer } from "./stageTimer.svelte.js";
  import PresetList from "./PresetList.svelte";

  /** @type {{ onExit: () => void }} onExit: leaves full screen */
  let { onExit } = $props();

  let listOpen = $state(false);
  let hearted = $derived(presetDeck.isFavorite(presetDeck.current));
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
      {stageTimer.name || presetDeck.current || "Loading MilkDrop…"}
    </button>
    <span class="sr-only" role="status">{stageTimer.name}</span>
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
    <button type="button" class="deck-btn" onclick={onExit} aria-label="Leave full screen" title="Leave full screen">
      <Minimize size={14} />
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

  // TV and ultra-wide: bigger targets for a remote or a pointer across the room
  @media (min-width: 1536px) {
    .deck-btn {
      width: 44px;
      height: 44px;
    }
  }
</style>
