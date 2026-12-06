<script>
  /**
   * Tailor tab: paste a job post, copy one message into any AI chat, paste the
   * reply back. The message carries the page's real character limits, so the
   * rewrite still fits one sheet. One step of undo covers a bad reply.
   */
  import { Copy, ClipboardPaste, Undo2 } from "lucide-svelte";
  import { BOXES, splitBoxes } from "./resumeFormat.js";
  import { buildTailorPrompt } from "./resumeTailor.js";
  import { copyText } from "../../../lib/clipboard.js";

  export let state;
  export let fit;
  /** @type {(message: string) => void} */
  export let onSay;

  const BOX_NAMES = { profile: "header", experience: "experience", sidebar: "skills" };

  let reply = "";
  let undo = null;
  let result = "";

  async function copyPrompt() {
    const ok = await copyText(buildTailorPrompt(state, state.jobPost, fit));
    onSay(ok ? "Copied. Paste it into Claude, ChatGPT or any chat." : "Couldn't reach the clipboard.");
  }

  function applyReply() {
    const found = splitBoxes(reply);
    const boxes = BOXES.filter((box) => found[box]);
    if (!boxes.length) {
      result = 'No "=== PROFILE ===", "=== EXPERIENCE ===" or "=== SIDEBAR ===" lines in that reply. Paste the whole code block.';
      return;
    }
    undo = {};
    BOXES.forEach((box) => (undo[box] = state[box]));
    boxes.forEach((box) => (state[box] = found[box]));
    state = state;
    reply = "";
    result = `Updated the ${boxes.map((box) => BOX_NAMES[box]).join(", ")}. Check the page, then Save PDF.`;
  }

  function undoReply() {
    if (!undo) return;
    BOXES.forEach((box) => (state[box] = undo[box]));
    state = state;
    undo = null;
    result = "Put the resume back the way it was.";
  }
</script>

<div class="flex flex-col gap-3 md:gap-4 2xl:gap-6">
  <ol class="rs-steps rs-muted flex flex-col gap-1">
    <li>1. Paste the job post.</li>
    <li>2. Copy the message and send it to an AI chat.</li>
    <li>3. Paste its reply below and apply it.</li>
  </ol>

  <label class="flex flex-col gap-1.5">
    <span class="rs-label">Job post</span>
    <textarea class="rs-box" rows="9" placeholder="Paste the job description, must-haves and nice-to-haves." bind:value={state.jobPost}></textarea>
  </label>

  <div class="flex flex-wrap gap-2">
    <button type="button" class="rs-btn rs-btn-primary" on:click={copyPrompt}><Copy size={16} aria-hidden="true" /> Copy message for AI</button>
  </div>
  {#if !fit.fits}
    <p class="rs-warn">The page is {fit.overLines} line(s) over right now; the message asks the AI to cut that much.</p>
  {/if}

  <label class="flex flex-col gap-1.5">
    <span class="rs-label">AI reply</span>
    <textarea class="rs-box" rows="9" placeholder="Paste the reply here: the code block with the === lines." bind:value={reply}></textarea>
  </label>

  <div class="flex flex-wrap gap-2">
    <button type="button" class="rs-btn rs-btn-primary" disabled={!reply.trim()} on:click={applyReply}><ClipboardPaste size={16} aria-hidden="true" /> Apply reply</button>
    {#if undo}
      <button type="button" class="rs-btn" on:click={undoReply}><Undo2 size={16} aria-hidden="true" /> Undo</button>
    {/if}
  </div>
  {#if result}<p class="rs-muted" role="status">{result}</p>{/if}
</div>
