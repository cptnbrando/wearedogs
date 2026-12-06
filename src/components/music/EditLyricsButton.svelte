<script>
  /**
   * EditLyricsButton: the owner's way from the player straight to the Captions
   * app, opened on the song that is on with its lyrics ready to edit. It shows
   * only while the owner is signed in.
   *
   * It is a link and carries no rights: showing it by hand opens no door. The
   * song's audio and published lyrics are what any listener already has, and
   * everything behind it that changes what others see (publishing, taking
   * down, the cloud shelf) is checked again by the API Worker against the
   * owner's signed session (workers/api/src/lib/admin.js).
   */
  import { PenLine } from "lucide-svelte";
  import { admin } from "../../lib/admin.svelte.js";
  import { openDogsPage } from "../../lib/openDogsPage.js";
  import { askCaptionsFor } from "../apps/captions/captionsSongs.js";

  const CAPTIONS_APP = "captions";
  const LABEL = "Edit this song's lyrics in Captions";
  const ICON_SIZE = 14;

  /** @type {{ trackId: string }} the song that is on */
  let { trackId } = $props();

  function edit() {
    askCaptionsFor(trackId);
    openDogsPage({ app: CAPTIONS_APP, force: true });
  }
</script>

{#if admin.unlocked}
  <button type="button" class="edit-lyrics" aria-label={LABEL} title={LABEL} onclick={edit}>
    <PenLine size={ICON_SIZE} />
  </button>
{/if}

<style lang="scss">
  @use "../../styles/variables" as *;

  // Sized like the player's small round controls (.ctrl-xs in music-panel.scss)
  .edit-lyrics {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 26px;
    height: 26px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: $mp-ctrl-ink;
    cursor: pointer;
    transition: color $transition-speed-fast ease, transform $transition-speed-fast ease;

    &:hover,
    &:focus-visible {
      color: $mp-ctrl-ink-hover;
      transform: scale(1.1);
    }

    &:active {
      transform: scale(0.95);
    }
  }
</style>
