<script>
  // Tiny badges for the platforms an app is built for, at the end of its title line in the gallery
  // (AppGallery.svelte). They are sized in em, so the line they sit on sets how big they are.
  import { PLATFORMS } from "../data/platforms.js";

  /** @type {import("../data/platforms.js").PlatformId[]} */
  export let platforms;

  $: label = `Built for ${platforms.map((id) => PLATFORMS[id].label).join(", ")}`;
</script>

<span class="badges inline-flex sm:inline-flex md:inline-flex lg:inline-flex xl:inline-flex 2xl:inline-flex" role="img" aria-label={label}>
  {#each platforms as id (id)}
    <span class="badge" title={PLATFORMS[id].label}>
      <svg class:line={PLATFORMS[id].line} viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill-rule="evenodd" d={PLATFORMS[id].path} /></svg>
    </span>
  {/each}
</span>

<style lang="scss">
  @use "../styles/gallery" as g;

  .badges { flex: 0 0 auto; color: g.$muted; line-height: 1; }
  .badge { display: block; margin-left: 0.5em; }
  .badge:first-child { margin-left: 0; }
  svg { display: block; width: 1em; height: 1em; fill: currentColor; }
  .line { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
</style>
