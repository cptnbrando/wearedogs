<script>
  /**
   * TvRemoteStrip: shown while TV remote mode is on (lib/tvRemote). It says
   * the mode is on, how to drive it and how to leave it, and the last thing the
   * remote sent: what there is to read out when the mode misbehaves on a TV
   * with no developer tools. Its off button is the way out a mouse can always
   * press (it carries the chip's data-tv-chip, so the mode lets it through),
   * wherever the person is, even with no panel and so no TV chip on screen.
   * When the mode switches itself off (a mouse, a finger), it says why for a
   * moment. Copied from Castle's TvStrip.svelte.
   *
   * It sits along the top on wide screens, and along the bottom on phones and
   * small tablets, where the top is a panel's title.
   */
  import { fly } from "svelte/transition";
  import { Tv, X } from "lucide-svelte";
  import { tvRemote, setTvRemote } from "../lib/tvRemote/tvRemote.svelte.js";

  const FLY_PX = -12;
  const FLY_MS = 200;
  const OFF_LABEL = "Turn the TV remote off";
  const reduced = typeof window !== "undefined" && window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
</script>

{#if tvRemote.on || tvRemote.notice}
  <div
    class="tv-strip fixed bottom-2 left-1/2 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-row items-center gap-2 py-1 pl-3 pr-1 sm:bottom-1 sm:gap-2 md:bottom-2 md:gap-3 lg:bottom-auto lg:top-2 lg:gap-3 xl:gap-3 2xl:top-4 2xl:gap-5 2xl:py-2 2xl:pl-6 2xl:pr-2"
    transition:fly={{ y: FLY_PX, duration: reduced ? 0 : FLY_MS }}
  >
    <Tv class="tv-strip-icon h-4 w-4 shrink-0 2xl:h-7 2xl:w-7" aria-hidden="true" />
    {#if tvRemote.on}
      <span class="tv-strip-name whitespace-nowrap text-[0.625rem] md:text-xs 2xl:text-lg">{tvRemote.couch ? "COUCH MODE" : "TV REMOTE"}</span>
      <span class="tv-strip-hint hidden whitespace-nowrap text-[0.625rem] lg:inline xl:text-xs 2xl:text-lg">NUDGE TO MOVE · CLICK TO PRESS · BACK TO CLOSE</span>
      <span class="tv-strip-hint whitespace-nowrap text-[0.625rem] md:text-xs 2xl:text-lg">· SWING THE MOUSE OR TAP TO STOP</span>
      <span class="tv-strip-last hidden min-w-0 truncate text-[0.625rem] sm:inline md:text-xs 2xl:text-lg">{tvRemote.last.toUpperCase()}</span>
      <button
        type="button"
        class="tv-strip-off flex h-7 w-7 shrink-0 items-center justify-center 2xl:h-11 2xl:w-11"
        data-tv-chip
        aria-label={OFF_LABEL}
        title={OFF_LABEL}
        onclick={() => setTvRemote(false)}
      >
        <X class="h-4 w-4 2xl:h-6 2xl:w-6" aria-hidden="true" />
      </button>
    {:else}
      <span class="tv-strip-last min-w-0 truncate pr-2 text-[0.625rem] md:text-xs 2xl:text-lg" aria-hidden="true">{tvRemote.notice.toUpperCase()}</span>
    {/if}
  </div>
{/if}
<!-- The one live region, there from the start and only its words changing, so a screen
     reader says why the mode switched itself off (and not every nudge) -->
<span class="sr-only" role="status">{tvRemote.notice}</span>

<style lang="scss">
  @use "../styles/variables" as *;

  .tv-strip {
    // Above every panel and overlay: it is how the person knows the pointer is not a pointer
    z-index: $z-tv-remote-strip;
    // Only its off button takes the pointer: the rest lets everything under it be
    pointer-events: none;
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

  .tv-strip-off {
    pointer-events: auto;
    border-radius: $header-chip-radius;
    color: $color-blog-ink;
    cursor: pointer;

    &:hover,
    &:focus-visible {
      background: $header-chip-hover-bg;
      color: $color-blog-ink-strong;
    }
  }
</style>
