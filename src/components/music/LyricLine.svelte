<script>
  /**
   * The lyric line: the words of the song as they are sung, on one row, each
   * word flashing in at its moment. Never a second row: a line too wide for
   * its place is shrunk to fit.
   *
   * `slot` is the small line in the player, under its controls at the bottom
   * left: plain text, as a text box would show it. It starts at the player
   * column's left edge and has the column's whole width, wherever the place
   * kept for it sits (.lyric-slot-place in styles/music-panel.scss). `stage` is the big one over
   * the full-screen visualizer, placed top, middle or bottom, in the listener's
   * font and size (lib/lyrics.svelte.js keeps the choice).
   *
   * The clock is the song's own (lib/songClock.js), read every frame, so a word
   * lands on the beat it was timed to rather than on the player's slower tick.
   */
  import { tick } from "svelte";
  import { songTime } from "../../lib/songClock.js";
  import { lyrics, LYRIC_FONTS, LYRIC_SIZES } from "../../lib/lyrics.svelte.js";
  import { lineOnScreen } from "../../lib/lyricsFormat.js";

  const SUNG_CLASS = "sung";
  const VARIANT_STAGE = "stage";

  /** @type {{ variant?: "slot" | "stage" }} */
  let { variant = "slot" } = $props();

  let lineIndex = $state(-1);
  let boxEl = $state(null);
  let rowEl = $state(null);
  let fit = $state(1);

  let lines = $derived(lyrics.shown && lyrics.current ? lyrics.current.lines : null);
  let line = $derived(lines && lineIndex >= 0 ? lines[lineIndex] : null);
  let fontStack = $derived(LYRIC_FONTS.find((font) => font.id === lyrics.font).stack);
  let sizeScale = $derived(variant === VARIANT_STAGE ? LYRIC_SIZES.find((size) => size.id === lyrics.size).scale : 1);

  let sungCount = 0;

  $effect(() => {
    const current = lines;
    lineIndex = -1;
    sungCount = 0;
    if (!current) return;
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const now = songTime();
      const index = lineOnScreen(current, now);
      if (index !== lineIndex) {
        lineIndex = index;
        sungCount = 0;
        return;
      }
      if (index < 0 || !rowEl) return;
      const words = current[index].w;
      let sung = 0;
      while (sung < words.length && words[sung][0] <= now) sung++;
      if (sung === sungCount) return;
      // Only the words that changed are touched: a seek backwards hides them again
      const spans = rowEl.children;
      for (let i = Math.min(sung, sungCount); i < Math.max(sung, sungCount) && i < spans.length; i++) {
        spans[i].classList.toggle(SUNG_CLASS, i < sung);
      }
      sungCount = sung;
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  });

  // One row, always: a line wider than its place is scaled down to fit it.
  $effect(() => {
    line;
    fontStack;
    sizeScale;
    fit = 1;
    tick().then(() => {
      if (!rowEl || !boxEl || !rowEl.scrollWidth) return;
      fit = Math.min(1, boxEl.clientWidth / rowEl.scrollWidth);
    });
  });
</script>

<div
  class="lyric-line lyric-{variant} lyric-at-{lyrics.place}"
  bind:this={boxEl}
  style="--lyric-font: {fontStack}; --lyric-scale: {sizeScale}; --lyric-fit: {fit};"
  aria-hidden="true"
