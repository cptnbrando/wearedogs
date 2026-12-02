<script>
  /**
   * The transport: the waveform to scrub, play / pause, playback speed and zoom.
   *
   * Two waveforms: the overview is the whole file; the strip is a few seconds
   * around the playhead with a marker on every word and every breakpoint.
   * Dragging the selected word's marker moves its time; with the Breakpoints
   * panel open, any breakpoint's diamond can be dragged; dragging anywhere
   * else scrubs.
   *
   * On a phone speed and zoom are one button each that steps round its
   * choices; from tablets up every choice has its own button.
   */
  import { Play, Pause, Rewind, ZoomIn, ZoomOut, Search } from "lucide-svelte";
  import { SPEEDS } from "./captionsMedia.svelte.js";
  import { clock, roundTime, breakNear } from "./captionsEdit.js";
  import { drawStrip, drawOverview, stripStart, marksBetween, breaksBetween } from "./captionsWave.js";

  /** Seconds the strip can show; the middle one to start with. */
  const SPANS = [3, 6, 12, 24];
  const DEFAULT_SPAN_INDEX = 1;
  const BACK_S = 2;
  /** A press this close to a marker grabs it: a finger is wider than a pointer. */
  const GRAB_PX = 18;
  const GRAB_WORD = "word";
  const GRAB_BREAK = "break";
  const CSS_WAVE = "--cap-wave";
  const CSS_PLAYED = "--cap-played";
  const CSS_MARK = "--cap-mark";
  const CSS_ACCENT = "--cap-accent";
  const CSS_TEXT = "--cap-ink";
  const CSS_BREAK = "--cap-break";
  const ICON_BUTTON = "cap-btn h-11 w-11 shrink-0 2xl:h-14 2xl:w-14";
  const CHOICE_BUTTON = "cap-btn px-2 py-1 text-xs md:text-sm 2xl:px-3 2xl:py-2 2xl:text-base";
  const STEP_BUTTON = "cap-btn h-11 min-w-11 shrink-0 gap-1 px-2 text-xs";

  /**
   * @type {{ media: import("./captionsMedia.svelte.js").CaptionsMedia,
   *   project: import("./captionsProject.svelte.js").CaptionsProject, breakMode?: boolean }}
   *   breakMode: the Breakpoints panel is open, so the strip's breakpoints can be picked up and dragged
   */
  let { media, project, breakMode = false } = $props();

  let spanIndex = $state(DEFAULT_SPAN_INDEX);
  let stripEl = $state(null);
  let overviewEl = $state(null);
  /** While a pointer is down on the strip, the strip stops following the playhead. */
  let held = null;

  /** Sizes a canvas for the screen's pixel density and returns its drawing context, scaled to CSS pixels. */
  function fitCanvas(canvas) {
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return { ctx, width, height };
  }

  function colorsOf(canvas) {
    const style = getComputedStyle(canvas);
    const read = (name) => style.getPropertyValue(name).trim();
    return {
      wave: read(CSS_WAVE), played: read(CSS_PLAYED), mark: read(CSS_MARK), accent: read(CSS_ACCENT),
      text: read(CSS_TEXT), cut: read(CSS_BREAK), font: style.fontFamily,
    };
  }

  const viewStart = (now) => (held ? held.start : stripStart(now, SPANS[spanIndex], media.duration));

  // Redrawn every frame only when something moved: the playhead, the words, the breakpoints, the size
  $effect(() => {
    if (!stripEl || !overviewEl) return;
    let frame = 0;
    let drawn = "";
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const now = media.now();
      const span = SPANS[spanIndex];
      const start = viewStart(now);
      const sel = project.sel;
      const key = [now, span, start, project.rev, sel ? sel.li : -1, sel ? sel.wi : -1, project.breakSel, stripEl.clientWidth, stripEl.clientHeight, media.peaks ? 1 : 0, media.duration].join("|");
      if (key === drawn) return;
      drawn = key;
      const colors = colorsOf(stripEl);
      const strip = fitCanvas(stripEl);
      drawStrip(strip.ctx, strip.width, strip.height, {
        peaks: media.peaks, start, span, now, colors,
        marks: marksBetween(project.lines, sel, start, start + span),
        breaks: breaksBetween(project.breaks, project.breakSel, start, start + span),
      });
      const overview = fitCanvas(overviewEl);
      drawOverview(overview.ctx, overview.width, overview.height, {
        peaks: media.peaks, duration: media.duration, now, start, span, breaks: project.breaks, colors,
      });
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  });

  const timeAt = (event, start, span) => {
    const box = event.currentTarget.getBoundingClientRect();
    return start + ((event.clientX - box.left) / box.width) * span;
  };

  /**
   * What a press on the strip picks up: a breakpoint (while their panel is
   * open), the selected word's marker, or nothing, which scrubs.
   * @returns {string} GRAB_BREAK, GRAB_WORD or ""
   */
  function grabAt(seconds, secondsPerPixel) {
    const reach = GRAB_PX * secondsPerPixel;
    const cut = breakMode ? breakNear(project.breaks, seconds, reach) : -1;
    if (cut !== -1) {
      project.selectBreak(cut);
      return GRAB_BREAK;
    }
    const word = project.selected;
    return word && word.t !== null && Math.abs(word.t - seconds) <= reach ? GRAB_WORD : "";
  }

  function stripDown(event) {
    const span = SPANS[spanIndex];
    const start = viewStart(media.now());
    const seconds = timeAt(event, start, span);
    const grabbed = grabAt(seconds, span / event.currentTarget.getBoundingClientRect().width);
    held = { start, span, grabbed, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    if (!grabbed) media.seek(seconds);
  }

  function stripMove(event) {
    if (!held) return;
    const seconds = timeAt(event, held.start, held.span);
    if (!held.grabbed) return media.seek(seconds);
    // A drag's first real move is the one Undo takes back: a refused one (onto another breakpoint) does not count
    if (held.grabbed === GRAB_BREAK) held.moved = project.setBreakTime(seconds, held.moved) || held.moved;
    else {
      project.setTime(roundTime(seconds), held.moved);
      held.moved = true;
    }
  }

  function stripUp() {
    held = null;
  }

  function overviewSeek(event) {
    if (event.type === "pointerdown") event.currentTarget.setPointerCapture(event.pointerId);
    else if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    media.seek(timeAt(event, 0, media.duration));
  }
</script>

<div class="cap-transport flex min-h-0 flex-col gap-2 md:gap-3 2xl:gap-4">
  <canvas
    class="cap-overview"
    bind:this={overviewEl}
    onpointerdown={overviewSeek}
    onpointermove={overviewSeek}
    aria-label="The whole file. Drag to move through it."
  ></canvas>
  <canvas
    class="cap-strip"
    bind:this={stripEl}
    onpointerdown={stripDown}
    onpointermove={stripMove}
    onpointerup={stripUp}
    onpointercancel={stripUp}
    aria-label="The sound around the playhead, with a marker on every word and every breakpoint. Drag to scrub, or drag the selected marker to move it."
  ></canvas>

  <div class="flex flex-row flex-wrap items-center gap-2 md:gap-3 2xl:gap-3">
    <button type="button" class="{ICON_BUTTON} cap-btn-main" aria-label={media.playing ? "Pause" : "Play"} onclick={() => media.toggle()}>
      {#if media.playing}<Pause size={20} />{:else}<Play size={20} />{/if}
    </button>
    <button type="button" class={ICON_BUTTON} aria-label="Back two seconds" title="Back two seconds" onclick={() => media.seek(media.now() - BACK_S)}>
      <Rewind size={18} />
    </button>
    <span class="cap-clock text-xs md:text-sm xl:text-base 2xl:text-lg">{clock(media.time)} / {clock(media.duration, false)}</span>

    <!-- Phones: one button for speed and one for zoom, each stepping round its choices -->
    <span class="ml-auto flex flex-row items-center gap-2 md:hidden">
      <button
        type="button"
        class={STEP_BUTTON}
        class:is-on={media.rate !== 1}
        aria-label="Playback speed: {media.rate}x. Tap to change it."
        title="Playback speed. Slower makes fast words easier to catch."
        onclick={() => media.setRate(SPEEDS[(SPEEDS.indexOf(media.rate) + 1) % SPEEDS.length])}
      >
        {media.rate}x
      </button>
      <button
        type="button"
        class={STEP_BUTTON}
        aria-label="The waveform shows {SPANS[spanIndex]} seconds. Tap to change it."
        title="How many seconds the waveform shows"
        onclick={() => (spanIndex = (spanIndex + 1) % SPANS.length)}
      >
        <Search size={14} /> {SPANS[spanIndex]}s
      </button>
    </span>

    <span class="ml-auto hidden flex-row items-center gap-1 md:flex 2xl:gap-2" role="group" aria-label="Playback speed">
      {#each SPEEDS as speed}
        <button type="button" class={CHOICE_BUTTON} class:is-on={media.rate === speed} aria-pressed={media.rate === speed} onclick={() => media.setRate(speed)}>
          {speed}x
        </button>
      {/each}
    </span>
    <span class="hidden flex-row items-center gap-1 md:flex 2xl:gap-2" role="group" aria-label="Zoom">
      <button type="button" class="cap-btn p-1 md:p-2 2xl:p-2" aria-label="Zoom in" disabled={spanIndex === 0} onclick={() => spanIndex--}>
        <ZoomIn size={16} />
      </button>
      <button type="button" class="cap-btn p-1 md:p-2 2xl:p-2" aria-label="Zoom out" disabled={spanIndex === SPANS.length - 1} onclick={() => spanIndex++}>
        <ZoomOut size={16} />
      </button>
    </span>
  </div>
</div>
