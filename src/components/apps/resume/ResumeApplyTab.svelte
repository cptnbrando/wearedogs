<script>
  /**
   * Apply tab: the answers application forms ask for every time (citizenship,
   * sponsorship, salary range, titles...), kept in one box and shown as rows
   * that copy their answer with one tap.
   */
  import { Copy, Check } from "lucide-svelte";
  import { parseAnswers } from "./resumeTailor.js";
  import { copyText } from "../../../lib/clipboard.js";

  export let state;
  /** @type {(message: string) => void} */
  export let onSay;

  const COPIED_MS = 1500;

  let copiedIndex = -1;
  let copiedTimer = null;

  $: answers = parseAnswers(state.answers);

  async function copyAnswer(row, index) {
    if (!row.answer) return onSay(`No answer for "${row.question}" yet.`);
    const ok = await copyText(row.answer);
    if (!ok) return onSay("Couldn't reach the clipboard.");
    copiedIndex = index;
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => (copiedIndex = -1), COPIED_MS);
  }
</script>

<div class="grid gap-3 md:gap-4 xl:grid-cols-2 2xl:gap-6">
  <label class="flex flex-col gap-1.5">
    <span class="rs-label">Your answers</span>
    <span class="rs-muted text-xs md:text-xs 2xl:text-base">"Question: answer", one per line. Add any question a form asks. Saved on this device only.</span>
    <textarea class="rs-box" rows="20" bind:value={state.answers}></textarea>
  </label>

  <div class="flex flex-col gap-1.5">
    <span class="rs-label">Tap to copy</span>
    <ul class="rs-answers flex flex-col">
      {#each answers as row, index (index)}
        <li>
          <button type="button" class="rs-answer flex w-full items-center justify-between gap-3 px-3 py-2 text-left 2xl:py-3" disabled={!row.answer} on:click={() => copyAnswer(row, index)}>
            <span class="min-w-0">
              <span class="rs-muted block text-xs 2xl:text-sm">{row.question}</span>
              <span class="block break-words">{row.answer || "—"}</span>
            </span>
            {#if copiedIndex === index}<Check size={16} aria-label="Copied" />{:else}<Copy size={16} aria-hidden="true" />{/if}
          </button>
        </li>
      {/each}
    </ul>
  </div>
</div>
