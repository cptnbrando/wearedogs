<script>
  /**
   * The Admin app's Music tab: the songs on the site, run from the site.
   * A new song goes up with its cover and is in everyone's player; a song
   * that is already there opens to swap its files for a new take, change its
   * details, or leave. Nothing here needs the Cloudflare dashboard.
   * What each button does to the bucket and the catalog: adminMusic.js.
   */
  import { untrack } from "svelte";
  import { Upload, RefreshCw, Search, ChevronDown, Plus, Trash2, Undo2, Music, Image as CoverIcon, X, Save, CloudDownload } from "lucide-svelte";
  import { admin } from "../../../lib/admin.svelte.js";
  import { musicCatalog } from "../../../lib/musicCatalog.svelte.js";
  import { songRows, idFrom, keyOf, ID_PATTERN, FILE_FIELDS, loadCatalog, addSong, changeSong, refetchSong, unlistSong } from "./adminMusic.js";

  /** The add form's place in `notes` and `busyId`: no song has this id (ids are lower case). */
  const NEW = "NEW";
  const GENRE_LIST_ID = "adm-genres";
  const SONG_ACCEPT = ".mp3,audio/mpeg";
  const DATE_FORMAT = { day: "numeric", month: "short", year: "numeric" };
  const HTTPS = "https://";
  const BUTTON = "adm-btn px-3 py-2 text-xs md:text-sm 2xl:px-5 2xl:py-3 2xl:text-lg";
  const INPUT = "adm-input w-full min-w-0 px-3 py-2 text-sm 2xl:px-5 2xl:py-3 2xl:text-xl";
  const FIELD_LABEL = "adm-muted flex min-w-0 flex-col gap-1 text-xs md:text-sm 2xl:text-lg";
  const FIELD_GRID = "grid grid-cols-1 gap-2 sm:grid-cols-3 md:grid-cols-3 md:gap-3 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-3 2xl:gap-4";
  const NOTE = "text-xs md:text-sm 2xl:text-lg";
  const DETAIL_FIELDS = [
    { key: "title", label: "Title", type: "text" },
    { key: "artist", label: "Artist", type: "text" },
    { key: "album", label: "Album", type: "text" },
    { key: "genre", label: "Genre", type: "text", list: GENRE_LIST_ID },
    { key: "year", label: "Year it came out", type: "number" },
    { key: "attrib", label: "Artist's own site", type: "url", placeholder: HTTPS },
  ];
  const FILE_PICKS = [
    { key: "song", label: "Song (.mp3)", accept: SONG_ACCEPT, icon: Music },
    { key: "instrumental", label: "Instrumental (.mp3)", accept: SONG_ACCEPT, icon: Music },
    { key: "cover", label: "Cover image", accept: "image/*", icon: CoverIcon },
  ];
  const LIVE_SOON = "Live: it is in everyone's player within a minute.";

  let query = $state("");
  let openId = $state("");
  let loading = $state(false);
  /** The song an upload or a save is running for, NEW for the add form, "" for none. One at a time. */
  let busyId = $state("");
  /** What the running job is doing, and how much of an upload has gone (-1 when it is not an upload). */
  let progress = $state({ text: "", sent: -1 });
  /** Song id (or NEW) → { text, failed }: what came of the last action there. */
  let notes = $state({});
  let adding = $state(false);
  let draftId = $state("");
  let draft = $state(blankDetails());
  /** The files picked in the add form. */
  let picked = $state({});
  /** The open song's details as typed, and the files picked to swap in. */
  let edit = $state(blankDetails());
  let swaps = $state({});
  let alsoDelete = $state(false);

  let rows = $derived(songRows(musicCatalog.tracks));
  let words = $derived(query.trim().toLowerCase().split(/\s+/).filter(Boolean));
  let shown = $derived(
    words.length
      ? rows.filter((row) => words.every((word) => `${row.track.title} ${row.track.artist} ${row.id}`.toLowerCase().includes(word)))
      : rows,
  );
  let listedCount = $derived(rows.filter((row) => row.listed).length);
  let genres = $derived(rows.map((row) => row.track.genre).filter((genre, at, all) => genre && all.indexOf(genre) === at).sort());

  function blankDetails() {
    return { title: "", artist: "", album: "", genre: "", year: new Date().getFullYear(), attrib: "", public: true };
  }

  async function refresh() {
    loading = true;
    const answer = await loadCatalog(admin.token);
    if (!answer.ok) say(NEW, answer.error, true);
    loading = false;
  }

  // Reads the saved catalog once the owner is signed in (and again if they sign in later)
  $effect(() => {
    if (admin.unlocked) untrack(refresh);
  });

  /** @param {string} id @param {string} text @param {boolean} [failed] */
  function say(id, text, failed = false) {
    notes = { ...notes, [id]: { text, failed } };
  }

  /** @type {import("./adminMusic.js").Progress} */
  function hear(text, sent = -1) {
    progress = { text, sent };
  }

  /** Runs one job for a song with the progress line up, and says what came of it. */
  async function work(id, job, doneText) {
    busyId = id;
    hear("Starting");
    const done = await job();
    busyId = "";
    say(id, done.ok ? doneText : done.error, !done.ok);
    return done.ok;
  }

  /** @param {object} files - `picked` or `swaps` @param {string} key @param {Event} event */
  function pick(files, key, event) {
    const input = event.currentTarget;
    const file = input.files[0];
    // Emptied, so picking the same file again after a change still counts
    input.value = "";
    if (!file) return;
    files[key] = file;
    if (files !== picked || key === "cover") return;
    // A new song's address and title start from its file's name
    if (!draftId) draftId = idFrom(file.name);
    if (!draft.title) draft.title = file.name.replace(/\.[a-z0-9]{2,5}$/i, "");
  }

  /** @returns {string} why the add form cannot be sent, or "" when it can */
  function draftProblem(id) {
    if (!picked.song && !picked.instrumental) return "Pick the song's .mp3 first.";
    if (!ID_PATTERN.test(id)) return "The address can only be small letters, numbers and dashes.";
    const taken = rows.find((row) => row.id === id);
    if (taken) return `That address is "${taken.track.title}" already. Open that song to swap its files.`;
    return detailsProblem(draft);
  }

  /** @returns {string} what is wrong with a song's details, or "" */
  function detailsProblem(details) {
    if (!details.title.trim() || !details.artist.trim()) return "A song needs a title and an artist.";
    if (details.attrib && details.attrib.indexOf(HTTPS) !== 0) return `The artist's site has to start with ${HTTPS}`;
    return "";
  }

  async function publish() {
    const id = draftId.trim();
    const problem = draftProblem(id);
    if (problem) return say(NEW, problem, true);
    const added = await work(NEW, () => addSong(id, draft, picked, admin.token, hear), `"${draft.title}" is up. ${LIVE_SOON}`);
    if (!added) return;
    draftId = "";
    draft = blankDetails();
    picked = {};
    adding = false;
  }

  function toggle(row) {
    if (busyId) return;
    const opening = openId !== row.id;
    openId = opening ? row.id : "";
    if (!opening) return;
    const track = row.track;
    edit = { title: track.title || "", artist: track.artist || "", album: track.album || "", genre: track.genre || "", year: track.year || "", attrib: track.attrib || "", public: track.public !== false };
    swaps = {};
    alsoDelete = false;
  }

  async function save(row) {
    const problem = detailsProblem(edit);
    if (problem) return say(row.id, problem, true);
    const swapped = FILE_PICKS.some((one) => swaps[one.key]);
    const saved = await work(row.id, () => changeSong(row, edit, swaps, admin.token, hear), swapped ? `New files are up. ${LIVE_SOON}` : `Saved. ${LIVE_SOON}`);
    if (saved) swaps = {};
  }

  function refetch(row) {
    return work(row.id, () => refetchSong(row, admin.token), "Done: everyone's player fetches this song's files again.");
  }

  async function remove(row) {
    const ask = row.builtIn
      ? `Put "${row.track.title}" back to its built-in files and details? What was changed here is dropped.`
      : `Take "${row.track.title}" off the site?${alsoDelete ? " Its files are deleted from the bucket too." : ""}`;
    if (!window.confirm(ask)) return;
    const removed = await work(row.id, () => unlistSong(row, alsoDelete && !row.builtIn, admin.token), "Back to the built-in version.");
    if (!removed || row.builtIn) return;
    // The song's row is gone, so what happened shows at the top
    openId = "";
    say(NEW, `"${row.track.title}" is off the site.`);
  }

  /** @returns {{ name: string, file: string, since: string }[]} a song's files as the console names them */
  function filesOf(track) {
    return FILE_FIELDS.filter((one) => track[one.field]).map((one) => {
      const address = track[one.field];
      const version = Number((/[?&]v=(\d{10,16})/.exec(address) || [])[1]);
      return {
        name: one.name,
        file: (keyOf(address) || address).split("/").pop(),
        since: version ? new Date(version).toLocaleDateString([], DATE_FORMAT) : "",
      };
    });
  }
