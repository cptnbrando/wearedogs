<script>
  /**
   * TetherIcon: the tether in a panel's top bar, a square chip the size of the
   * back button. Connected in Air Train, it is lit; while the connection is
   * being found again, it pulses; on a device that has paired before, it shows
   * the unplugged cable, so Air Train is one tap away. A device that never used
   * Air Train shows nothing. A tap opens Air Train (lib/tether.svelte.js holds
   * the connection). What it means is in its label, read out and shown on hover.
   */
  import { Cable, Unplug } from "lucide-svelte";
  import { tether } from "../lib/tether.svelte.js";
  import { openDogsPage } from "../lib/openDogsPage.js";

  /** The Air Train app (ToolboxPanel's id for Data Train). */
  const AIR_TRAIN_APP = "dataflash";

  let peer = $derived(tether.peerName || "your other device");
  let label = $derived(
    tether.connected
      ? (tether.linked ? "Tethered to " : "Air Train: connected to ") + peer + ". Open Air Train."
      : tether.holding
        ? "Air Train: finding " + peer + " again. Open Air Train."
        : "Air Train: disconnected. Open Air Train to reconnect.",
  );
</script>

{#if tether.connected || tether.holding || tether.used}
  <button
    type="button"
    class="tether-icon"
    class:is-on={tether.connected}
    class:is-holding={!tether.connected && tether.holding}
    aria-label={label}
    title={label}
    onclick={() => openDogsPage({ app: AIR_TRAIN_APP, force: true })}
  >
    {#if tether.connected || tether.holding}
      <Cable aria-hidden="true" />
    {:else}
      <Unplug aria-hidden="true" />
    {/if}
  </button>
{/if}

<style lang="scss">
  @use "../styles/variables" as *;
  @use "../styles/header-chip" as *;

  .tether-icon {
    @include header-chip;
    color: $color-tether-off;
  }

  .is-on {
    color: $color-neon-green;
  }

  // The connection dropped and is being found again
  .is-holding {
    color: $color-tether-holding;
    animation: tether-icon-wait 1.6s ease-in-out infinite;
  }

  @keyframes tether-icon-wait {
    50% {
      opacity: 0.45;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .is-holding {
      animation: none;
    }
  }
</style>
