<script>
  /**
   * Look tab: which template draws the page, its colours, and the .txt backup
   * that moves a resume between devices.
   */
  import { Download, Upload, RotateCcw } from "lucide-svelte";
  import { TEMPLATES } from "./resumeTemplates.js";
  import { COLOR_FIELDS, COLOR_PRESETS } from "./resumeDefaults.js";
  import { BOXES, joinBoxes, splitBoxes, parseProfile } from "./resumeFormat.js";
  import { downloadBackup, readTextFile, freshState } from "./resumeStore.js";

  export let state;
  /** @type {(message: string) => void} */
  export let onSay;

  const ANSWERS_MARKER = "\n\n=== ANSWERS ===\n";
  const RESET_QUESTION = "Replace everything with the sample resume? Save a backup first if you want this one.";

  let fileInput;

  function usePreset(preset) {
    state.colors = { ...preset.colors };
  }

  function saveBackup() {
    downloadBackup(joinBoxes(state) + ANSWERS_MARKER + state.answers, parseProfile(state.profile).name);
  }

  async function loadBackup(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    const found = splitBoxes(await readTextFile(file));
    const boxes = BOXES.concat("answers").filter((box) => found[box]);
    if (!boxes.length) return onSay("That file has no resume sections in it.");
    boxes.forEach((box) => (state[box] = found[box]));
    state = state;
    onSay("Loaded the backup.");
  }

  function resetAll() {
    if (!window.confirm(RESET_QUESTION)) return;
    state = freshState();
    onSay("Started over from the sample.");
  }
</script>

<div class="flex flex-col gap-4 md:gap-5 2xl:gap-8">
  <fieldset class="flex flex-col gap-2">
    <legend class="rs-label mb-1.5">Template</legend>
    {#each TEMPLATES as item (item.id)}
      <label class="rs-choice flex items-start gap-2 p-3 2xl:p-4">
        <input type="radio" name="rs-template" value={item.id} bind:group={state.template} />
        <span><span class="block font-semibold">{item.label}</span><span class="rs-muted block text-xs 2xl:text-sm">{item.note}</span></span>
      </label>
    {/each}
    <p class="rs-muted text-xs 2xl:text-sm">More designs are coming, including ones other people share. Your text stays the same when you switch.</p>
  </fieldset>

  <fieldset class="flex flex-col gap-2">
    <legend class="rs-label mb-1.5">Colours</legend>
    <div class="flex flex-wrap gap-2">
      {#each COLOR_PRESETS as preset (preset.id)}
        <button type="button" class="rs-btn" on:click={() => usePreset(preset)}>
          <span class="rs-swatch" style:background={preset.colors.accent} aria-hidden="true"></span>{preset.label}
        </button>
      {/each}
    </div>
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-1 md:grid-cols-2 2xl:gap-4">
      {#each COLOR_FIELDS as field (field.id)}
        <label class="rs-choice flex items-center justify-between gap-2 px-3 py-2">
          <span>{field.label}</span>
          <input class="rs-color" type="color" bind:value={state.colors[field.id]} />
        </label>
      {/each}
    </div>
  </fieldset>

  <fieldset class="flex flex-col gap-2">
    <legend class="rs-label mb-1.5">Backup</legend>
    <p class="rs-muted text-xs 2xl:text-sm">Your resume lives in this browser only. Save it as a .txt to keep a copy or move it to another device.</p>
    <div class="flex flex-wrap gap-2">
      <button type="button" class="rs-btn" on:click={saveBackup}><Download size={16} aria-hidden="true" /> Save .txt</button>
      <button type="button" class="rs-btn" on:click={() => fileInput.click()}><Upload size={16} aria-hidden="true" /> Load .txt</button>
      <input class="hidden" type="file" accept=".txt,text/plain" bind:this={fileInput} on:change={loadBackup} />
      <button type="button" class="rs-btn rs-btn-danger" on:click={resetAll}><RotateCcw size={16} aria-hidden="true" /> Start over</button>
    </div>
  </fieldset>
</div>
