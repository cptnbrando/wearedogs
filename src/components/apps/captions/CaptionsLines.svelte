<script>
  /**
   * The lines: every line and every word with its time, and the bar that
   * edits the selected word (its text, its time, and the line around it).
   * Or, in Write, all of it as plain text (CaptionsWrite.svelte).
   *
   * On a phone the list has the panel to itself until a word is picked; then
   * the bar comes up under it, where the thumb is, in place of the row of
   * choices above the list. From tablets up the bar is always there, above the list.
   */
  import { tick } from "svelte";
  import { Undo2, Scissors, Merge, Plus, Delete, ListPlus, ListX, Volume2, Crosshair, LayoutGrid, PenLine, Clapperboard, X } from "lucide-svelte";
  import { clock, lineStart, lineIndexAtTime } from "./captionsEdit.js";
  import { KIND_TRACK } from "./captionsStore.js";
  import CaptionsWrite from "./CaptionsWrite.svelte";

  const MODE_WORDS = "words";
  const MODE_WRITE = "write";
  /** Which way the lines were last shown, kept on this device. */
  const MODE_KEY = "captions_lines_mode_v1";
  const MODES = [
    { id: MODE_WORDS, label: "Words", title: "Every word in its own box, with its time", icon: LayoutGrid },
    { id: MODE_WRITE, label: "Write", title: "The lines as text: a row per line, a blank row between verses", icon: PenLine },
  ];

  /** The nudge buttons, in seconds. */
  const NUDGES = [-0.05, -0.01, 0.01, 0.05];
  const MS_PER_SECOND = 1000;
  const SCROLL_INTO = { block: "nearest", inline: "nearest" };
  const OP_BREAK = "break";
  const BAR_BUTTON = "cap-btn min-h-11 px-2 py-2 text-xs md:text-sm 2xl:px-4 2xl:py-3 2xl:text-lg";
  /** A button that is an icon over its name on a phone, and beside it from tablets up. */
  const OP_BUTTON = `${BAR_BUTTON} flex-col gap-0.5 whitespace-nowrap text-[0.625rem] leading-tight sm:flex-row sm:gap-1 sm:text-xs md:gap-1.5`;

  /** @type {{ media: import("./captionsMedia.svelte.js").CaptionsMedia, project: import("./captionsProject.svelte.js").CaptionsProject }} */
  let { media, project } = $props();

  /** What can be done to the selected word and its line. */
  const OPS = [
    { id: "split", label: "Split", title: "This word starts a new line", icon: Scissors, ready: () => !!project.sel && project.sel.wi > 0, run: () => project.split() },
    { id: "join", label: "Join", title: "Join this line with the next one", icon: Merge, ready: () => !!project.sel && project.sel.li < project.lines.length - 1, run: () => project.join() },
    { id: "add-word", label: "+ Word", title: "Add a word after this one", icon: Plus, ready: () => !!project.sel, run: () => project.addWord() },
    { id: "delete-word", label: "− Word", title: "Delete this word", icon: Delete, ready: () => !!project.sel, run: () => project.removeWord() },
    { id: "delete-line", label: "− Line", title: "Delete this whole line", icon: ListX, ready: () => !!project.sel, run: () => project.removeLine() },
    { id: OP_BREAK, label: "Break", title: "The visualizer changes preset on this word. Tap again to take the breakpoint off.", icon: Clapperboard, ready: () => !!project.selected && project.selected.t !== null, run: () => project.toggleBreak(project.selected.t) },
  ];

  let listEl = $state(null);
  let mode = $state(readMode());

  function readMode() {
    try {
      return localStorage.getItem(MODE_KEY) === MODE_WRITE ? MODE_WRITE : MODE_WORDS;
    } catch (e) {
      return MODE_WORDS;
    }
  }

  function showMode(id) {
    mode = id;
    try {
      localStorage.setItem(MODE_KEY, id);
    } catch (e) {
      // Not kept: the panel opens on Words next time
    }
  }
  let activeLine = $derived(lineIndexAtTime(project.lines, media.time));
  /** Breakpoints belong to a song from the player: a file of your own has none. */
  let isSong = $derived(project.kind === KIND_TRACK);
  let ops = $derived(isSong ? OPS : OPS.filter((op) => op.id !== OP_BREAK));
  /** The moments that have a breakpoint, to mark the words they fall on. */
  let breakTimes = $derived(new Set(project.breaks));
  /** The lines a breakpoint falls in. */
  let breakLines = $derived(new Set(project.breaks.map((time) => lineIndexAtTime(project.lines, time))));

  const nudgeLabel = (delta) => `${delta > 0 ? "+" : "−"}${Math.round(Math.abs(delta) * MS_PER_SECOND)}`;

  /** Selects a word; outside tap along it is also played, from just before it. */
  function pick(li, wi) {
    project.select({ li, wi });
    if (project.tapping) return (project.cursor = project.sel);
    const word = project.selected;
    if (word && word.t !== null) media.playFrom(word.t);
  }

  function hearLine(li) {
    const start = lineStart(project.lines[li]);
    if (start !== null) media.playFrom(start);
  }

  // The line being said stays in view while it plays; so does the selected word
  $effect(() => {
    const li = activeLine;
    if (!media.playing || li < 0 || !listEl || project.tapping) return;
    const row = listEl.children[li];
    if (row) row.scrollIntoView(SCROLL_INTO);
  });

  $effect(() => {
    const sel = project.sel;
    if (!sel || !listEl) return;
    tick().then(() => {
      const chip = listEl.querySelector(".cap-word.is-sel");
      if (chip) chip.scrollIntoView(SCROLL_INTO);
    });
  });
