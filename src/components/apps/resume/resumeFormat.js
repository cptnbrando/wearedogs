/**
 * The resume's plain-text format: three boxes of text a person (or an AI chat)
 * can edit, parsed into the model a template draws.
 *
 * PROFILE    "Key: value" lines: Name, Contact, Footer left, Footer right, GitHub.
 * EXPERIENCE "# Heading" starts a section; each block (lines between blank lines)
 *            opens with "Org | Place | Title | Dates" and the rest is its paragraph.
 * SIDEBAR    "# Heading" starts a section; "Label: items" lines are skill groups,
 *            "Bold | rest" lines are entries (a school and its year), others plain.
 *
 * All three travel together between "=== NAME ===" markers, so one copy and one
 * paste round-trips the whole resume through a chat.
 */

export const BOX_PROFILE = "profile";
export const BOX_EXPERIENCE = "experience";
export const BOX_SIDEBAR = "sidebar";
export const BOXES = [BOX_PROFILE, BOX_EXPERIENCE, BOX_SIDEBAR];

// ANSWERS only appears in .txt backups (ResumeLookTab.svelte), never in the AI message
const MARKER_RE = /^===\s*(PROFILE|EXPERIENCE|SIDEBAR|ANSWERS)\s*===\s*$/i;
const KEY_LINE_RE = /^([A-Za-z][A-Za-z ]{0,30}):\s*(.*)$/;
// A skill label: short, no slashes (so "https://…" is never read as one)
const SKILL_LINE_RE = /^([^:/|]{1,40}):\s+(.+)$/;
const HEADING_RE = /^#\s+(.+)$/;
const FIELD_SEP = "|";
const FENCE_RE = /```[a-z]*\n?([\s\S]*?)```/i;
const URL_RE = /(https?:\/\/[^\s,;)]+)/g;
const DEFAULT_MAIN_HEADING = "Experience";

const PROFILE_KEYS = {
  name: "name",
  contact: "contact",
  "footer left": "footerLeft",
  "footer right": "footerRight",
  github: "github",
};

/** Split text into blocks of consecutive non-blank, trimmed lines. */
function toBlocks(text) {
  const blocks = [];
  let current = [];
  text.split(/\r?\n/).forEach((raw) => {
    const line = raw.trim();
    if (line) return current.push(line);
    if (current.length) blocks.push(current);
    current = [];
  });
  if (current.length) blocks.push(current);
  return blocks;
}

/**
 * @param {string} text
 * @returns {{name: string, contact: string[], footerLeft: string[], footerRight: string[], github: string}}
 */
