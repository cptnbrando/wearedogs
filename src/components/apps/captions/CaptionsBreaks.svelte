<script>
  /**
   * Breakpoints: a song's choreography for the music player's visualizer.
   * Each breakpoint is a moment the visualizer moves on to its next preset,
   * for everyone who plays the song with the full-screen timer set to
   * "choreographed" (lib/visualizer/presetDeck.svelte.js).
   *
   * Play the song and tap the pad at every moment the picture should change,
   * or start from one at every verse or every line. Pick a breakpoint to hear
   * it, nudge it or take it out; on the waveform its diamond can be dragged.
   * They are kept with the lyrics: Files puts both in the player.
   *
   * The pad answers to pointerdown, not click, so nothing waits for the finger
   * to lift. B drops one from the keyboard (CaptionsApp.svelte).
   */
  import { tick } from "svelte";
  import { Clapperboard, Volume2, Crosshair, Trash2, Undo2, TextAlignJustify, Pilcrow, Eraser } from "lucide-svelte";
  import { clock, breaksAtLines } from "./captionsEdit.js";
  import { MAX_BREAKS } from "../../../lib/lyricsFormat.js";
  import "./captionsBreaks.scss";

  /** The nudge buttons, in seconds. */
  const NUDGES = [-0.05, -0.01, 0.01, 0.05];
  const FULL_NOTE = `A song can keep ${MAX_BREAKS} breakpoints, and this one has them all. Take one out to add another.`;
  const MS_PER_SECOND = 1000;
  const SCROLL_INTO = { block: "nearest", inline: "nearest" };
  const SMALL_BUTTON = "cap-btn min-h-11 px-2 py-2 text-xs md:text-sm 2xl:px-4 2xl:py-3 2xl:text-lg";

  /** @type {{ media: import("./captionsMedia.svelte.js").CaptionsMedia, project: import("./captionsProject.svelte.js").CaptionsProject }} */
  let { media, project } = $props();

  let listEl = $state(null);
  let note = $state("");

  let selected = $derived(project.breakSel === -1 ? null : project.breaks[project.breakSel]);
  /** How many breakpoints the song has played past: the one after them is next. */
  let passed = $derived(project.breaks.filter((time) => time <= media.time).length);
  let timedLines = $derived(project.counts.words > project.counts.untimed);

  const nudgeLabel = (delta) => `${delta > 0 ? "+" : "−"}${Math.round(Math.abs(delta) * MS_PER_SECOND)}`;

  function drop() {
    note = project.addBreak(media.now()) ? "" : FULL_NOTE;
  }

  /** @param {boolean} everyLine - a breakpoint on every line, not only where a verse starts */
  function fill(everyLine) {
    const breaks = breaksAtLines(project.lines, everyLine);
    project.setBreaks(breaks);
    note = `${breaks.length} breakpoints, one at every ${everyLine ? "line" : "verse"}. Undo brings back what was here.`;
  }

  function clear() {
    project.setBreaks([]);
    note = "Every breakpoint is gone. Undo brings them back.";
  }

  // The selected breakpoint stays in view, wherever it was picked (here, or on the waveform)
  $effect(() => {
    if (project.breakSel === -1 || !listEl) return;
    tick().then(() => {
      const chip = listEl.querySelector(".cap-break.is-sel");
      if (chip) chip.scrollIntoView(SCROLL_INTO);
    });
  });
</script>

