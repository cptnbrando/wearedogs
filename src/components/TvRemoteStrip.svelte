<script>
  /**
   * TvRemoteStrip: shown along the top while TV remote mode is on
   * (lib/tvRemote). It says the mode is on, how to drive it, and the last thing
   * the remote sent: what there is to read out when the mode misbehaves on a TV
   * that has no developer tools. When the mode switches itself off (a mouse, a
   * finger), it says why for a moment. Copied from Castle's TvStrip.svelte.
   */
  import { fly } from "svelte/transition";
  import { Tv } from "lucide-svelte";
  import { tvRemote } from "../lib/tvRemote/tvRemote.svelte.js";

  const FLY_PX = -12;
  const FLY_MS = 200;
  const reduced = typeof window !== "undefined" && window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
</script>

{#if tvRemote.on || tvRemote.notice}
  <div
    class="tv-strip pointer-events-none fixed left-1/2 top-2 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-row items-center gap-2 px-3 py-1.5 sm:top-1 sm:gap-2 sm:py-1 md:top-2 md:gap-3 md:py-1.5 lg:gap-3 xl:gap-3 2xl:top-4 2xl:gap-5 2xl:px-6 2xl:py-3"
    transition:fly={{ y: FLY_PX, duration: reduced ? 0 : FLY_MS }}
    role="status"
  >
    <Tv class="tv-strip-icon h-4 w-4 shrink-0 2xl:h-7 2xl:w-7" aria-hidden="true" />
    {#if tvRemote.on}
      <span class="tv-strip-name whitespace-nowrap text-[0.625rem] md:text-xs 2xl:text-lg">{tvRemote.couch ? "COUCH MODE" : "TV REMOTE"}</span>
      <span class="tv-strip-hint hidden whitespace-nowrap text-[0.625rem] lg:inline xl:text-xs 2xl:text-lg">NUDGE TO MOVE · CLICK TO PRESS · BACK TO CLOSE</span>
      <span class="tv-strip-last min-w-0 truncate text-[0.625rem] md:text-xs 2xl:text-lg">{tvRemote.last.toUpperCase()}</span>
    {:else}
      <span class="tv-strip-last min-w-0 truncate text-[0.625rem] md:text-xs 2xl:text-lg">{tvRemote.notice.toUpperCase()}</span>
    {/if}
  </div>
{/if}

<style lang="scss">
  @use "../styles/variables" as *;

  .tv-strip {
    // Above every panel and overlay: it is how the person knows the pointer is not a pointer
    z-index: 2147483000;
    border: 1px solid $color-tv-remote-line;
    background: $bg-tv-remote-strip;
    font-weight: 700;
    letter-spacing: 0.08em;
  }

  .tv-strip :global(.tv-strip-icon),
  .tv-strip-last {
    color: $color-tv-remote;
  }

  .tv-strip-name {
    color: $color-blog-ink-strong;
  }

  .tv-strip-hint {
    color: $color-blog-ink;
  }
</style>
