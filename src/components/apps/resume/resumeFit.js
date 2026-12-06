/**
 * Checks the drawn page against one sheet of paper and says where it doesn't fit.
 *
 * A template marks what it wants checked:
 *   data-fit-column="Main column"  a column with a fixed height; its first child holds the content
 *   data-fit="City of Tulsa"       a paragraph whose lines are counted
 *   data-fit-max="5"               that paragraph's most lines before it is called long
 *   data-fit-single="Job line"     a line that should never wrap
 * Heights use offsetHeight, which ignores the preview's scale transform.
 */

const LONG_PARAGRAPH_LINES = 5;
// A last line filled less than this much is a few words costing a whole line
const WIDOW_FILL = 0.3;
const LINE_TOP_TOLERANCE_PX = 2;

/** @typedef {{kind: "overflow"|"long"|"widow"|"wrap", label: string, message: string}} FitWarning */
/** @typedef {{label: string, lines: number, chars: number, capacity: number}} FitItem */

/** Visual lines of an element's text: their count and how full the last one is. */
function lineShape(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  const rects = Array.prototype.filter.call(range.getClientRects(), (rect) => rect.width > 0);
  const box = el.getBoundingClientRect();
  if (!rects.length || !box.width) return { lines: 0, lastFill: 0 };
  const lastTop = rects[rects.length - 1].top;
  const tops = [];
  rects.forEach((rect) => {
    if (!tops.some((top) => Math.abs(top - rect.top) < LINE_TOP_TOLERANCE_PX)) tops.push(rect.top);
  });
  const lastRight = rects
    .filter((rect) => Math.abs(rect.top - lastTop) < LINE_TOP_TOLERANCE_PX)
    .reduce((right, rect) => Math.max(right, rect.right), box.left);
  return { lines: tops.length, lastFill: (lastRight - box.left) / box.width };
}

/** "1 line" / "3 lines" */
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * @param {HTMLElement} page - the template's page element
 * @returns {{fits: boolean, overLines: number, warnings: FitWarning[], items: FitItem[]}}
 */
export function measureFit(page) {
  /** @type {FitWarning[]} */
  const warnings = [];
  /** @type {FitItem[]} */
  const items = [];
  let overLines = 0;

  page.querySelectorAll("[data-fit-column]").forEach((column) => {
    const content = column.firstElementChild;
    if (!content) return;
    const lineHeight = parseFloat(getComputedStyle(column).lineHeight) || 15;
    const over = content.offsetHeight - column.clientHeight;
    if (over <= 1) return;
    const lines = Math.ceil(over / lineHeight);
    overLines = Math.max(overLines, lines);
    const label = column.getAttribute("data-fit-column");
    warnings.push({ kind: "overflow", label, message: `${label} runs ${plural(lines, "line")} past the page. Cut that much or the page needs a second sheet.` });
  });

  page.querySelectorAll("[data-fit-single]").forEach((el) => {
    const shape = lineShape(el);
    if (shape.lines <= 1) return;
    const label = el.getAttribute("data-fit-single");
    warnings.push({ kind: "wrap", label, message: `${label}: the job line wraps onto ${plural(shape.lines, "line")}. Shorten the title or place.` });
  });

  page.querySelectorAll("[data-fit]").forEach((el) => {
    const label = el.getAttribute("data-fit");
    const chars = (el.textContent || "").trim().length;
    const shape = lineShape(el);
    if (!shape.lines) return;
    const perLine = chars / Math.max(0.5, shape.lines - 1 + shape.lastFill);
    items.push({ label, lines: shape.lines, chars, capacity: Math.floor(perLine * shape.lines) });
    const max = Number(el.getAttribute("data-fit-max")) || LONG_PARAGRAPH_LINES;
    if (shape.lines > max) {
      warnings.push({ kind: "long", label, message: `${label} is ${plural(shape.lines, "line")} long; keep it to ${max}.` });
    }
    if (shape.lines > 1 && shape.lastFill < WIDOW_FILL) {
      const save = Math.max(1, Math.ceil(shape.lastFill * perLine));
      warnings.push({ kind: "widow", label, message: `${label}: the last line holds only a few words. Cut about ${plural(save, "character")} to save a line.` });
    }
  });

  return { fits: overLines === 0, overLines, warnings, items };
}
