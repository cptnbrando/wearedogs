/**
 * Builds the message to paste into an AI chat: rules, the job post, how much
 * room each paragraph has on the page, and the resume itself. The reply is
 * pasted back and read with splitBoxes() in resumeFormat.js.
 */
import { joinBoxes } from "./resumeFormat.js";

const PROMPT_RULES = `Tailor my one-page resume to the job post below.

Rules:
- Reply with the whole resume in exactly the same plain-text format, inside one code block, keeping the three "=== NAME ===" marker lines.
- Keep every employer, place, title, date, school, degree and link exactly as written. Never invent jobs, dates, degrees or numbers.
- Keep the "Org | Place | Title | Dates" lines and the "# Heading" lines unchanged.
- Rewrite each job paragraph and the "Label: items" skill lines so the job post's must-have and preferred keywords appear where they are true for me, most important first.
- Each keyword should appear at least twice: once in a job paragraph and once in the skills.
- Stay within the character limits below. The page holds exactly this much text; going over pushes the resume onto a second page.
- Plain text only: no bold, no bullets, no markdown inside the code block.`;

const OVER_NOTE = (lines) => `\nThe page is already ${lines} line(s) too long: cut at least that much while rewriting.`;

/**
 * @param {{profile: string, experience: string, sidebar: string}} texts
 * @param {string} jobPost
 * @param {{items: {label: string, capacity: number}[], overLines: number}} fit - from measureFit()
 * @returns {string}
 */
export function buildTailorPrompt(texts, jobPost, fit) {
  const limits = fit.items.map((item) => `- ${item.label}: at most ${item.capacity} characters`).join("\n");
  const post = jobPost.trim() || "(No job post given: tighten the wording and keep the strongest keywords.)";
  return [
    PROMPT_RULES,
    "",
    "Character limits:",
    limits,
    fit.overLines ? OVER_NOTE(fit.overLines) : "",
    "",
    "JOB POST:",
    '"""',
    post,
    '"""',
    "",
    "MY RESUME:",
    "```",
    joinBoxes(texts),
    "```",
  ].join("\n");
}

/** Lines of "Question: answer" from the Apply box, for tap-to-copy rows. */
export function parseAnswers(text) {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const at = line.indexOf(":");
      if (at < 1) return null;
      return { question: line.slice(0, at).trim(), answer: line.slice(at + 1).trim() };
    })
    .filter(Boolean);
}