export function parseProfile(text) {
  const profile = { name: "", contact: [], footerLeft: [], footerRight: [], github: "" };
  text.split(/\r?\n/).forEach((raw) => {
    const match = raw.trim().match(KEY_LINE_RE);
    if (!match) return;
    const field = PROFILE_KEYS[match[1].trim().toLowerCase()];
    const value = match[2].trim();
    if (!field || !value) return;
    if (Array.isArray(profile[field])) return profile[field].push(value);
    profile[field] = field === "github" ? value.replace(/^@/, "").replace(/^https?:\/\/github\.com\//i, "").replace(/\/.*$/, "") : value;
  });
  return profile;
}

/**
 * @typedef {{org: string, place: string, title: string, dates: string, body: string}} Job
 * @typedef {{heading: string, jobs: Job[]}} MainSection
 */

/**
 * @param {string} text
 * @returns {MainSection[]}
 */
export function parseExperience(text) {
  /** @type {MainSection[]} */
  const sections = [];
  let section = null;
  const ensureSection = (heading) => {
    section = { heading, jobs: [] };
    sections.push(section);
  };
  toBlocks(text).forEach((lines) => {
    let rest = lines;
    const heading = rest[0].match(HEADING_RE);
    if (heading) {
      ensureSection(heading[1].trim());
      rest = rest.slice(1);
    }
    if (!rest.length) return;
    if (!section) ensureSection(DEFAULT_MAIN_HEADING);
    const head = rest[0].split(FIELD_SEP).map((part) => part.trim());
    const hasHeader = head.length > 1;
    const [org = "", place = "", title = "", dates = ""] = hasHeader
      ? head.length === 3 ? [head[0], "", head[1], head[2]] : head
      : [];
    section.jobs.push({ org, place, title, dates, body: (hasHeader ? rest.slice(1) : rest).join(" ") });
  });
  return sections;
}

/**
 * @typedef {{kind: "skill", label: string, text: string} | {kind: "entry", bold: string, rest: string} | {kind: "text", text: string}} SideLine
 * @typedef {{heading: string, blocks: SideLine[][]}} SideSection
 */

/** @returns {SideLine} */
function toSideLine(line) {
  const skill = line.match(SKILL_LINE_RE);
  if (skill) return { kind: "skill", label: skill[1].trim(), text: skill[2].trim() };
  const at = line.indexOf(FIELD_SEP);
  if (at > 0) return { kind: "entry", bold: line.slice(0, at).trim(), rest: line.slice(at + 1).trim() };
  return { kind: "text", text: line };
}

/**
 * @param {string} text
 * @returns {SideSection[]}
 */
export function parseSidebar(text) {
  /** @type {SideSection[]} */
  const sections = [];
  let section = null;
  toBlocks(text).forEach((lines) => {
    let rest = lines;
    const heading = rest[0].match(HEADING_RE);
    if (heading) {
      section = { heading: heading[1].trim(), blocks: [] };
      sections.push(section);
      rest = rest.slice(1);
    }
    if (!rest.length) return;
    if (!section) {
      section = { heading: "", blocks: [] };
      sections.push(section);
    }
    // Every skill group is its own block; other lines stay together
    let block = [];
    rest.map(toSideLine).forEach((line) => {
      if (line.kind !== "skill") return block.push(line);
      if (block.length) section.blocks.push(block);
      section.blocks.push([line]);
      block = [];
    });
    if (block.length) section.blocks.push(block);
  });
  return sections;
}

/**
 * Parse all three boxes into the model every template draws.
 * @param {{profile: string, experience: string, sidebar: string}} texts
 */
export function parseResume(texts) {
  return {
    profile: parseProfile(texts.profile),
    main: parseExperience(texts.experience),
    side: parseSidebar(texts.sidebar),
  };
}

/**
 * Cut text into plain and link pieces, for paragraphs that mention URLs.
 * @param {string} text
 * @returns {{text: string, href?: string}[]}
 */
export function linkPieces(text) {
  return text.split(URL_RE).filter(Boolean).map((piece) => (/^https?:\/\//.test(piece) ? { text: piece, href: piece } : { text: piece }));
}

/** All three boxes as one document with section markers. */
export function joinBoxes(texts) {
  return BOXES.map((box) => `=== ${box.toUpperCase()} ===\n${texts[box].trim()}`).join("\n\n");
}

/**
 * Read a pasted document (often an AI reply) back into boxes. Only the boxes it
 * names are returned, so a reply that rewrites EXPERIENCE alone leaves the rest.
 * @param {string} pasted
 * @returns {Partial<Record<string, string>>}
 */
export function splitBoxes(pasted) {
  const fenced = pasted.match(FENCE_RE);
  const text = fenced && MARKER_RE.test(fenced[1].trim().split("\n")[0]) ? fenced[1] : pasted;
  const found = {};
  let box = null;
  let lines = [];
  const flush = () => {
    if (box) found[box] = lines.join("\n").trim();
  };
  text.split(/\r?\n/).forEach((line) => {
    const marker = line.trim().replace(/^\*+|\*+$/g, "").match(MARKER_RE);
    if (!marker) return lines.push(line.replace(/```\w*/g, ""));
    flush();
    box = marker[1].toLowerCase();
    lines = [];
  });
  flush();
  return found;
}
