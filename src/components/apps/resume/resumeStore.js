/**
 * Keeps the resume on this device only (localStorage): no account, no server.
 * Also writes and reads the whole resume as a .txt backup.
 */
import { SAMPLE_PROFILE, SAMPLE_EXPERIENCE, SAMPLE_SIDEBAR, SAMPLE_ANSWERS, DEFAULT_COLORS } from "./resumeDefaults.js";
import { DEFAULT_TEMPLATE_ID } from "./resumeTemplates.js";

const STORAGE_KEY = "dogs-resume-v1";
const SAVE_DELAY_MS = 400;
const BACKUP_TYPE = "text/plain;charset=utf-8";
const BACKUP_SUFFIX = " resume.txt";
const FALLBACK_FILE_NAME = "resume";

/**
 * @typedef {object} ResumeState
 * @property {string} profile
 * @property {string} experience
 * @property {string} sidebar
 * @property {string} answers
 * @property {string} jobPost
 * @property {Record<string, string>} colors
 * @property {string} template
 */

/** @returns {ResumeState} */
export function freshState() {
  return {
    profile: SAMPLE_PROFILE,
    experience: SAMPLE_EXPERIENCE,
    sidebar: SAMPLE_SIDEBAR,
    answers: SAMPLE_ANSWERS,
    jobPost: "",
    colors: { ...DEFAULT_COLORS },
    template: DEFAULT_TEMPLATE_ID,
  };
}

/** @returns {ResumeState} */
export function loadState() {
  const fresh = freshState();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (!saved || typeof saved !== "object") return fresh;
    return { ...fresh, ...saved, colors: { ...fresh.colors, ...(saved.colors || {}) } };
  } catch (err) {
    return fresh; // Private mode or a damaged entry: start from the sample
  }
}

let saveTimer = null;

/** Save shortly after the last change, so typing doesn't write on every key. */
export function saveSoon(state) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // Storage full or blocked: the page keeps working, it just won't remember
    }
  }, SAVE_DELAY_MS);
}

/**
 * Hand the viewer a .txt of the given text.
 * @param {string} text
 * @param {string} name - the resume's name, for the file name
 */
export function downloadBackup(text, name) {
  const blob = new Blob([text], { type: BACKUP_TYPE });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = (name || FALLBACK_FILE_NAME) + BACKUP_SUFFIX;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(link.href), SAVE_DELAY_MS);
}

/**
 * Read a picked text file.
 * @param {File} file
 * @returns {Promise<string>}
 */
export function readTextFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}