<div class="cap-breaks flex h-full min-h-0 flex-col gap-2 md:gap-3 2xl:gap-5" class:has-sel={selected !== null}>
  <p class="cap-breaks-note cap-muted text-xs sm:text-[0.6875rem] md:text-sm 2xl:text-lg" role="status">
    {#if note}
      {note}
    {:else if project.breaks.length}
      {project.breaks.length} {project.breaks.length === 1 ? "breakpoint" : "breakpoints"}. The visualizer changes preset at each one.
    {:else}
      No breakpoints yet. Play the song and tap the pad wherever the visualizer should change preset.
    {/if}
  </p>

  <ol class="cap-break-list flex min-h-9 flex-1 flex-row flex-wrap content-start gap-1 overflow-y-auto md:gap-2 2xl:gap-3" bind:this={listEl} aria-label="Breakpoints">
    {#each project.breaks as time, i (time)}
      <li>
        <button
          type="button"
          class="cap-break cap-clock min-h-11 px-3 py-1 text-sm md:text-base 2xl:px-5 2xl:py-3 2xl:text-xl"
          class:is-sel={i === project.breakSel}
          class:is-past={i < passed}
          aria-pressed={i === project.breakSel}
          aria-label="Breakpoint at {clock(time)}"
          onclick={() => project.selectBreak(i === project.breakSel ? -1 : i)}
        >
          {clock(time)}
        </button>
      </li>
    {/each}
  </ol>

  {#if selected !== null}
    <div class="cap-break-bar grid grid-cols-7 gap-1 p-2 sm:grid-cols-7 md:gap-2 md:p-3 lg:grid-cols-7 xl:grid-cols-7 2xl:gap-3 2xl:p-4" role="group" aria-label="The selected breakpoint, at {clock(selected)}">
      {#each NUDGES as delta}
        <button type="button" class={SMALL_BUTTON} aria-label="Move it {nudgeLabel(delta)} milliseconds" onclick={() => project.nudgeBreak(delta)}>
          {nudgeLabel(delta)}
        </button>
      {/each}
      <button type="button" class={SMALL_BUTTON} aria-label="Move it to where the playhead is" title="Move it to where the playhead is (T)" onclick={() => project.setBreakTime(media.now())}>
        <Crosshair size={16} />
      </button>
      <button type="button" class={SMALL_BUTTON} aria-label="Hear from just before it" title="Hear from just before it (Enter)" onclick={() => media.playFrom(selected)}>
        <Volume2 size={16} />
      </button>
      <button type="button" class="{SMALL_BUTTON} cap-btn-danger" aria-label="Take this breakpoint out" title="Take this breakpoint out (Delete)" onclick={() => project.removeBreak()}>
        <Trash2 size={16} />
      </button>
    </div>
  {/if}

  <button
    type="button"
    class="cap-pad cap-pad-break flex min-h-20 shrink-0 flex-col items-center justify-center gap-1 px-3 py-3 text-center text-base sm:min-h-0 sm:py-2 sm:text-sm md:min-h-28 md:gap-2 md:text-xl 2xl:min-h-40 2xl:gap-3 2xl:text-3xl"
    onpointerdown={(event) => {
      event.preventDefault();
      drop();
    }}
    onkeydown={(event) => {
      if (event.key === "Enter") drop();
    }}
  >
    <Clapperboard class="cap-pad-icon h-6 w-6 2xl:h-10 2xl:w-10" aria-hidden="true" />
    Breakpoint here
    <span class="cap-pad-note cap-clock text-xs font-semibold md:text-sm 2xl:text-xl">{clock(media.time)}</span>
  </button>

  <div class="cap-breaks-acts grid grid-cols-4 gap-1 sm:grid-cols-4 md:gap-2 lg:grid-cols-2 xl:grid-cols-4 2xl:gap-3">
    <button type="button" class={SMALL_BUTTON} disabled={!project.canUndo} title="Undo (Ctrl+Z)" onclick={() => project.undo()}>
      <Undo2 size={14} /> Undo
    </button>
    <button type="button" class={SMALL_BUTTON} disabled={!timedLines} title="Start over with a breakpoint where every verse starts" onclick={() => fill(false)}>
      <Pilcrow size={14} /> <span>Verses</span>
    </button>
    <button type="button" class={SMALL_BUTTON} disabled={!timedLines} title="Start over with a breakpoint where every line starts" onclick={() => fill(true)}>
      <TextAlignJustify size={14} /> <span>Lines</span>
    </button>
    <button type="button" class={SMALL_BUTTON} disabled={!project.breaks.length} title="Take every breakpoint out" onclick={clear}>
      <Eraser size={14} /> Clear
    </button>
  </div>
</div>
