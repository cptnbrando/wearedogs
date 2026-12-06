<script>
  /**
   * A GitHub contribution calendar drawn as SVG, in GitHub's dark look. Vector,
   * so it stays sharp in the PDF. Takes a calendar from githubContributions.js.
   */
  import "./contributionGraph.scss";

  /** @type {import('./githubContributions.js').Calendar | null} */
  export let calendar = null;
  export let width = 486;
  export let height = 116;

  const PAD = 10;
  const LABEL_W = 22;
  const TITLE_Y = 17;
  const MONTH_Y = 32;
  const GRID_TOP = 37;
  const DAYS = 7;
  const CELL_RATIO = 0.82;
  const LEGEND_LEVELS = [0, 1, 2, 3, 4];
  const LEGEND_CELL = 7;
  const LEGEND_STEP = 9;
  // Room kept right of the legend squares for the word "More"
  const LEGEND_MORE_W = 22;
  const DAY_LABELS = [{ row: 1, text: "Mon" }, { row: 3, text: "Wed" }, { row: 5, text: "Fri" }];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  // A month label needs this many weeks of room before the next one
  const MONTH_MIN_WEEKS = 3;
  const NUMBER_FORMAT = typeof Intl !== "undefined" ? new Intl.NumberFormat("en-US") : null;

  $: weeks = calendar ? calendar.weeks : [];
  $: pitch = (width - PAD * 2 - LABEL_W) / Math.max(weeks.length, 1);
  $: cell = pitch * CELL_RATIO;
  $: gridBottom = GRID_TOP + pitch * DAYS;
  $: legendY = Math.min(height - PAD, gridBottom + 14);
  $: total = calendar ? (NUMBER_FORMAT ? NUMBER_FORMAT.format(calendar.total) : String(calendar.total)) : "";
  $: months = monthLabels(weeks);

  /** Where each month's name goes: over the first week that starts in it. */
  function monthLabels(list) {
    const labels = [];
    let lastMonth = -1;
    let lastIndex = -MONTH_MIN_WEEKS;
    list.forEach((week, index) => {
      const first = week.find(Boolean);
      if (!first) return;
      const month = Number(first.date.slice(5, 7)) - 1;
      if (month === lastMonth) return;
      lastMonth = month;
      if (index - lastIndex < MONTH_MIN_WEEKS) return;
      lastIndex = index;
      labels.push({ index, text: MONTHS[month] });
    });
    return labels;
  }
</script>

<svg class="rs-gh" viewBox="0 0 {width} {height}" {width} {height} role="img" aria-label="{total} GitHub contributions in the last year">
  <rect class="rs-gh-frame" x="0.5" y="0.5" width={width - 1} height={height - 1} rx="6" ry="6" />
  {#if calendar}
    <text class="rs-gh-title" x={PAD} y={TITLE_Y}>{total} contributions in the last year</text>
    <text class="rs-gh-dim" x={width - PAD} y={TITLE_Y} text-anchor="end">github.com/{calendar.user}</text>
    {#each months as month (month.index)}
      <text class="rs-gh-dim" x={PAD + LABEL_W + month.index * pitch} y={MONTH_Y}>{month.text}</text>
    {/each}
    {#each DAY_LABELS as day (day.row)}
      <text class="rs-gh-dim" x={PAD} y={GRID_TOP + day.row * pitch + cell - 1}>{day.text}</text>
    {/each}
    {#each weeks as week, column (column)}
      {#each week as day, row (row)}
        {#if day}
          <rect class="rs-gh-l{day.level}" x={PAD + LABEL_W + column * pitch} y={GRID_TOP + row * pitch} width={cell} height={cell} rx="1.5" ry="1.5" />
        {/if}
      {/each}
    {/each}
    <text class="rs-gh-dim" x={width - PAD - LEGEND_MORE_W - LEGEND_LEVELS.length * LEGEND_STEP - 4} y={legendY} text-anchor="end">Less</text>
    {#each LEGEND_LEVELS as level (level)}
      <rect class="rs-gh-l{level}" x={width - PAD - LEGEND_MORE_W - (LEGEND_LEVELS.length - level) * LEGEND_STEP} y={legendY - LEGEND_CELL + 1} width={LEGEND_CELL} height={LEGEND_CELL} rx="1.5" ry="1.5" />
    {/each}
    <text class="rs-gh-dim" x={width - PAD} y={legendY} text-anchor="end">More</text>
  {/if}
</svg>
