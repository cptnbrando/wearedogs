<script>
  /**
   * Classic Serif: the two-column Google Docs "Serif" resume, rebuilt to its
   * measured sizes on one 8.5 × 11 in sheet. Draws the model from
   * resumeFormat.js; marks what resumeFit.js should check with data-fit-*.
   */
  import { linkPieces } from "../resumeFormat.js";
  import ContributionGraph from "../ContributionGraph.svelte";
  import "./classicSerif.scss";

  /** @type {ReturnType<typeof import('../resumeFormat.js').parseResume>} */
  export let model;
  /** @type {Record<string, string>} accent, ink, body, link */
  export let colors;
  /** @type {import('../githubContributions.js').Calendar | null} */
  export let graph = null;
  /** The page element, bound by the app to measure and print it. */
  export let page = null;

  const GRAPH_W = 486;
  const GRAPH_H = 116;
  const MAIN_COLUMN = "Experience column";
  const SIDE_COLUMN = "Skills column";
  const JOB_MAX_LINES = 5;
</script>

<div class="rs-page rs-cs" bind:this={page} style:color={colors.body}>
  <header class="rs-cs-header">
    <h1 class="rs-cs-name" style:color={colors.ink} data-fit-single="Your name">{model.profile.name}</h1>
    <div class="rs-cs-contact">
      {#each model.profile.contact as line, index (index)}
        <p>{line}</p>
      {/each}
    </div>
  </header>

  <div class="rs-cs-body">
    <div class="rs-cs-main" data-fit-column={MAIN_COLUMN}>
      <div>
        {#each model.main as section, sectionIndex (sectionIndex)}
          <section class="rs-cs-section">
            <h2 class="rs-cs-heading" style:color={colors.accent}>{section.heading}</h2>
            {#each section.jobs as job, jobIndex (jobIndex)}
              <div class="rs-cs-job">
                {#if job.org || job.title}
                  <!-- One line on purpose: line breaks here would print as extra spaces -->
                  <p class="rs-cs-jobline" style:color={colors.ink} data-fit-single={job.org || job.title}>{#if job.org}<b>{job.org}{job.place ? "," : ""}</b>{/if}{#if job.place}{" " + job.place}{/if}{#if job.title}{job.org ? " — " : ""}<i>{job.title}</i>{/if}</p>
                {/if}
                {#if job.dates}<p class="rs-cs-dates">{job.dates}</p>{/if}
                {#if job.body}
                  <p class="rs-cs-para" data-fit={job.org || job.title || section.heading} data-fit-max={JOB_MAX_LINES}>
                    {#each linkPieces(job.body) as piece, pieceIndex (pieceIndex)}
                      {#if piece.href}<a href={piece.href} style:color={colors.link}>{piece.text}</a>{:else}{piece.text}{/if}
                    {/each}
                  </p>
                {/if}
              </div>
            {/each}
          </section>
        {/each}
      </div>
    </div>

    <div class="rs-cs-side" data-fit-column={SIDE_COLUMN}>
      <div>
        {#each model.side as section, sectionIndex (sectionIndex)}
          <section class="rs-cs-section">
            {#if section.heading}<h2 class="rs-cs-heading" style:color={colors.accent}>{section.heading}</h2>{/if}
            {#each section.blocks as block, blockIndex (blockIndex)}
              <div class="rs-cs-block">
                {#each block as line, lineIndex (lineIndex)}
                  {#if line.kind === "skill"}
                    <p data-fit="{section.heading}: {line.label}">{line.label} - {line.text}</p>
                  {:else if line.kind === "entry"}
                    <p class="rs-cs-entry"><b>{line.bold}</b>, {line.rest}</p>
                  {:else}
                    <p>{line.text}</p>
                  {/if}
                {/each}
              </div>
            {/each}
          </section>
        {/each}
      </div>
    </div>
  </div>

  {#if model.profile.github}
    <div class="rs-cs-graph">
      <ContributionGraph calendar={graph} width={GRAPH_W} height={GRAPH_H} />
    </div>
  {/if}

  <footer class="rs-cs-footer">
    <div>
      {#each model.profile.footerLeft as url, index (index)}
        <p><a href={url} style:color={colors.link}>{url}</a></p>
      {/each}
    </div>
    <div class="rs-cs-footer-right">
      {#each model.profile.footerRight as url, index (index)}
        <p><a href={url} style:color={colors.link}>{url}</a></p>
      {/each}
    </div>
  </footer>
</div>
