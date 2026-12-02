<script>
  /**
   * TvRemoteChip: the TV remote in every panel's top bar, a square chip beside
   * the back button. A click turns TV remote mode on or off (lib/tvRemote): the
   * remote's cursor then moves between buttons and its click presses them. A
   * second click straight after the first is a double click: couch mode, the
   * same in full screen with everything bigger. No waiting to tell the two
   * apart: the first click acts at once and the second upgrades it.
   *
   * It is marked data-tv-chip, so a real mouse can always press it, even while
   * the mode is turning every other click into a press of what is focused.
   */
  import { Tv } from "lucide-svelte";
  import { tvRemote, setTvRemote, startCouch } from "../lib/tvRemote/tvRemote.svelte.js";

  /** Two clicks this close are a double click. */
  const DOUBLE_CLICK_MS = 350;
  const LABEL_OFF = "TV remote: off. Click to drive the site with a TV remote; double-click for couch mode (full screen).";
  const LABEL_ON = "TV remote: on. Click to turn it off; double-click for couch mode (full screen).";
  const LABEL_COUCH = "TV remote: couch mode. Click to turn it off.";

  let lastClickAt = 0;

  let label = $derived(tvRemote.couch ? LABEL_COUCH : tvRemote.on ? LABEL_ON : LABEL_OFF);

  function press() {
    const now = performance.now();
    const double = now - lastClickAt < DOUBLE_CLICK_MS;
    lastClickAt = double ? 0 : now;
    if (double) return startCouch();
    setTvRemote(!tvRemote.on);
  }
</script>

<!-- Its size is the back button's, at every width (styles/_header-chip.scss); the icon keeps half of it -->
<button
  type="button"
  class="tv-chip flex sm:flex md:flex lg:flex xl:flex 2xl:flex"
  class:is-on={tvRemote.on}
  class:is-couch={tvRemote.couch}
  data-tv-chip
  aria-pressed={tvRemote.on}
  aria-label={label}
  title={label}
  onclick={press}
>
  <Tv aria-hidden="true" />
</button>

<style lang="scss">
  @use "../styles/variables" as *;
  @use "../styles/header-chip" as *;

  .tv-chip {
    @include header-chip;
  }

  .is-on {
    border-color: $color-tv-remote-line;
    background: $color-tv-remote-soft;
    color: $color-tv-remote;
  }

  .is-couch {
    box-shadow: 0 0 0 2px $color-tv-remote-line;
  }
</style>
