<script>
  /**
   * Caution tape for a campaign that has closed. `cross` strings two strips
   * in an X over a card photo (the parent must be `relative overflow-hidden`);
   * without it, one flat strip sits in the page flow above the campaign title.
   */
  const REPEATS = 8;

  /** @type {string} */
  export let label = "ARCHIVED";
  /** @type {boolean} */
  export let cross = false;

  $: words = Array.from({ length: REPEATS }, () => label);
</script>

{#snippet strip(/** @type {string} */ extra)}
  <div class="tape {extra}" aria-hidden="true">
    {#each words as word}
      <span
        class="px-2 sm:px-2 md:px-3 xl:px-4 2xl:px-6 text-[9px] sm:text-[9px] md:text-[10px] xl:text-xs 2xl:text-sm"
        >⚠ {word}</span
      >
    {/each}
  </div>
{/snippet}

{#if cross}
  <div class="tape-cross" role="img" aria-label={label}>
    {@render strip("tape-a")}
    {@render strip("tape-b")}
  </div>
{:else}
  <div class="tape-flat" role="img" aria-label={label}>
    {@render strip("")}
  </div>
{/if}

<style lang="scss">
  @use "../styles/variables" as *;

  .tape-cross {
    position: absolute;
    inset: 0;
    z-index: 10;
    background: $color-tape-shade;
    pointer-events: none;
  }

  .tape-flat {
    overflow: hidden;
    border-radius: 0.375rem;
  }

  .tape {
    display: flex;
    justify-content: center;
    white-space: nowrap;
    overflow: hidden;
    padding: 0.3em 0;
    font-family: ui-monospace, monospace;
    font-weight: 900;
    letter-spacing: 0.2em;
    color: $color-tape-stripe;
    background: repeating-linear-gradient(
      -45deg,
      $color-tape-yellow 0 1.4em,
      $color-tape-stripe 1.4em 1.6em
    );
    box-shadow: $shadow-tape;

    span {
      background: $color-tape-yellow;
    }
  }

  .tape-a,
  .tape-b {
    position: absolute;
    top: 50%;
    left: -25%;
    width: 150%;
  }

  .tape-a {
    transform: translateY(-50%) rotate(-14deg);
  }

  .tape-b {
    transform: translateY(-50%) rotate(14deg);
  }
</style>