</script>

<div class="cap-lines-panel flex h-full min-h-0 flex-col gap-2 md:gap-3 2xl:gap-4" class:is-writing={mode === MODE_WRITE} class:has-sel={!!project.selected}>
  <div class="cap-modes flex flex-row items-center gap-1 md:gap-2 2xl:gap-3">
    <span class="flex min-w-0 flex-1 flex-row gap-1 sm:flex-none md:gap-2 2xl:gap-3" role="group" aria-label="Show the lines as">
      {#each MODES as item (item.id)}
        {@const Icon = item.icon}
        <button type="button" class="{BAR_BUTTON} flex-1 sm:flex-none" class:is-on={mode === item.id} aria-pressed={mode === item.id} aria-label={item.label} title={item.title} onclick={() => showMode(item.id)}>
          <Icon size={14} /> <span class="cap-mode-label">{item.label}</span>
        </button>
      {/each}
    </span>
    <span class="cap-modes-acts flex flex-row gap-1 sm:ml-auto md:gap-2 2xl:gap-3">
      <button type="button" class="{BAR_BUTTON} min-w-11" disabled={!project.canUndo} title="Undo (Ctrl+Z)" aria-label="Undo" onclick={() => project.undo()}>
        <Undo2 size={16} /> <span class="hidden xl:inline">Undo</span>
      </button>
      {#if mode === MODE_WORDS}
        <button type="button" class="{BAR_BUTTON} min-w-11" title="Add a line at the playhead" aria-label="Add a line at the playhead" onclick={() => project.addLine(media.now())}>
          <ListPlus size={16} /> <span class="hidden xl:inline">Line</span>
        </button>
      {/if}
    </span>
  </div>

  {#if mode === MODE_WRITE}
    <CaptionsWrite {media} {project} />
  {:else}
  <ol class="cap-list min-h-0 flex-1 overflow-y-auto" bind:this={listEl}>
    {#each project.lines as line, li (line.id)}
      <li class="cap-line flex flex-row items-start gap-2 px-1 py-1 md:gap-3 md:py-2 2xl:gap-4 2xl:py-3" class:is-now={li === activeLine}>
        <button type="button" class="cap-line-time flex shrink-0 flex-col items-end gap-0.5 py-2 text-xs sm:py-1 md:text-sm 2xl:text-lg" title="Hear this line" aria-label="Hear this line, at {clock(lineStart(line), false)}" onclick={() => hearLine(li)}>
          {clock(lineStart(line), false)}
          {#if breakLines.has(li)}<Clapperboard class="cap-line-break h-3 w-3 2xl:h-5 2xl:w-5" aria-label="A breakpoint falls in this line" />{/if}
        </button>
        <span class="flex min-w-0 flex-1 flex-row flex-wrap gap-1 md:gap-2">
          {#each line.words as word, wi}
            <button
              type="button"
              class="cap-word flex min-h-11 flex-col items-start justify-center px-2 py-1 2xl:px-3 2xl:py-2"
              class:is-sel={project.sel !== null && project.sel.li === li && project.sel.wi === wi}
              class:is-untimed={word.t === null}
              class:is-break={word.t !== null && breakTimes.has(word.t)}
              class:is-cursor={project.tapping && project.cursor !== null && project.cursor.li === li && project.cursor.wi === wi}
              onclick={() => pick(li, wi)}
            >
              <span class="text-sm md:text-base 2xl:text-xl">{word.x || "·"}</span>
              <span class="cap-word-time text-[0.625rem] md:text-xs 2xl:text-sm">{clock(word.t)}</span>
            </button>
          {/each}
        </span>
      </li>
    {:else}
      <li class="cap-muted px-2 py-6 text-center text-sm md:text-base 2xl:text-xl">
        No words yet. Paste them in Tap along, let Transcribe hear them, bring a file in Files, or add a line here.
      </li>
    {/each}
  </ol>

  <div class="cap-wordbar flex flex-col gap-2 p-2 md:p-3 2xl:gap-3 2xl:p-4">
    {#if project.selected}
      <div class="flex flex-row items-center gap-2">
        <input
          class="cap-input min-h-11 min-w-0 flex-1 px-3 py-2 text-base 2xl:px-4 2xl:py-3 2xl:text-xl"
          type="text"
          aria-label="The selected word"
          autocapitalize="off"
          autocomplete="off"
          value={project.selected.x}
          oninput={(event) => project.setText(event.currentTarget.value)}
        />
        <span class="cap-clock text-sm md:text-base 2xl:text-xl">{clock(project.selected.t)}</span>
        <!-- On a phone held upright the bar takes the place of the row above the list, so Undo comes with it -->
        <button type="button" class="{BAR_BUTTON} cap-bar-undo min-w-11" disabled={!project.canUndo} aria-label="Undo" title="Undo (Ctrl+Z)" onclick={() => project.undo()}>
          <Undo2 size={16} />
        </button>
        <button type="button" class="{BAR_BUTTON} min-w-11" aria-label="Done with this word" title="Done with this word (Escape)" onclick={() => project.select(null)}>
          <X size={16} />
        </button>
      </div>
      <div class="cap-nudges grid grid-cols-6 gap-1 sm:grid-cols-3 md:grid-cols-6 md:gap-2 lg:grid-cols-6 2xl:gap-3" role="group" aria-label="Move the word's time, in milliseconds">
        {#each NUDGES as delta}
          <button type="button" class={BAR_BUTTON} disabled={project.selected.t === null} aria-label="{nudgeLabel(delta)} milliseconds" onclick={() => project.nudge(delta)}>
            {nudgeLabel(delta)}
          </button>
        {/each}
        <button type="button" class={BAR_BUTTON} title="Set this word to where the playhead is (T)" aria-label="Set this word to where the playhead is" onclick={() => project.setTime(media.now())}>
          <Crosshair size={16} />
        </button>
        <button type="button" class={BAR_BUTTON} title="Hear from just before this word (Enter)" aria-label="Hear from just before this word" disabled={project.selected.t === null} onclick={() => media.playFrom(project.selected.t)}>
          <Volume2 size={16} />
        </button>
      </div>
      <div class="cap-ops grid gap-1 sm:grid-cols-3 md:grid-cols-3 md:gap-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-3 2xl:gap-3 {isSong ? 'grid-cols-6' : 'grid-cols-5'}">
        {#each ops as op (op.id)}
          {@const Icon = op.icon}
          <button
            type="button"
            class={OP_BUTTON}
            class:is-break={op.id === OP_BREAK && breakTimes.has(project.selected.t)}
            disabled={!op.ready()}
            title={op.title}
            aria-label={op.title}
            onclick={op.run}
          >
            <Icon size={16} /> {op.label}
          </button>
        {/each}
      </div>
    {:else}
      <p class="cap-muted text-xs md:text-sm 2xl:text-lg">
        Pick a word to edit it and hear it.
        <span class="hidden lg:inline">Space plays. Arrows move between words. Comma and full stop nudge 10 ms; with Shift, 50 ms.{isSong ? " B drops a breakpoint at the playhead." : ""}</span>
      </p>
    {/if}
  </div>
  {/if}
</div>
