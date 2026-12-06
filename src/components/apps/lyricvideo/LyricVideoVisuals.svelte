<script>
  /**
   * The visualizer's presets for the video, and what moves it from one to the
   * next: the song's own sections (each can be given a preset of its own), a
   * clock, or nothing (one preset held for the whole video). Hearts, presets
   * turned down and "favourites only" are the music player's own lists: a
   * change here is a change there, and the other way round.
   *
   * The sections are the song's breakpoints, the same ones the Captions app
   * sets for the player's choreography: they arrive with a Captions file, and
   * can be cut and joined here.
   */
  import { ChevronLeft, ChevronRight, Shuffle, Heart, ThumbsDown, Scissors, Pin, Trash2 } from "lucide-svelte";
  import { session, AUTO_SECONDS } from "./lyricVideoSession.svelte.js";
  import { PRESETS_SONG, PRESETS_AUTO, PRESETS_ONE, BLENDS, OPENING_KEY, sectionAt } from "./lyricVideoShow.js";
  import { presetDeck } from "../../../lib/visualizer/presetDeck.svelte.js";
  import { clock } from "../captions/captionsEdit.js";

  const BUTTON = "lv-btn gap-2 px-3 py-2 text-sm 2xl:px-5 2xl:py-4 2xl:text-xl";
  const CHIP = "lv-chip px-3 py-1.5 text-xs md:text-sm 2xl:px-5 2xl:py-3 2xl:text-xl";
  const LABEL = "lv-heading text-xs 2xl:text-lg";
  const FIELD = "lv-input min-w-0 px-3 py-2 text-sm 2xl:px-5 2xl:py-4 2xl:text-xl";
  const ANY_PRESET = "Any preset";

  /** The section whose preset is being chosen. */
  let openKey = $state("");

  let liked = $derived(presetDeck.favorites.includes(session.presetOn));
  let disliked = $derived(presetDeck.disliked.includes(session.presetOn));
  let bySong = $derived(session.settings.presets === PRESETS_SONG);
  let byClock = $derived(session.showMode === PRESETS_AUTO);
  let playingKey = $derived(sectionAt(session.sections, session.media.time).key);
  let hearted = $derived(presetDeck.favorites.filter((name) => session.presetNames.includes(name)));

  /** A tap on a section: the song goes there, and its preset can be chosen. */
  function openSection(section) {
    openKey = openKey === section.key ? "" : section.key;
    if (!session.recording) session.media.seek(section.at);
  }

  function removeSection(section) {
    openKey = "";
    session.removeCut(section.at);
  }
</script>

