<script>
  /**
   * The lyric line: the words of the song as they are sung, on one row. Never
   * a second row: a line too wide for its place is shrunk to fit.
   *
   * The small line is plain text in the listener's lyric font (the DOGS one
   * unless they chose another) and comes on a whole line at a time. `bar` is
   * that line in a pane's bottom bar, from its bottom left corner, on screens
   * wide and tall enough to be a desktop's (BAR_QUERY): every pane of the site
   * has one (the music player, BasePanel, StatsPanel, ToolboxPanel), so there
   * the words follow the listener round the site while a song plays. A bar
   * marked `phone` (every pane but the player, which has its slot) is in use on
   * smaller screens too: there it shows only while a song with words plays,
   * and says so through `singing`, so the pane can hand it its bottom left
   * corner and take the corner back when the music stops. A bar in
   * use keeps the lyrics store on the song that is on, since outside the
   * player nothing else does. `slot` is the row under the player's controls,
   * at the player column's left edge and its whole width (.lyric-slot-place in
   * styles/music-panel.scss): the line's place on every other screen, where
   * the other panes show none. `stage` is the big one over the full-screen visualizer, placed top,
   * middle, bottom or in a corner (bottom left, top left, top right), in the listener's font and size, each word
   * flashing in at its moment or the line whole (lib/lyrics.svelte.js keeps
   * the choices).
   *
   * The clock is the song's own (lib/songClock.js), read every frame, so a word
   * lands on the beat it was timed to rather than on the player's slower tick.
   */
  import { onMount, tick } from "svelte";
  import { songTime } from "../../lib/songClock.js";
  import { audioCore } from "../../lib/AudioCore.svelte.js";
  import { lyrics, LYRIC_FONTS, LYRIC_SIZES } from "../../lib/lyrics.svelte.js";
  import { lineOnScreen } from "../../lib/lyricsFormat.js";

  const SUNG_CLASS = "sung";
  const VARIANT_STAGE = "stage";
  const VARIANT_BAR = "bar";
  /** Where a pane's bottom bar holds the small line: desktop widths, and tall enough that the bar is there. */
  const BAR_QUERY = "(min-width: 1024px) and (min-height: 561px)";

  /**
   * @type {{ variant?: "slot" | "bar" | "stage", phone?: boolean, singing?: boolean }}
   * phone: a bar that is also used on screens smaller than a desktop's;
   * singing (bindable, out only): a phone-sized bar has the corner, a song with words playing
   */
  let { variant = "slot", phone = false, singing = $bindable(false) } = $props();

  let barFits = $state(false);
  // A bar on a screen smaller than a desktop's: there only while the music plays
  let phoneBar = $derived(variant === VARIANT_BAR && phone && !barFits);

  let lineIndex = $state(-1);
  let boxEl = $state(null);
  let rowEl = $state(null);
  let fit = $state(1);

  // Of the small line's two places, the one this screen uses
  let inUse = $derived(variant === VARIANT_STAGE || phoneBar || (variant === VARIANT_BAR) === barFits);
  let whole = $derived(variant !== VARIANT_STAGE || lyrics.whole);
  let lines = $derived(
    inUse && lyrics.shown && lyrics.current && (!phoneBar || audioCore.isPlaying) ? lyrics.current.lines : null,
  );
  let line = $derived(lines && lineIndex >= 0 ? lines[lineIndex] : null);
  let fontStack = $derived(LYRIC_FONTS.find((font) => font.id === lyrics.font).stack);
  let sizeScale = $derived(variant === VARIANT_STAGE ? LYRIC_SIZES.find((size) => size.id === lyrics.size).scale : 1);

  let sungCount = 0;

  onMount(() => {
    if (variant === VARIANT_STAGE || !window.matchMedia) return;
    const media = window.matchMedia(BAR_QUERY);
    const read = () => (barFits = media.matches);
    read();
    // Old browsers know only addListener
    if (!media.addEventListener) {
      media.addListener(read);
      return () => media.removeListener(read);
    }
    media.addEventListener("change", read);
    return () => media.removeEventListener("change", read);
  });

  // Outside the player nothing else tells the store which song is on: a bar in use does
  $effect(() => {
    if (variant !== VARIANT_BAR || !inUse) return;
    const track = audioCore.library[audioCore.currentTrackIndex];
    if (track && track.id !== lyrics.trackId) lyrics.load(track.id);
  });

  // A song started again tosses again for its lines with more than one reading
  $effect(() => {
    lyrics.follow(audioCore.currentTime);
  });

  // The pane gives a phone-sized bar its corner only while it has words to show
  $effect(() => {
    singing = phoneBar && !!lines;
  });

  $effect(() => {
    const current = lines;
    const wholeLine = whole;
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
      if (wholeLine || index < 0 || !rowEl) return;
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
  class:lyric-whole={whole}
  class:lyric-phone={phoneBar}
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

  // The corner places keep clear of what phone video apps lay over a clip (Reels, TikTok, a
  // post in a feed): a header and the poster's name over about the top tenth, the name and
  // caption over about the bottom quarter, and the picture's edges trimmed a little.
  //
  // Those apps show a clip 9:16. A phone's screen is taller, so they also trim the top and
  // bottom off a recording of it. The corners are therefore counted from the 9:16 middle of
  // the stage ($clip): on a screen that is no taller than that, it is the whole stage.
  $corner-from-top: 0.12;
  $corner-from-bottom: 0.26;
  $corner-from-side: 4%;
  // A 9:16 clip as wide as the stage, and what a taller stage has above (and below) it
  $clip: min(100cqh, 177.78cqw);
  $trimmed: max(0px, (100cqh - 177.78cqw) / 2);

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

  // A line shown whole: every word is there from the start, and the row comes in as one.
  // Only what the fit does not use is animated (the row's transform is its fit).
  .lyric-whole {
    .lyric-word {
      opacity: 1;
    }

    .lyric-row {
      animation: lyric-row-flash 0.32s ease-out;
    }
  }

  // The small line: no frame, one row, read from the left. The DOGS font (the site's
  // own, whatever the bar around it is set in) unless the listener chose another.
  .lyric-slot,
  .lyric-bar {
    height: 1.25rem;
    line-height: 1.25rem;
    text-align: left;
    font-family: var(--font-primary, #{$font-primary});
    font-size: 0.8125rem;
    font-weight: 500;
    letter-spacing: normal;
    text-transform: none;
    color: $mp-lyric-slot-ink;

    .lyric-row {
      font-family: var(--lyric-font);
      transform-origin: left center;
      // The line arrives as if typed: no flash
      animation: lyric-type 0.14s ease-out;
    }
  }

  // Under the controls. Out of the flow: it keeps the height its place gives it (top is
  // left alone) and reaches from one side of the player column to the other, so nothing
  // moves for it.
  .lyric-slot {
    position: absolute;
    left: var(--lyric-slot-inset, 1rem);
    right: var(--lyric-slot-inset, 1rem);
  }

  // In a pane's bottom bar, from its bottom left corner: it has all the room between
  // the bar's two ends, whether or not a line is on.
  .lyric-bar {
    flex: 1 1 0;
    min-width: 0;
    margin: 0 0.875rem;
  }

  // Smaller screens: the pane hides its own corner label while the line is on, so the
  // line starts in the corner itself
  .lyric-bar.lyric-phone {
    margin-left: 0;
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

    // Under the header those apps lay over a clip, like the top corners
    &.lyric-at-top {
      top: 9%;
      top: calc(#{$trimmed} + #{$corner-from-top} * #{$clip});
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

    // The corners: a small line towards the corner, read from its own edge
    &.lyric-at-bottom-left,
    &.lyric-at-top-left,
    &.lyric-at-top-right {
      left: $corner-from-side;
      right: $corner-from-side;
      font-size: calc(clamp(0.8rem, min(2.2vw, 5vh), 2.6rem) * var(--lyric-scale));
      font-size: calc(clamp(0.8rem, min(2.2cqw, 5cqh), 2.6rem) * var(--lyric-scale));
      font-weight: 700;
    }

    // Browsers without container units count from the whole stage
    &.lyric-at-bottom-left {
      bottom: $corner-from-bottom * 100%;
      bottom: calc(#{$trimmed} + #{$corner-from-bottom} * #{$clip});
    }

    &.lyric-at-top-left,
    &.lyric-at-top-right {
      top: $corner-from-top * 100%;
      top: calc(#{$trimmed} + #{$corner-from-top} * #{$clip});
    }

    &.lyric-at-bottom-left,
    &.lyric-at-top-left {
      text-align: left;

      .lyric-row {
        transform-origin: left center;
      }
    }

    &.lyric-at-top-right {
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

  @keyframes lyric-row-flash {
    0% {
      opacity: 0;
      filter: brightness(2.2);
    }
    45% {
      opacity: 1;
      filter: brightness(1.8);
    }
    100% {
      opacity: 1;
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
  // A pane's bar is as thin as the bar around it there.
  @media (max-height: 500px) {
    .lyric-bar.lyric-phone {
      height: 0.875rem;
      line-height: 0.875rem;
      font-size: 0.625rem;
    }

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
    .lyric-word:global(.sung),
    .lyric-line .lyric-row {
      animation: none;
    }
  }
</style>
