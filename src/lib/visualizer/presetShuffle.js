/** Presets retired from both bundled packs and previously saved lists. */
export const RETIRED = new Set([
  "amandio c - feeling well 3",
  "suksma - water cooled red uranium vs dotes - freeenergynow.net",
  "flexi - alien canvas",
  "martin - orbit trap playground",
]);

const COUNTS_KEY = "milkdrop_views_v1";

/** Seed the first visit with the old recent list. Older plays are unknown. */
export function readViews(recent) {
  const views = Object.create(null);
  try {
    const saved = JSON.parse(localStorage.getItem(COUNTS_KEY));
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      for (const name of Object.keys(saved)) {
        const count = saved[name];
        if (!RETIRED.has(name) && Number.isSafeInteger(count) && count > 0) views[name] = count;
      }
      return views;
    }
  } catch {
    // Storage can be disabled or malformed.
  }
  for (const name of recent) views[name] = 1;
  return views;
}

/** Both the player and lyric video editor contribute to the local tally. */
export function recordView(views, name) {
  views[name] = (views[name] || 0) + 1;
  try {
    localStorage.setItem(COUNTS_KEY, JSON.stringify(views));
  } catch {
    // Keep balancing in memory if storage is unavailable.
  }
}

/** Draw uniformly among the least played eligible presets. */
export function pickPreset(names, views) {
  let minimum = Infinity;
  const choices = [];
  for (const name of names) {
    const count = views[name] || 0;
    if (count > minimum) continue;
    if (count < minimum) {
      choices.length = 0;
      minimum = count;
    }
    choices.push(name);
  }
  return choices[Math.floor(Math.random() * choices.length)];
}
