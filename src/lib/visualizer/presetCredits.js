/**
 * Preset credits: who made the MilkDrop presets the visualizer plays.
 *
 * A MilkDrop preset carries its makers in its name ("Flexi, martin + geiss -
 * dedicated to the sherwin maxawow"), but loosely: several makers joined by
 * commas, plus signs or underscores, mashups that name three people in a
 * sentence, and some with no maker at all. So a preset is not split apart:
 * each maker we know of (data/music/presetCredits.json, with the other
 * spellings they go by) is looked for by name in the part before the first
 * dash that has a space beside it, or in the whole name when there is none.
 *
 * Every link in that file was opened on the date it gives and names the
 * maker. Most go to archives that hold their presets, since few of these
 * people left a page of their own. A maker with no page we could be sure of
 * has none: a wrong link, or a donation page that belongs to a stranger with
 * the same nickname, is worse than no link.
 */
import CREDITS from "../../data/music/presetCredits.json";

/** What separates the makers from the title in a preset's name: a dash with a space (or underscores) beside it. */
const TITLE_BREAK = /\s-\s?|\s?-\s|_-_/;
/** Letters and digits: a maker's name has to stand on its own between anything else. */
const WORD = "a-z0-9";

/** @typedef {{ label: string, url: string }} CreditLink */
/**
 * @typedef {Object} Maker
 * @property {string} name
 * @property {string[]} also other spellings found in preset names
 * @property {string} about one line, or ""
 * @property {CreditLink[]} links pages that are theirs, or that hold their presets
 * @property {CreditLink | null} support where to give them money, when they ask for it anywhere
 * @property {number} count presets of theirs on the site when the file was made
 */

/** @param {string} text */
function escapeForPattern(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * One pattern per maker that finds any of their spellings standing alone.
 * @param {Maker} maker
 */
function patternFor(maker) {
  const spellings = [maker.name].concat(maker.also || []).map(escapeForPattern);
  return new RegExp("(^|[^" + WORD + "])(" + spellings.join("|") + ")(?=$|[^" + WORD + "])", "i");
}

/** @type {{ maker: Maker, pattern: RegExp }[]} */
const KNOWN = CREDITS.makers.map((maker) => ({ maker, pattern: patternFor(maker) }));

/**
 * The makers a preset's name gives.
 * @param {string} presetName
 * @returns {Maker[]}
 */
export function makersOf(presetName) {
  const at = presetName.search(TITLE_BREAK);
  const head = at > 0 ? presetName.slice(0, at) : presetName;
  return KNOWN.filter((known) => known.pattern.test(head)).map((known) => known.maker);
}

/**
 * The wall: every maker with how many of the given presets are theirs, the
 * most first, and how many presets name nobody we know.
 * With no names yet (the visualizer has not started), the counts are the ones
 * in the file.
 * @param {string[]} presetNames
 * @returns {{ makers: (Maker & { count: number })[], unnamed: number, total: number }}
 */
export function creditWall(presetNames) {
  if (!presetNames.length) {
    const makers = CREDITS.makers.slice().sort((a, b) => b.count - a.count);
    return { makers, unnamed: CREDITS.unnamed, total: CREDITS.total };
  }
  const counts = new Map(CREDITS.makers.map((maker) => [maker.name, 0]));
  let unnamed = 0;
  presetNames.forEach((name) => {
    const makers = makersOf(name);
    if (!makers.length) unnamed += 1;
    makers.forEach((maker) => counts.set(maker.name, counts.get(maker.name) + 1));
  });
  const makers = CREDITS.makers
    .map((maker) => Object.assign({}, maker, { count: counts.get(maker.name) }))
    .filter((maker) => maker.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { makers, unnamed, total: presetNames.length };
}

/** The software the presets run on, and the day the links were checked. */
export const CREDIT_SOFTWARE = CREDITS.software;
export const CREDITS_CHECKED = CREDITS.checked;