</script>

{#snippet details(target, disabled)}
  <div class={FIELD_GRID}>
    {#each DETAIL_FIELDS as field (field.key)}
      <label class={FIELD_LABEL}>
        {field.label}
        <input
          class={INPUT}
          type={field.type}
          list={field.list}
          placeholder={field.placeholder}
          autocomplete="off"
          {disabled}
          value={target[field.key]}
          oninput={(event) => (target[field.key] = event.currentTarget.value)}
        />
      </label>
    {/each}
  </div>
{/snippet}

{#snippet filePicks(files, labels, disabled)}
  <div class="grid grid-cols-1 gap-2 sm:grid-cols-3 md:grid-cols-3 md:gap-3 lg:grid-cols-3 xl:grid-cols-3 2xl:gap-4">
    {#each FILE_PICKS as one (one.key)}
      <label class="{BUTTON} adm-pick min-w-0" class:is-picked={!!files[one.key]} class:is-off={disabled}>
        <one.icon size={16} aria-hidden="true" />
        <span class="min-w-0 truncate">{files[one.key] ? files[one.key].name : labels[one.key]}</span>
        <input type="file" class="sr-only" accept={one.accept} {disabled} onchange={(event) => pick(files, one.key, event)} />
      </label>
    {/each}
  </div>
{/snippet}

{#snippet status(id)}
  {#if busyId === id}
    <div class="flex flex-col gap-1" role="status">
      <p class="adm-muted {NOTE}">{progress.text}{progress.sent >= 0 ? ` · ${Math.round(progress.sent * 100)}%` : "…"}</p>
      <div class="adm-bar h-1 w-full overflow-hidden 2xl:h-2"><div class="adm-bar-fill h-full" style:width="{Math.max(0, progress.sent) * 100}%"></div></div>
    </div>
  {:else if notes[id]}
    <p class={NOTE} class:adm-error={notes[id].failed} class:adm-ok={!notes[id].failed} role="status">{notes[id].text}</p>
  {/if}
{/snippet}

<header class="flex flex-col gap-2 sm:gap-2 md:gap-3 lg:flex-row lg:items-center lg:gap-4 xl:gap-4 2xl:gap-6 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:items-center">
  <div class="min-w-0 flex-1">
    <h2 class="adm-title text-base font-black uppercase tracking-wide md:text-lg xl:text-xl 2xl:text-3xl">Music on the site</h2>
    <p class="adm-muted text-xs md:text-sm 2xl:text-lg [@media(max-height:500px)]:hidden">{rows.length} songs, {listedCount} run from here. A change reaches every player within a minute.</p>
  </div>
  <div class="flex flex-row items-center gap-2 md:gap-3 2xl:gap-4">
    <label class="adm-search flex min-w-0 flex-1 flex-row items-center gap-2 px-3 py-2 sm:px-3 md:px-3 lg:w-72 lg:flex-none xl:w-72 2xl:w-72 2xl:px-5 2xl:py-3">
      <Search size={14} class="shrink-0" aria-hidden="true" />
      <input bind:value={query} type="search" placeholder="Find a song" aria-label="Find a song" autocomplete="off" class="min-w-0 flex-1 bg-transparent text-sm outline-none 2xl:text-xl" />
    </label>
    <button type="button" class="{BUTTON} adm-btn-main shrink-0" aria-expanded={adding} disabled={busyId === NEW} onclick={() => (adding = !adding)}>
      {#if adding}<X size={14} />{:else}<Plus size={14} />{/if} {adding ? "Close" : "Add a song"}
    </button>
    <button type="button" class="{BUTTON} shrink-0" disabled={loading} aria-label="Refresh" title="Read the saved catalog again" onclick={refresh}>
      <RefreshCw size={14} class={loading ? "adm-spin" : ""} /> <span class="hidden md:inline">Refresh</span>
    </button>
  </div>
</header>

<datalist id={GENRE_LIST_ID}>
  {#each genres as genre (genre)}<option value={genre}></option>{/each}
</datalist>

<ul class="grid min-h-0 flex-1 grid-flow-row-dense grid-cols-1 content-start gap-2 overflow-y-auto sm:grid-cols-2 md:grid-cols-2 md:gap-3 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-2 2xl:gap-4">
  {#if adding}
    <li class="adm-song is-open col-span-full flex flex-col gap-2 p-3 md:gap-3 2xl:gap-4 2xl:p-5">
      <h3 class="text-sm font-bold md:text-base 2xl:text-xl">A new song</h3>
      {@render filePicks(picked, { song: "Song (.mp3)", instrumental: "Instrumental (.mp3), if any", cover: "Cover image" }, busyId === NEW)}
      {@render details(draft, busyId === NEW)}
      <div class="grid grid-cols-1 items-end gap-2 sm:grid-cols-3 md:grid-cols-3 md:gap-3 lg:grid-cols-3 xl:grid-cols-3 2xl:gap-4">
        <label class={FIELD_LABEL}>
          Address: dogs.red/music/…
          <input class={INPUT} type="text" autocomplete="off" autocapitalize="none" spellcheck="false" disabled={busyId === NEW} bind:value={draftId} />
        </label>
        <label class="adm-muted flex flex-row items-center gap-2 py-2 text-xs md:text-sm 2xl:text-lg">
          <input type="checkbox" class="adm-check h-4 w-4 shrink-0 2xl:h-6 2xl:w-6" disabled={busyId === NEW} bind:checked={draft.public} />
          {draft.public ? "Everyone can play it" : "Lockup only, behind the passcode"}
        </label>
        <button type="button" class="{BUTTON} adm-btn-main" disabled={!!busyId} onclick={publish}>
          <Upload size={16} /> Upload and go live
        </button>
      </div>
      {@render status(NEW)}
    </li>
  {:else if notes[NEW]}
    <li class="col-span-full px-1">{@render status(NEW)}</li>
  {/if}

  {#each shown as row (row.id)}
    {@const isOpen = openId === row.id}
    {@const track = row.track}
    <li class="adm-song flex flex-col {isOpen ? 'col-span-full' : ''}" class:is-open={isOpen}>
      <button type="button" class="adm-song-head flex w-full flex-row items-center gap-3 px-3 py-2 text-left 2xl:px-5 2xl:py-4" aria-expanded={isOpen} onclick={() => toggle(row)}>
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm font-bold md:text-base 2xl:text-xl">{track.title}</span>
          <span class="adm-muted block truncate text-xs 2xl:text-base">{track.artist}</span>
        </span>
        {#if track.public === false}
          <span class="adm-chip shrink-0 px-2 py-0.5 text-[0.625rem] md:text-xs 2xl:text-base">Lockup</span>
        {/if}
        <span class="adm-chip shrink-0 px-2 py-0.5 text-[0.625rem] md:text-xs 2xl:text-base" class:is-live={row.listed}>
          {row.listed ? (row.builtIn ? "Changed here" : "Run from here") : "Built in"}
        </span>
        <ChevronDown size={16} class="adm-caret shrink-0" aria-hidden="true" />
      </button>

      {#if isOpen}
        <div class="flex flex-col gap-2 px-3 pb-3 md:gap-3 2xl:gap-4 2xl:px-5 2xl:pb-5">
          <ul class="adm-muted grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2 md:grid-cols-2 md:text-sm lg:grid-cols-4 xl:grid-cols-4 2xl:text-lg">
            {#each filesOf(track) as one (one.name)}
              <li class="min-w-0 truncate">{one.name}: <span class="adm-file">{one.file}</span>{one.since ? ` · uploaded ${one.since}` : ""}</li>
            {/each}
          </ul>
          <p class="adm-muted text-xs md:text-sm 2xl:text-lg">Pick a file to put a new take in its place. Everyone's player gets it within a minute.</p>
          {@render filePicks(swaps, { song: "New song file (.mp3)", instrumental: track.instrumental ? "New instrumental (.mp3)" : "Add an instrumental (.mp3)", cover: "New cover image" }, busyId === row.id)}
          {@render details(edit, busyId === row.id)}
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-3 md:grid-cols-3 md:gap-3 lg:grid-cols-3 xl:grid-cols-3 2xl:gap-4">
            <button type="button" class="{BUTTON} adm-btn-main" disabled={!!busyId} onclick={() => save(row)}>
              <Save size={16} /> {FILE_PICKS.some((one) => swaps[one.key]) ? "Upload and save" : "Save"}
            </button>
            <button type="button" class={BUTTON} disabled={!!busyId} title="For a file swapped in the Cloudflare dashboard: everyone's player fetches this song's files again" onclick={() => refetch(row)}>
              <CloudDownload size={16} /> Make everyone refetch
            </button>
            <button type="button" class={BUTTON} disabled={!!busyId || !row.listed} onclick={() => remove(row)}>
              {#if row.builtIn}<Undo2 size={16} /> Back to built-in{:else}<Trash2 size={16} /> Take off the site{/if}
            </button>
          </div>
          {#if row.listed && !row.builtIn}
            <label class="adm-muted flex flex-row items-center gap-2 text-xs md:text-sm 2xl:text-lg">
              <input type="checkbox" class="adm-check h-4 w-4 shrink-0 2xl:h-6 2xl:w-6" disabled={!!busyId} bind:checked={alsoDelete} />
              When taking it off the site, delete its files from the bucket too
            </label>
          {/if}
          {@render status(row.id)}
        </div>
      {/if}
    </li>
  {/each}
  {#if !shown.length}
    <li class="adm-muted col-span-full px-3 py-4 text-sm 2xl:text-xl">{rows.length ? "No song matches that." : "No songs yet."}</li>
  {/if}
</ul>

<style lang="scss">
  @use "../../../styles/variables" as *;
  @use "./admin" as admin;

  .adm-muted {
    @include admin.muted;
  }

  .adm-title {
    @include admin.title;
  }

  .adm-ok {
    @include admin.note-ok;
  }

  .adm-error {
    @include admin.note-error;
  }

  .adm-search,
  .adm-input {
    @include admin.field;
  }

  .adm-input:focus-visible {
    border-color: $color-blog-ink;
    outline: none;
  }

  .adm-input:disabled {
    opacity: 0.4;
  }

  .adm-check {
    accent-color: $color-neon-red;
  }

  .adm-file {
    color: $color-blog-ink-strong;
  }

  .adm-song {
    @include admin.song;
  }

  .adm-song-head {
    @include admin.song-head;
  }

  .is-open :global(.adm-caret) {
    transform: rotate(180deg);
  }

  .adm-chip {
    @include admin.chip;
  }

  .adm-btn {
    @include admin.button;
  }

  .adm-btn-main {
    @include admin.button-main;
  }

  // A file picker: a button whose hidden input does the picking
  .adm-pick {
    justify-content: flex-start;

    &:focus-within {
      border-color: $color-blog-ink;
    }

    &.is-picked {
      border-color: $color-neon-green;
      color: $color-neon-green;
    }

    &.is-off {
      opacity: 0.4;
      cursor: default;
    }
  }

  .adm-bar {
    border-radius: 9999px;
    background: $color-blog-line;
  }

  .adm-bar-fill {
    border-radius: 9999px;
    background: $color-neon-green;
    transition: width $transition-speed-fast linear;
  }

  :global(.adm-spin) {
    animation: adm-spin 0.9s linear infinite;
  }

  @keyframes adm-spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    :global(.adm-spin) {
      animation: none;
    }

    .adm-bar-fill {
      transition: none;
    }
  }
</style>
