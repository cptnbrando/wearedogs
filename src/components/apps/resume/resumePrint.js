/**
 * Prints the page through the browser's own dialog, where "Save as PDF" makes
 * a real PDF: selectable text that screening software can read, exact fonts.
 *
 * The page is copied out of the app into a bare root on <body>, and print CSS
 * hides everything else, so the panel, its blur and the scaled preview never
 * reach the paper. The @page rule only exists while printing, so the rest of
 * the site prints as it always has.
 */

const PRINT_ROOT_ID = "rs-print-root";
const PRINT_STYLE_ID = "rs-print-style";
const PRINT_CSS = `
@page { size: 8.5in 11in; margin: 0; }
#${PRINT_ROOT_ID} { display: none; }
@media print {
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; height: auto !important; min-height: 0 !important; overflow: visible !important; }
  body > *:not(#${PRINT_ROOT_ID}) { display: none !important; }
  #${PRINT_ROOT_ID} { display: block !important; width: 8.5in; height: 11in; overflow: hidden; }
}`;
const FONT_LINK_ID = "rs-fonts";
// The original document's fonts, as Google Docs exports them
const FONT_URL = "https://fonts.googleapis.com/css2?family=Merriweather:ital,wght@0,400;0,700;1,400&family=Open+Sans:wght@400;700&display=swap";
const RESUME_TITLE_SUFFIX = " Resume";

/** Load the template fonts once per visit. */
export function ensureFonts() {
  if (document.getElementById(FONT_LINK_ID)) return;
  const link = document.createElement("link");
  link.id = FONT_LINK_ID;
  link.rel = "stylesheet";
  link.href = FONT_URL;
  document.head.appendChild(link);
}

/** Resolves once web fonts have loaded, where the browser can tell. */
export function fontsReady() {
  return document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
}

function cleanUp(title) {
  [PRINT_ROOT_ID, PRINT_STYLE_ID].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.parentNode.removeChild(el);
  });
  document.title = title;
}

/**
 * @param {HTMLElement} page - the drawn page
 * @param {string} name - becomes the suggested PDF file name
 */
export async function printPage(page, name) {
  await fontsReady();
  const oldTitle = document.title;
  cleanUp(oldTitle); // A print cancelled without afterprint can leave the last copy behind
  const style = document.createElement("style");
  style.id = PRINT_STYLE_ID;
  style.textContent = PRINT_CSS;
  const root = document.createElement("div");
  root.id = PRINT_ROOT_ID;
  root.appendChild(page.cloneNode(true));
  document.head.appendChild(style);
  document.body.appendChild(root);
  if (name) document.title = name + RESUME_TITLE_SUFFIX;
  const done = () => {
    window.removeEventListener("afterprint", done);
    cleanUp(oldTitle);
  };
  window.addEventListener("afterprint", done);
  window.print();
}
