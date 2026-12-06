<script>
  /**
   * Resume builder: the whole resume as three boxes of plain text, drawn live on
   * a one-page template, checked against the sheet, and saved as a PDF through
   * the browser's print dialog. Tailoring goes through any AI chat by copy and
   * paste, so nothing here needs an account or a server. Everything stays on
   * this device (resumeStore.js).
   *
   * Layout: a phone held upright shows one tab at a time with the tabs under the
   * thumb (the page is its own tab); on its side, and on anything bigger, a rail
   * of tabs sits beside the editor and the page.
   */
  import { onMount, onDestroy, tick } from "svelte";
  import { FileText, Sparkles, ClipboardList, Palette, FileUser, Printer } from "lucide-svelte";
  import { parseResume } from "./resumeFormat.js";
  import { loadState, saveSoon } from "./resumeStore.js";
  import { templateById } from "./resumeTemplates.js";
  import { measureFit } from "./resumeFit.js";
  import { loadContributions } from "./githubContributions.js";
  import { ensureFonts, fontsReady, printPage } from "./resumePrint.js";
  import ResumePreview from "./ResumePreview.svelte";
  import ResumeTextTab from "./ResumeTextTab.svelte";
  import ResumeTailorTab from "./ResumeTailorTab.svelte";
  import ResumeApplyTab from "./ResumeApplyTab.svelte";
  import ResumeLookTab from "./ResumeLookTab.svelte";
  import "./resume.scss";

  const TAB_TEXT = "text";
  const TAB_PAGE = "page";
  const TABS = [
    { id: TAB_TEXT, label: "Text", icon: FileText },
    { id: "tailor", label: "Tailor", icon: Sparkles },
    { id: "apply", label: "Apply", icon: ClipboardList },
    { id: "look", label: "Look", icon: Palette },
    { id: TAB_PAGE, label: "Page", icon: FileUser, phoneOnly: true },
  ];
  const MEASURE_DELAY_MS = 120;
  const GRAPH_DELAY_MS = 800;
  // Below this width the editor and the page take turns (Tailwind's sm)
  const SPLIT_QUERY = "(min-width: 640px)";
  const NOTICE_MS = 2600;

  let state = loadState();
  let tab = TAB_TEXT;
  let page = null;
  let graph = null;
  let graphNote = "";
  let fit = { fits: true, overLines: 0, warnings: [], items: [] };
  let split = true;
  let notice = "";
  let noticeTimer = null;
  let measureTimer = null;
  let graphTimer = null;
  let splitQuery = null;

  $: model = parseResume(state);
  $: template = templateById(state.template).component;
  $: saveSoon(state);
  $: model, state.colors, graph, template, page, scheduleMeasure();
  $: githubUser = model.profile.github;
  $: scheduleGraph(githubUser);
  // At split widths the page is always beside the editor, so its tab shows the text
  $: editorTab = tab === TAB_PAGE ? TAB_TEXT : tab;
  $: pageOffstage = !split && tab !== TAB_PAGE;

  function scheduleMeasure() {
    clearTimeout(measureTimer);
    measureTimer = setTimeout(measure, MEASURE_DELAY_MS);
  }

  async function measure() {
    await tick();
    if (page) fit = measureFit(page);
  }

  function scheduleGraph(user) {
    clearTimeout(graphTimer);
    if (!user) {
      graph = null;
      graphNote = "";
      return;
    }
    graphTimer = setTimeout(async () => {
      try {
        graph = await loadContributions(user);
        graphNote = graph.total ? "" : `GitHub shows 0 public contributions for ${user}. To count private work, turn on "Include private contributions on my profile" in GitHub's profile settings.`;
      } catch (err) {
        graphNote = `Couldn't load GitHub's calendar for ${user}. Check the name, or try again later.`;
      }
    }, GRAPH_DELAY_MS);
  }

  /** @param {string} message */
  function say(message) {
    notice = message;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (notice = ""), NOTICE_MS);
  }

  function savePdf() {
    if (!page) return;
    if (!fit.fits) say(`Heads up: the page runs ${fit.overLines} line(s) over, so the bottom will be cut.`);
    printPage(page, model.profile.name);
  }

  function readSplit() {
    split = splitQuery.matches;
  }

  onMount(() => {
    ensureFonts();
    fontsReady().then(scheduleMeasure);
    if (!window.matchMedia) return;
    splitQuery = window.matchMedia(SPLIT_QUERY);
    readSplit();
    if (splitQuery.addEventListener) splitQuery.addEventListener("change", readSplit);
    else splitQuery.addListener(readSplit);
  });

  onDestroy(() => {
    [measureTimer, graphTimer, noticeTimer].forEach(clearTimeout);
    if (!splitQuery) return;
    if (splitQuery.removeEventListener) splitQuery.removeEventListener("change", readSplit);
    else splitQuery.removeListener(readSplit);
  });
</script>

<div class="rs-app grid h-full min-h-0 w-full grid-rows-[minmax(0,1fr)_auto] text-sm sm:grid-rows-1 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] md:text-sm lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.1fr)] xl:mx-auto xl:max-w-7xl 2xl:max-w-none 2xl:text-lg">
  <nav class="rs-tabs order-last flex sm:order-first sm:flex-col sm:gap-1 sm:p-1.5 md:p-2 2xl:p-3" aria-label="Resume sections">
    {#each TABS as item (item.id)}
      <button
        type="button"
        class="rs-tab flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[0.7rem] sm:flex-none sm:px-2 sm:py-2 md:min-w-20 md:text-xs xl:min-w-24 2xl:min-w-32 2xl:py-4 2xl:text-base [@media(max-height:500px)]:min-h-10 [@media(max-height:500px)]:py-1 {item.phoneOnly ? 'sm:hidden' : ''}"
        class:rs-tab-on={tab === item.id}
        aria-pressed={tab === item.id}
        on:click={() => (tab = item.id)}
      >
        <svelte:component this={item.icon} size={20} aria-hidden="true" />
        <span>{item.label}</span>
      </button>
    {/each}
  </nav>

  <section class="rs-editor min-h-0 overflow-y-auto p-3 sm:p-2 md:p-4 xl:p-5 2xl:p-8" class:hidden={!split && tab === TAB_PAGE} aria-label="Editor">
    {#if editorTab === TAB_TEXT}
      <ResumeTextTab bind:state {fit} {graphNote} onSay={say} />
    {:else if editorTab === "tailor"}
      <ResumeTailorTab bind:state {fit} onSay={say} />
    {:else if editorTab === "apply"}
      <ResumeApplyTab bind:state onSay={say} />
    {:else}
      <ResumeLookTab bind:state onSay={say} />
    {/if}
  </section>

  <section class="rs-preview flex min-h-0 flex-col" class:rs-preview-away={pageOffstage} aria-label="Page preview">
    <div class="rs-preview-bar flex items-center justify-between gap-2 px-3 py-2 sm:px-2 sm:py-1.5 md:px-4 md:py-2 2xl:px-6 2xl:py-3">
      <span class="rs-fit-chip" class:rs-fit-bad={!fit.fits}>
        {fit.fits ? "Fits on one page" : `${fit.overLines} line(s) over one page`}
      </span>
      <button type="button" class="rs-btn rs-btn-primary" on:click={savePdf}>
        <Printer size={16} aria-hidden="true" /> Save PDF
      </button>
    </div>
    <ResumePreview {template} {model} colors={state.colors} {graph} offstage={pageOffstage} bind:page />
  </section>

  {#if notice}
    <p class="rs-notice" role="status">{notice}</p>
  {/if}
</div>