<div class="flex flex-col gap-5 2xl:gap-10">
  <div class="flex flex-col gap-2 2xl:gap-4">
    <span class={LABEL}>On screen</span>
    <p class="truncate text-sm md:text-base 2xl:text-2xl" title={session.presetOn}>{session.presetOn || "Loading the visualizer…"}</p>
    <div class="flex flex-wrap gap-2 2xl:gap-4">
      <button type="button" class={BUTTON} aria-label="Previous preset" disabled={session.recording} onclick={() => session.stepPreset("previous")}><ChevronLeft size={18} /></button>
      <button type="button" class={BUTTON} aria-label="Random preset" disabled={session.recording} onclick={() => session.stepPreset("random")}><Shuffle size={18} /></button>
      <button type="button" class={BUTTON} aria-label="Next preset" disabled={session.recording} onclick={() => session.stepPreset("next")}><ChevronRight size={18} /></button>
      <button type="button" class={BUTTON} class:is-on={liked} aria-pressed={liked} title="Heart it: here and in the music player" onclick={() => session.likePreset()}><Heart size={18} /></button>
      <button type="button" class={BUTTON} class:is-on={disliked} aria-pressed={disliked} title="Turn it down: never shown again, here or in the player" disabled={session.recording} onclick={() => session.dislikePreset()}><ThumbsDown size={18} /></button>
    </div>
  </div>

  <div class="flex flex-col gap-2 2xl:gap-4">
    <span class={LABEL}>During the video</span>
    <div class="flex flex-wrap gap-2 2xl:gap-4">
      <button type="button" class={CHIP} class:is-on={bySong} disabled={session.recording} onclick={() => session.setSettings({ presets: PRESETS_SONG })}>Follow the song's sections</button>
      <button type="button" class={CHIP} class:is-on={session.settings.presets === PRESETS_AUTO} disabled={session.recording} onclick={() => session.setSettings({ presets: PRESETS_AUTO })}>Change by the clock</button>
      <button type="button" class={CHIP} class:is-on={session.settings.presets === PRESETS_ONE} disabled={session.recording} onclick={() => session.setSettings({ presets: PRESETS_ONE, preset: session.presetOn })}>Keep this one</button>
    </div>
  </div>

  {#if bySong}
    <div class="flex flex-col gap-2 2xl:gap-4">
      <div class="flex flex-wrap items-center justify-between gap-2 2xl:gap-4">
        <span class={LABEL}>Sections ({session.sections.length})</span>
        <button type="button" class={BUTTON} disabled={session.recording} title="A new section starts where the song is now" onclick={() => session.addCut()}>
          <Scissors size={18} /> Cut at {clock(session.media.time, false)}
        </button>
      </div>
      {#if !session.breaks.length}
        <p class="lv-muted text-xs 2xl:text-lg">
          This song has no sections yet, so it changes by the clock. Cut it here as it plays, or bring a Captions file whose breakpoints are set.
        </p>
      {/if}
      <ul class="lv-sections flex max-h-64 flex-col gap-1 overflow-y-auto sm:max-h-40 md:max-h-72 xl:max-h-80 2xl:max-h-[40vh] 2xl:gap-2">
        {#each session.sections as section (section.key)}
          <li class="flex flex-col gap-1 2xl:gap-2">
            <button
              type="button"
              class="lv-section flex items-center gap-2 px-3 py-2 text-left text-xs md:text-sm 2xl:gap-4 2xl:px-5 2xl:py-4 2xl:text-xl"
              class:is-on={openKey === section.key}
              class:is-playing={playingKey === section.key}
              aria-expanded={openKey === section.key}
              onclick={() => openSection(section)}
            >
              <span class="lv-clock shrink-0">{clock(section.at, false)}</span>
              <span class="min-w-0 flex-1 truncate" class:lv-muted={!section.preset}>{section.preset || ANY_PRESET}</span>
              {#if section.preset}<Pin size={14} class="shrink-0" aria-hidden="true" />{/if}
            </button>
            {#if openKey === section.key}
              <div class="flex flex-col gap-2 pb-2 pl-3 sm:flex-row sm:flex-wrap md:flex-col xl:flex-row xl:flex-wrap 2xl:gap-4 2xl:pl-5">
                <select class="{FIELD} w-full" aria-label="This section's preset" value={section.preset} disabled={session.recording} onchange={(event) => session.setCue(section.key, event.currentTarget.value)}>
                  <option value="">{ANY_PRESET}: whichever comes next</option>
                  {#if hearted.length}
                    <optgroup label="Hearted">
                      {#each hearted as name (name)}<option value={name}>{name}</option>{/each}
                    </optgroup>
                  {/if}
                  <optgroup label="All presets">
                    {#each session.presetNames as name (name)}<option value={name}>{name}</option>{/each}
                  </optgroup>
                </select>
                <button type="button" class={BUTTON} disabled={!session.presetOn || session.recording} title="This section shows the preset that is on screen now" onclick={() => session.setCue(section.key, session.presetOn)}>
                  <Pin size={18} /> Use the one on screen
                </button>
                {#if section.key !== OPENING_KEY}
                  <button type="button" class={BUTTON} disabled={session.recording} title="This section joins the one before it" onclick={() => removeSection(section)}>
                    <Trash2 size={18} /> Remove this cut
                  </button>
                {/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  {#if byClock}
    <div class="flex flex-col gap-2 2xl:gap-4">
      <span class={LABEL}>Every</span>
      <div class="flex flex-wrap gap-2 2xl:gap-4">
        {#each AUTO_SECONDS as seconds (seconds)}
          <button type="button" class={CHIP} class:is-on={session.settings.autoSeconds === seconds} disabled={session.recording} onclick={() => session.setSettings({ autoSeconds: seconds })}>{seconds} s</button>
        {/each}
      </div>
    </div>
  {/if}

  {#if session.showMode !== PRESETS_ONE}
    <div class="flex flex-col gap-2 2xl:gap-4">
      <span class={LABEL}>Each change comes in</span>
      <div class="flex flex-wrap gap-2 2xl:gap-4">
        {#each BLENDS as blend (blend.id)}
          <button type="button" class={CHIP} class:is-on={session.settings.blend === blend.id} disabled={session.recording} onclick={() => session.setSettings({ blend: blend.id })}>{blend.name}</button>
        {/each}
      </div>
      <button type="button" class="{CHIP} self-start" class:is-on={presetDeck.favoritesOnly} aria-pressed={presetDeck.favoritesOnly} disabled={!presetDeck.favorites.length || session.recording} title="Sections with no preset of their own pick from your hearts only" onclick={() => session.setFavoritesOnly(!presetDeck.favoritesOnly)}>
        Hearted only ({presetDeck.favorites.length})
      </button>
    </div>
  {/if}
  <p class="lv-muted text-xs 2xl:text-lg">Hearts and turned-down presets are shared with the music player.</p>
</div>