>
  {#if line}
    {#key lineIndex}
      <span class="lyric-row" bind:this={rowEl}>
        {#each line.w as word}<span class="lyric-word">{word[1]}</span>{/each}
      </span>
    {/key}
  {/if}
</div>

<style lang="scss">
  @use "../../styles/variables" as *;

  // Colours come from the player's palette (src/lib/musicPalettes.js), set on .mp-container.
  .lyric-line {
    overflow: hidden;
    white-space: nowrap;
    pointer-events: none;
    font-family: var(--lyric-font);
    user-select: none;
  }

  .lyric-row {
    display: inline-block;
    transform: scale(var(--lyric-fit));
  }

  .lyric-word {
    display: inline-block;
    margin-right: 0.3em;
    opacity: 0;
  }

  .lyric-word:global(.sung) {
    opacity: 1;
    animation: lyric-flash 0.32s ease-out;
  }

  // The small line in the player: under the controls, at the left, no frame, one row.
  // Plain text in the device's own font, whatever font the big line is set to.
  // Out of the flow: it keeps the height its place gives it (top is left alone) and
  // reaches from one side of the player column to the other, so nothing moves for it.
  .lyric-slot {
    position: absolute;
    left: var(--lyric-slot-inset, 1rem);
    right: var(--lyric-slot-inset, 1rem);
    height: 1.25rem;
    line-height: 1.25rem;
    text-align: left;
    font-family: $font-plain-text;
    font-size: 0.8125rem;
    font-weight: 400;
    color: $mp-lyric-slot-ink;

    .lyric-row {
      transform-origin: left center;
    }

    // Words arrive as if typed: no flash
    .lyric-word:global(.sung) {
      animation: lyric-type 0.14s ease-out;
    }
  }

  // The big line over the full-screen visualizer, sized and placed by the
  // frame it sits in (.stage-frame in MusicPanel). Browsers without container
  // units size it from the window instead.
  .lyric-stage {
    position: absolute;
    left: 4%;
    right: 4%;
    z-index: 15;
    text-align: center;
    font-size: calc(clamp(1rem, min(5.2vw, 12vh), 6rem) * var(--lyric-scale));
    font-size: calc(clamp(1rem, min(5.2cqw, 12cqh), 6rem) * var(--lyric-scale));
    line-height: 1.3;
    font-weight: 800;
    color: rgb(var(--mp-ink-rgb, 255, 255, 255));
    text-shadow:
      0 0 0.5em rgba(0, 0, 0, 0.85),
      0 0.06em 0.12em rgba(0, 0, 0, 0.9);

    .lyric-row {
      transform-origin: center center;
    }

    &.lyric-at-top {
      top: 9%;
    }

    &.lyric-at-middle {
      top: 50%;
      margin-top: -0.65em;
    }

    // Above the stage's controls (a transport row and a row of buttons), however short the screen
    &.lyric-at-bottom {
      bottom: 16%;
      bottom: max(16%, 118px);
    }

    // The corners: a small line tucked right into the corner, read from its own edge
    &.lyric-at-bottom-left,
    &.lyric-at-top-right {
      left: 1.25%;
      right: 1.25%;
      font-size: calc(clamp(0.8rem, min(2.2vw, 5vh), 2.6rem) * var(--lyric-scale));
      font-size: calc(clamp(0.8rem, min(2.2cqw, 5cqh), 2.6rem) * var(--lyric-scale));
      font-weight: 700;
    }

    &.lyric-at-bottom-left {
      bottom: 1.5%;
      text-align: left;

      .lyric-row {
        transform-origin: left center;
      }
    }

    &.lyric-at-top-right {
      top: 1.5%;
      text-align: right;

      .lyric-row {
        transform-origin: right center;
      }
    }
  }

  @keyframes lyric-flash {
    0% {
      opacity: 0;
      transform: translateY(0.18em) scale(1.18);
      filter: brightness(2.2);
    }
    45% {
      opacity: 1;
      filter: brightness(1.8);
    }
    100% {
      opacity: 1;
      transform: none;
      filter: none;
    }
  }

  @keyframes lyric-type {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  // Short screens: the player has no height to spare, so the small line is smaller.
  @media (max-height: 700px) {
    .lyric-slot {
      height: 0.875rem;
      line-height: 0.875rem;
      font-size: 0.75rem;
    }
  }

  // Phones on their side: the controls take more of the height, so the bottom line sits higher.
  @media (max-height: 500px) {
    .lyric-stage.lyric-at-bottom {
      bottom: 26%;
      bottom: max(26%, 118px);
    }
  }

  // Phones upright: the stage's controls stack in three rows
  @media (max-width: 639px) {
    .lyric-stage.lyric-at-bottom {
      bottom: 22%;
      bottom: max(22%, 168px);
    }
  }

  // TV and ultra-wide: the controls are taller
  @media (min-width: 1536px) {
    .lyric-stage.lyric-at-bottom {
      bottom: max(16%, 150px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .lyric-word:global(.sung) {
      animation: none;
    }
  }
</style>
