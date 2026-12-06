<script>
  /**
   * Text tab: the three boxes that hold the whole resume, what doesn't fit,
   * and one button to copy everything for an AI chat.
   */
  import { Copy, TriangleAlert, CircleCheck } from "lucide-svelte";
  import { joinBoxes } from "./resumeFormat.js";
  import { copyText } from "../../../lib/clipboard.js";

  export let state;
  export let fit;
  export let graphNote = "";
  /** @type {(message: string) => void} */
  export let onSay;

  const BOX_FIELDS = [
    {
      id: "profile",
      label: "Header and links",
      hint: "Name, Contact, Footer left, Footer right and GitHub lines. Leave GitHub empty to hide the graph.",
      rows: 8,
    },
    {
      id: "experience",
      label: "Experience",
      hint: "One job per block: \"Org | Place | Title | Dates\", then its paragraph. A blank line between jobs. \"# Heading\" starts a section.",
      rows: 18,
    },
    {
      id: "sidebar",
      label: "Skills and education",
      hint: "\"# Heading\" starts a section. \"Label: items\" lines are skill groups; \"School | Year\" lines are bold.",
      rows: 14,
    },
  ];

  async function copyAll() {
    const ok = await copyText(joinBoxes(state));
    onSay(ok ? "Copied the whole resume." : "Couldn't reach the clipboard. Select the text and copy it instead.");
  }
</script>

<div class="flex flex-col gap-3 md:gap-4 2xl:gap-6">
  <div class="rs-card flex flex-col gap-2 p-3 md:p-4 2xl:p-6" aria-live="polite">
    <div class="flex flex-wrap items-center justify-between gap-2">
      {#if fit.fits}
        <span class="rs-ok flex items-center gap-1.5 font-semibold"><CircleCheck size={18} aria-hidden="true" /> Fits on one page</span>
      {:else}
        <span class="rs-bad flex items-center gap-1.5 font-semibold"><TriangleAlert size={18} aria-hidden="true" /> {fit.overLines} line(s) over one page</span>
      {/if}
      <button type="button" class="rs-btn" on:click={copyAll}><Copy size={16} aria-hidden="true" /> Copy all</button>
    </div>
    {#if fit.warnings.length}
      <ul class="rs-warnings flex flex-col gap-1">
        {#each fit.warnings as warning, index (index)}
          <li class:rs-bad={warning.kind === "overflow"} class:rs-warn={warning.kind !== "overflow"}>{warning.message}</li>
        {/each}
      </ul>
    {/if}
    {#if graphNote}<p class="rs-muted">{graphNote}</p>{/if}
  </div>

  {#each BOX_FIELDS as box (box.id)}
    <label class="flex flex-col gap-1.5">
      <span class="rs-label">{box.label}</span>
      <span class="rs-muted text-xs md:text-xs 2xl:text-base">{box.hint}</span>
      <textarea class="rs-box" rows={box.rows} spellcheck="true" autocapitalize="sentences" bind:value={state[box.id]}></textarea>
    </label>
  {/each}
</div>
