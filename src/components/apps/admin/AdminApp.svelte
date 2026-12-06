<script>
  /**
   * Admin: the owner's desk, in the toolbox only while the owner is signed in
   * (Settings, lib/admin). Two tabs: Music puts songs and covers on the site
   * and swaps them (AdminMusic.svelte), Lyrics runs the lyrics everyone sees
   * in the player (AdminLyrics.svelte). On a phone held upright the tabs sit
   * on top; on anything wider they are a rail down the left side, so the song
   * list keeps the height.
   *
   * Hiding the app is a courtesy, not the lock. The lock is the API Worker:
   * every route these tabs call checks the owner's session, which only the
   * owner's key can open (workers/api/src/lib/admin.js).
   */
  import { ShieldCheck } from "lucide-svelte";
  import { admin } from "../../../lib/admin.svelte.js";
  import AdminMusic from "./AdminMusic.svelte";
  import AdminLyrics from "./AdminLyrics.svelte";

  const TABS = [
    { id: "music", name: "Music", view: AdminMusic },
    { id: "lyrics", name: "Lyrics", view: AdminLyrics },
  ];

  let tabId = $state(TABS[0].id);
  let tab = $derived(TABS.find((one) => one.id === tabId));
</script>

<div class="adm-app flex h-full min-h-0 w-full flex-col gap-3 p-3 sm:flex-row sm:gap-2 sm:p-2 md:gap-4 md:p-5 xl:mx-auto xl:max-w-7xl 2xl:max-w-none 2xl:gap-6 2xl:p-8 [@media(max-height:500px)]:gap-2 [@media(max-height:500px)]:p-2">
  {#if !admin.unlocked}
    <div class="flex flex-1 flex-col items-center justify-center gap-3 text-center sm:flex-col 2xl:gap-6">
      <ShieldCheck class="adm-lock h-10 w-10 2xl:h-16 2xl:w-16" aria-hidden="true" />
      <p class="adm-muted max-w-md text-sm md:text-base 2xl:max-w-2xl 2xl:text-2xl">Owner only. Sign in from Settings to use Admin.</p>
    </div>
  {:else}
    <div class="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:w-24 sm:flex-col md:w-28 md:gap-3 lg:w-32 xl:w-36 2xl:w-44 2xl:gap-4" role="tablist" aria-label="Admin" aria-orientation="vertical">
      {#each TABS as one (one.id)}
        <button
          type="button"
          role="tab"
          aria-selected={tabId === one.id}
          class="adm-tab px-3 py-2 text-xs font-black uppercase tracking-wide md:text-sm 2xl:px-5 2xl:py-3 2xl:text-xl"
          class:is-on={tabId === one.id}
          onclick={() => (tabId = one.id)}
        >
          {one.name}
        </button>
      {/each}
    </div>
    <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-3 sm:gap-2 md:gap-4 2xl:gap-6 [@media(max-height:500px)]:gap-2">
      <tab.view />
    </div>
  {/if}
</div>

<style lang="scss">
  @use "../../../styles/variables" as *;
  @use "./admin" as admin;

  .adm-app {
    color: $color-blog-ink-strong;
  }

  .adm-muted {
    @include admin.muted;
  }

  .adm-app :global(.adm-lock) {
    color: $color-neon-red;
  }

  .adm-tab {
    @include admin.button;

    &.is-on {
      @include admin.button-main;
    }
  }
</style>
