<script>
  /**
   * Settings > Owner: the owner's sign-in (src/lib/admin.svelte.js).
   *
   * To a visitor this is one quiet card that says it is not for them. It asks
   * the API nothing until somebody presses its button. For the owner it asks
   * for one thing, the key file: choosing the file signs in, and nothing of
   * it is kept here. Signed in, it shows until when, and the play counts.
   */
  import { Lock } from "lucide-svelte";
  import { admin } from "../../../lib/admin.svelte.js";
  import PlayCounts from "./PlayCounts.svelte";

  const TIME_FORMAT = { hour: "2-digit", minute: "2-digit" };
  const CARD_CLASS = "owner-card flex flex-col gap-3 md:gap-4 2xl:gap-5 2xl:p-6";
  const DESC_CLASS = "owner-desc text-xs md:text-sm 2xl:text-base";
  const FORM_CLASS = "grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4 lg:grid-cols-3 xl:grid-cols-4 2xl:gap-5";
  const FIELD_CLASS = "owner-field flex flex-col gap-1 text-xs md:text-sm 2xl:text-base";
  const BUTTON_CLASS = "owner-btn shrink-0 px-4 py-3 text-xs sm:py-2 md:text-sm 2xl:px-6 2xl:py-3 2xl:text-base";
  const ACTIONS_CLASS = "flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center md:gap-4";

  let opened = $state(false);
  let message = $state("");

  /** Which step shows: one of these, top to bottom, the first that applies. */
  let step = $derived.by(() => {
    if (!admin.supported) return "unsupported";
    if (admin.unlocked) return "unlocked";
    if (!opened) return "closed";
    if (admin.enrolled === false) return "none";
    return admin.enrolled ? "bring" : "checking";
  });
  let until = $derived(admin.expires ? new Date(admin.expires).toLocaleTimeString([], TIME_FORMAT) : "");

  // A session held from earlier in this browser session is checked once, when the card shows
  if (admin.unlocked) admin.check();

  async function open() {
    opened = true;
    message = "";
    const outcome = await admin.check();
    if (outcome.ok) return;
    opened = false;
    message = outcome.error;
  }

  /** Choosing the key file is the sign-in. The picker is emptied either way, so the same file can be chosen again. */
  async function signIn(event) {
    const input = event.currentTarget;
    const file = input.files[0];
    if (!file) return;
    message = "";
    const outcome = await admin.signIn(await file.text());
    input.value = "";
    message = outcome.ok ? "" : outcome.error;
  }
</script>

<section class="settings-section mt-8 2xl:mt-12">
  <h3 class="owner-title">Owner</h3>

  <div class={CARD_CLASS}>
    {#if step === "unsupported"}
      <p class={DESC_CLASS}>This part is for the site's owner. It only works on a secure page (https).</p>
    {:else if step === "closed"}
      <div class="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center md:gap-4 xl:gap-6">
        <p class="{DESC_CLASS} flex-1">
          This part is for the site's owner. There is nothing here for visitors.
        </p>
        <button type="button" class="owner-quiet-btn shrink-0 px-3 py-2 text-xs md:text-sm 2xl:text-base" onclick={open}>
          Owner sign-in
        </button>
      </div>
    {:else if step === "checking"}
      <p class={DESC_CLASS} aria-live="polite">Asking the site…</p>
    {:else if step === "none"}
      <p class={DESC_CLASS}>
        No owner key is registered, and none can be registered from this page. The owner's key is made on the
        owner's own computer.
      </p>
    {:else if step === "bring"}
      <p class={DESC_CLASS}>
        Choose the owner's key file to sign in. It is used once, here on this device, and no copy of it is kept.
      </p>
      <div class={FORM_CLASS}>
        <label class="{FIELD_CLASS} sm:col-span-2 lg:col-span-2 xl:col-span-2 2xl:col-span-2">
          {admin.busy ? "Signing in…" : "Key file"}
          <input class="owner-input" type="file" accept=".json,application/json" disabled={admin.busy} onchange={signIn} />
        </label>
      </div>
    {:else}
      <p class={DESC_CLASS} aria-live="polite">
        Signed in on this browser until {until}. Closing the browser signs out too.
      </p>
      <div class={ACTIONS_CLASS}>
        <button type="button" class={BUTTON_CLASS} onclick={() => admin.lock()}>
          <Lock size={16} />
          Sign out
        </button>
      </div>
      <PlayCounts />
    {/if}

    {#if message}
      <p class="owner-message text-xs md:text-sm 2xl:text-base" role="alert">{message}</p>
    {/if}
  </div>
</section>

<style lang="scss">
  @use "../../../styles/variables" as *;
  @use "./cards" as cards;

  // The section and its heading repeat SettingsApp's: styles there are scoped to that file
  .settings-section {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .owner-title {
    margin: 0;
    font-size: 0.85rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--color-text-muted, rgba(255, 255, 255, 0.55));
  }

  .owner-card {
    @include cards.settings-card;
  }

  .owner-desc {
    @include cards.settings-desc;
  }

  .owner-btn {
    @include cards.settings-button;
  }

  // Looks like nothing much: a visitor has no reason to press it
  .owner-quiet-btn {
    border-radius: 8px;
    border: 1px solid $border-light;
    background: transparent;
    color: var(--color-text-muted, rgba(255, 255, 255, 0.55));
    cursor: pointer;
    transition: background $transition-speed-fast ease;

    &:hover,
    &:focus-visible {
      background: $bg-input-dark;
    }
  }

  .owner-field {
    min-width: 0;
    color: var(--color-text-muted, rgba(255, 255, 255, 0.55));
  }

  .owner-input {
    width: 100%;
    min-width: 0;
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid $border-light;
    background: $bg-input-dark;
    color: var(--color-text, #ffffff);
    font: inherit;

    &:focus-visible {
      outline: 1px solid $color-neon-green;
    }
  }

  .owner-message {
    margin: 0;
    color: $color-alert-red;
  }
</style>
