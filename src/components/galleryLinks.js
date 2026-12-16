/**
 * galleryLinks.js
 * Where the app gallery's links lead and what they say, for the slide on show (AppGallery.svelte).
 * A slide speaks for itself where it has its own values and falls back to its app's.
 */

/** @typedef {import("../data/appGallery.js").GalleryApp} GalleryApp */
/** @typedef {import("../data/appGallery.js").GallerySlide} GallerySlide */
/** @typedef {import("../data/appGallery.js").GalleryTarget} GalleryTarget */

const TOOLBOX = { panel: "toolbox" };
const OPEN_PREFIX = "Open ";
const SAMPLE_LABEL = "demo capture · sample data";
const ADDRESS_EDGES = /^https:\/\/|\/$/g;

/**
 * @param {GalleryApp} app
 * @param {GallerySlide} slide
 * @returns {{
 *   tryHref: string, tryLabel: string, tryTarget: GalleryTarget | null,
 *   visitHref: string, visitLabel: string, visitTarget: GalleryTarget | null,
 *   status: string, captureLabel: string
 * }} A target opens in place over the page; null means the link leaves in a new tab.
 */
export function slideLinks(app, slide) {
  const { open } = slide;
  const url = slide.url || app.url;
  const urlLabel = slide.url ? "" : app.urlLabel;
  const tryHref = open ? (open.app ? `/apps/${open.app}` : `/${open.panel}`) : slide.demo || app.demo;
  return {
    tryHref,
    tryLabel: open ? OPEN_PREFIX + slide.title : slide.demoLabel || app.demoLabel,
    tryTarget: open || null,
    visitHref: url,
    visitLabel: urlLabel || url.replace(ADDRESS_EDGES, ""),
    visitTarget: open ? TOOLBOX : null,
    status: slide.status || app.status,
    captureLabel: slide.captureLabel || app.captureLabel || SAMPLE_LABEL,
  };
}

/**
 * Every different row of links an app can show, so the layout can keep room for the longest one.
 * @param {GalleryApp} app
 */
export function linkRows(app) {
  const seen = {};
  return app.slides.map((slide) => slideLinks(app, slide)).filter(({ tryLabel, visitLabel, status }) => {
    const row = [tryLabel, visitLabel, status].join("|");
    if (seen[row]) return false;
    seen[row] = true;
    return true;
  });
}
