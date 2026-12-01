<script>
  /**
   * PresetCredits: the wall of everyone whose MilkDrop presets the visualizer
   * plays. The software first (MilkDrop, the browser port, the preset packs),
   * then every maker, the one with the most presets on the site first: their
   * name, how many of the presets are theirs, a line on who they are where
   * that is known, links to their work, and where to give them money when
   * they ask for it anywhere.
   *
   * Tapping a maker's count asks the preset list for their presets (onpick).
   * Who made what, and the checked links, come from lib/visualizer/presetCredits.
   */
  import { ExternalLink, HeartHandshake } from "lucide-svelte";
  import { creditWall, CREDIT_SOFTWARE, CREDITS_CHECKED } from "../../lib/visualizer/presetCredits.js";

  /**
   * @type {{ names?: string[], onpick?: (makerName: string) => void }}
   * names: the presets on the site now; onpick: show one maker's presets
   */
  let { names = [], onpick = () => {} } = $props();

  let wall = $derived(creditWall(names));
</script>

<div class="credit-wall min-h-0 flex-1 overflow-y-auto px-3 py-3 md:px-4 2xl:px-5 2xl:py-4">
  <p class="font-mono text-[11px] leading-relaxed text-white/60 md:text-[12px] 2xl:text-[15px]">
    {wall.total} presets by {wall.makers.length} makers. None of these visuals are ours: they were written by the people below,
    most of them years ago, for MilkDrop, and given away. Thank you.
  </p>

  {#if CREDIT_SOFTWARE.length}
  <h3 class="credit-heading">The software</h3>
  <ul class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 2xl:gap-3">
    {#each CREDIT_SOFTWARE as item (item.name)}
      <li class="credit-card">
        <p class="credit-name">{item.name}</p>
        {#if item.by}<p class="credit-about">by {item.by}{item.licence ? ` · ${item.licence}` : ""}</p>{/if}
        {#if item.what}<p class="credit-about">{item.what}</p>{/if}
        <div class="credit-links">
          {#each item.links as link (link.url)}
            <a class="credit-link" href={link.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={11} />{link.label}</a>
          {/each}
        </div>
      </li>
    {/each}
  </ul>
  {/if}

  <h3 class="credit-heading">The makers</h3>
  <ul class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 2xl:gap-3">
    {#each wall.makers as maker (maker.name)}
      <li class="credit-card">
        <div class="flex items-baseline justify-between gap-2">
          <p class="credit-name min-w-0 truncate">{maker.name}</p>
          <button
            type="button"
            class="credit-count"
            aria-label="Show the {maker.count} {maker.count === 1 ? 'preset' : 'presets'} by {maker.name}"
            onclick={() => onpick(maker.name)}
          >
            {maker.count} {maker.count === 1 ? "preset" : "presets"}
          </button>
        </div>
        {#if maker.about}<p class="credit-about">{maker.about}</p>{/if}
        {#if maker.links.length || maker.support}
          <div class="credit-links">
            {#each maker.links as link (link.url)}
              <a class="credit-link" href={link.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={11} />{link.label}</a>
            {/each}
            {#if maker.support}
              <a class="credit-link credit-support" href={maker.support.url} target="_blank" rel="noopener noreferrer">
                <HeartHandshake size={12} />{maker.support.label}
              </a>
            {/if}
          </div>
        {:else}
          <p class="credit-none">No page of theirs that we could be sure of.</p>
        {/if}
      </li>
    {/each}
  </ul>

  <p class="mt-4 font-mono text-[10px] leading-relaxed text-white/40 md:text-[11px] 2xl:text-[13px]">
    {#if wall.unnamed}{wall.unnamed} more {wall.unnamed === 1 ? "preset names" : "presets name"} no maker. {/if}Links checked {CREDITS_CHECKED}.
    Most links go to archives that keep these presets, because most of their makers left no page of their own; none of them asks for
    money anywhere we could find. Made one of these, or know who did? Tell us and we will credit you properly, link your page, or take
    your preset down.
  </p>
</div>

<style lang="scss">
  @use "../../styles/variables" as *;

  .credit-heading {
    margin: 14px 0 6px;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: $color-blog-ink-dim;
  }

  .credit-card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    padding: 8px 10px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.03);
  }

  .credit-name {
    font-size: 13px;
    font-weight: 700;
    color: $color-blog-ink-strong;
  }

  .credit-about,
  .credit-none {
    font-size: 11px;
    line-height: 1.45;
    color: $color-blog-ink;
    overflow-wrap: anywhere;
  }

  .credit-none {
    color: $color-blog-ink-dim;
  }

  .credit-count {
    flex-shrink: 0;
    padding: 2px 6px;
    border-radius: 4px;
    font-family: ui-monospace, monospace;
    font-size: 10px;
    color: $color-blog-ink;
    transition: background $transition-speed-fast ease, color $transition-speed-fast ease;

    &:hover,
    &:focus-visible {
      background: $bg-blog-hover;
      color: $color-blog-ink-strong;
    }
  }

  .credit-links {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 6px;
    margin-top: 2px;
  }

  .credit-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    padding: 3px 7px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 4px;
    font-size: 10px;
    font-weight: 600;
    color: $color-blog-ink;
    overflow-wrap: anywhere;
    transition: background $transition-speed-fast ease, color $transition-speed-fast ease, border-color $transition-speed-fast ease;

    &:hover,
    &:focus-visible {
      background: $bg-blog-hover;
      color: $color-blog-ink-strong;
    }
  }

  .credit-support {
    border-color: $color-like-fill;
    color: $color-like-fill;
  }

  // Tablets and up: a little more air
  @media (min-width: 768px) {
    .credit-card {
      padding: 10px 12px;
    }
  }

  // TV and ultra-wide: readable from across the room, bigger targets for a remote
  @media (min-width: 1536px) {
    .credit-heading {
      font-size: 13px;
      margin: 20px 0 10px;
    }

    .credit-card {
      gap: 6px;
      padding: 14px 16px;
    }

    .credit-name {
      font-size: 18px;
    }

    .credit-about,
    .credit-none {
      font-size: 14px;
    }

    .credit-count,
    .credit-link {
      font-size: 13px;
      padding: 6px 10px;
    }
  }
</style>
