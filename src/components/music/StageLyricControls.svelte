<script>
  /**
   * StageLyricControls: the full-screen visualizer's top row. Whole lyric
   * lines or one word at a time, lyrics on or off, where the line sits (top,
   * middle, bottom, or small in the bottom left or top right corner), its font
   * and its size, then the MilkDrop timer (StageTimerButton). The lyric choices
   * are kept by lib/lyrics.svelte.js, and Settings has the same ones
   * (apps/settings/LyricsCard). Leaving full screen is on the bottom row.
   */
  import { Speech, ListMusic, ArrowUpToLine, ArrowDownToLine, FoldVertical, CornerDownLeft, CornerUpLeft, CornerUpRight } from "lucide-svelte";
  import { lyrics, LYRIC_PLACES, LYRIC_FONTS, LYRIC_SIZES } from "../../lib/lyrics.svelte.js";
  import StrikeToggle from "./StrikeToggle.svelte";
  import StageTimerButton from "./StageTimerButton.svelte";

  const PLACE_ICONS = { top: ArrowUpToLine, middle: FoldVertical, bottom: ArrowDownToLine, "bottom-left": CornerDownLeft, "top-left": CornerUpLeft, "top-right": CornerUpRight };
  const PLACE_NAMES = { top: "at the top", middle: "in the middle", bottom: "at the bottom", "bottom-left": "in the bottom left corner", "top-left": "in the top left corner", "top-right": "in the top right corner" };

  /** @type {{ hasLyrics: boolean, showTimer: boolean }} hasLyrics: the song playing has lyrics; showTimer: MilkDrop is on, so its timer has a show to move on */
  let { hasLyrics, showTimer } = $props();

  let font = $derived(LYRIC_FONTS.find((entry) => entry.id === lyrics.font));
  let size = $derived(LYRIC_SIZES.find((entry) => entry.id === lyrics.size));
  let PlaceIcon = $derived(PLACE_ICONS[lyrics.place]);

  /** The entry after the current one, wrapping round. */
  function after(list, current) {
    return list[(list.indexOf(current) + 1) % list.length];
  }
</script>

<div class="flex items-center gap-1 rounded-lg border border-white/10 bg-black/60 p-1 backdrop-blur-md">
  <button
    type="button"
    class="stage-btn"
    class:stage-btn-on={lyrics.whole}
    aria-pressed={lyrics.whole}
    aria-label="Show each lyric line whole"
    title={lyrics.whole ? "Lyrics: whole lines. Tap for one word at a time." : "Lyrics: one word at a time. Tap for whole lines."}
    onclick={() => lyrics.setPrefs({ whole: !lyrics.whole })}
  >
    <ListMusic size={15} />
  </button>
  <StrikeToggle
    class="stage-btn"
    on={lyrics.shown}
    dim={!hasLyrics}
    label={lyrics.shown ? (hasLyrics ? "Lyrics: on" : "Lyrics: on. This song has none yet.") : "Lyrics: off"}
    onclick={() => lyrics.setPrefs({ shown: !lyrics.shown })}
  >
    <Speech size={15} />
  </StrikeToggle>
  {#if lyrics.shown}
    <button
      type="button"
      class="stage-btn"
      aria-label="Lyrics sit {PLACE_NAMES[lyrics.place]}. Tap to move them."
      title="Lyrics sit {PLACE_NAMES[lyrics.place]}. Tap to move them."
      onclick={() => lyrics.setPrefs({ place: after(LYRIC_PLACES, lyrics.place) })}
    >
      <PlaceIcon size={15} />
    </button>
    <button
      type="button"
      class="stage-btn stage-btn-wide"
      style="font-family: {font.stack}"
      aria-label="Lyric font: {font.name}. Tap for the next one."
      title="Lyric font: {font.name}. Tap for the next one."
      onclick={() => lyrics.setPrefs({ font: after(LYRIC_FONTS, font).id })}
    >
      {font.name}
    </button>
    <button
      type="button"
      class="stage-btn"
      aria-label="Lyric size: {size.name}. Tap to change it."
      title="Lyric size: {size.name}. Tap to change it."
      onclick={() => lyrics.setPrefs({ size: after(LYRIC_SIZES, size).id })}
    >
      {size.id.toUpperCase()}
    </button>
  {/if}
  {#if showTimer}
    <StageTimerButton />
  {/if}
</div>

<style lang="scss">
  @use "../../styles/variables" as *;

  div :global(.stage-btn) {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    min-width: 30px;
    height: 30px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 700;
    color: $color-blog-ink;
    transition: background $transition-speed-fast ease, color $transition-speed-fast ease;
  }

  div :global(.stage-btn:hover),
  div :global(.stage-btn:focus-visible) {
    background: $bg-blog-hover;
    color: $color-blog-ink-strong;
  }

  .stage-btn-on {
    color: $color-neon-green;
  }

  .stage-btn-wide {
    padding: 0 8px;
    min-width: 52px;
  }

  // TV and ultra-wide: bigger targets for a remote or a pointer across the room
  @media (min-width: 1536px) {
    div :global(.stage-btn) {
      min-width: 44px;
      height: 44px;
      font-size: 14px;
    }

    .stage-btn-wide {
      min-width: 76px;
    }
  }
</style>
