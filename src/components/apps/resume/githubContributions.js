/**
 * A GitHub user's contribution calendar for the last year, laid out in weeks.
 *
 * GitHub's own page sends no CORS headers, so this reads the public mirror at
 * github-contributions-api.jogruber.de, which does. It only counts what the
 * profile shows the public: private work appears once "Include private
 * contributions on my profile" is on in GitHub's settings.
 * Cached on the device for a few hours so the page doesn't ask on every visit.
 */

const API_URL = "https://github-contributions-api.jogruber.de/v4/";
const API_QUERY = "?y=last";
const CACHE_PREFIX = "dogs-resume-gh-";
const CACHE_MS = 6 * 60 * 60 * 1000;
const DAYS_PER_WEEK = 7;
const MAX_LEVEL = 4;

/**
 * @typedef {{date: string, count: number, level: number}} Day
 * @typedef {{user: string, total: number, weeks: (Day|null)[][]}} Calendar
 */

/** Group days into Sunday-first weeks; days before the first date are null. */
function toWeeks(days) {
  const weeks = [];
  if (!days.length) return weeks;
  // The date string is a calendar day: read it as UTC so time zones can't shift it
  const lead = new Date(days[0].date + "T00:00:00Z").getUTCDay();
  let week = new Array(lead).fill(null);
  days.forEach((day) => {
    week.push({ date: day.date, count: day.count, level: Math.min(MAX_LEVEL, day.level) });
    if (week.length < DAYS_PER_WEEK) return;
    weeks.push(week);
    week = [];
  });
  if (week.length) weeks.push(week);
  return weeks;
}

function readCache(user) {
  try {
    return JSON.parse(localStorage.getItem(CACHE_PREFIX + user) || "null");
  } catch (err) {
    return null;
  }
}

/**
 * @param {string} user - GitHub username
 * @returns {Promise<Calendar>}
 */
export async function loadContributions(user) {
  const cached = readCache(user);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.calendar;
  try {
    const response = await fetch(API_URL + encodeURIComponent(user) + API_QUERY);
    if (!response.ok) throw new Error("GitHub calendar answered " + response.status);
    const data = await response.json();
    const days = (data.contributions || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
    /** @type {Calendar} */
    const calendar = { user, total: data.total ? data.total.lastYear || 0 : 0, weeks: toWeeks(days) };
    try {
      localStorage.setItem(CACHE_PREFIX + user, JSON.stringify({ at: Date.now(), calendar }));
    } catch (err) {
      // No room to cache: it is fetched again next time
    }
    return calendar;
  } catch (err) {
    if (cached) return cached.calendar; // Offline or the mirror is down: last known is better than nothing
    throw err;
  }
}
