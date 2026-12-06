/**
 * lyricDraw.js
 * Draws the lyric line onto the video's canvas, the way the Lyric Video app
 * was told to show it: where on the frame, which font, how big, what colour,
 * and whether the words arrive one by one as they are sung or the whole line
 * shows at once. The canvas is what is recorded, so the words are in the video.
 *
 * The line stays inside a box of the frame (`look.box`), so a vertical video
 * keeps its words clear of what phone video apps lay over a clip: Reels and
 * TikTok put a header over the top, the name and caption over the bottom
 * quarter, and a column of buttons down the right. PHONE_APP_COVERS are those
 * places; drawPhoneGuides() shades them on the preview (never on the video).
 */

import { lineOnScreen } from "../../../lib/lyricsFormat.js";

// The type's size is a share of the frame's short side, then the chosen scale
const FONT_SHORT_SIDE_SHARE = 0.075;
const WORD_GAP_EM = 0.3;
const FONT_WEIGHT = 800;
/** How long a word takes to settle after it lands, in seconds. */
const FLASH_S = 0.32;
const FLASH_SCALE = 0.18;
const FLASH_RISE_EM = 0.18;
const SHADOW = "rgba(0, 0, 0, 0.9)";
const SHADOW_BLUR_EM = 0.45;
const OUTLINE_EM = 0.08;
const INHERIT = "inherit";
/** Half a row's height, in ems: how far its middle keeps from the box's top and bottom. */
const HALF_ROW_EM = 0.65;
export const ALIGN_LEFT = "left";
export const ALIGN_CENTER = "center";
export const ALIGN_RIGHT = "right";
/** The frame, less a small margin: where the line may go when nothing covers the video. */
export const OPEN_BOX = { left: 0.05, right: 0.95, top: 0.04, bottom: 0.96 };
/**
 * What Reels and TikTok lay over a vertical clip, as shares of the frame (measured from both apps'
 * screens, a little generous): the header, the name and caption, and the buttons down the right.
 */
export const PHONE_APP_COVERS = [
  { left: 0, right: 1, top: 0, bottom: 0.12 },
  { left: 0, right: 1, top: 0.74, bottom: 1 },
  { left: 0.83, right: 1, top: 0.36, bottom: 0.74 },
];
/** Where the line may go on a vertical video kept clear of them. Beside the buttons the row is narrower (SAFE_RIGHT_BY_BUTTONS). */
export const SAFE_BOX = { left: 0.04, right: 0.96, top: 0.12, bottom: 0.74 };
const SAFE_RIGHT_BY_BUTTONS = 0.81;
const BUTTONS_TOP = 0.36;
const GUIDE_FILL = "rgba(255, 59, 92, 0.22)";
const GUIDE_LINE = "rgba(255, 59, 92, 0.8)";
const GUIDE_LINE_SHARE = 0.003;
/** Arrival modes: each word as it is sung, or the whole line at once. */
export const MODE_WORDS = "words";
export const MODE_LINE = "line";

/**
 * @typedef {{ left: number, right: number, top: number, bottom: number }} FrameBox - shares of the frame
 * @typedef {{ y: number, fontStack: string, scale: number, color: string, mode: string, caps: boolean, shadow: boolean, align: string, box: FrameBox }} LyricLook
 *   y: where the row's middle sits, 0 (top) to 1 (bottom); fontStack: a CSS font-family ("inherit": the page's);
 *   align: the side of the box the row starts from; box: the part of the frame the row stays inside
 */

/**
 * The box a line at height `y` stays inside.
 * @param {boolean} safe - kept clear of what phone video apps lay over a vertical clip
 * @param {number} y - 0 (top) to 1 (bottom)
 * @returns {FrameBox}
 */
export function lyricBox(safe, y) {
  if (!safe) return OPEN_BOX;
  return y > BUTTONS_TOP ? { ...SAFE_BOX, right: SAFE_RIGHT_BY_BUTTONS } : SAFE_BOX;
}

/**
 * Shades the places phone video apps cover, on the preview.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 */
export function drawPhoneGuides(ctx, width, height) {
  ctx.save();
  ctx.fillStyle = GUIDE_FILL;
  ctx.strokeStyle = GUIDE_LINE;
  ctx.lineWidth = Math.max(1, Math.min(width, height) * GUIDE_LINE_SHARE);
  for (const cover of PHONE_APP_COVERS) {
    const x = cover.left * width;
    const y = cover.top * height;
    ctx.fillRect(x, y, (cover.right - cover.left) * width, (cover.bottom - cover.top) * height);
    ctx.strokeRect(x, y, (cover.right - cover.left) * width, (cover.bottom - cover.top) * height);
  }
  ctx.restore();
}

/**
 * Draws one line.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width
 * @param {number} height
 * @param {[number, string][]} words
 * @param {number} seconds - where the song is; words not sung yet are left out (MODE_WORDS)
 * @param {LyricLook} look
 * @param {boolean} whole - every word, settled (a still preview)
 */
function drawWords(ctx, width, height, words, seconds, look, whole) {
  const family = look.fontStack === INHERIT ? getComputedStyle(document.body).fontFamily : look.fontStack;
  const texts = words.map((word) => (look.caps ? word[1].toUpperCase() : word[1]));
  let size = Math.min(width, height) * FONT_SHORT_SIDE_SHARE * look.scale;
  const measure = () => {
    ctx.font = `${FONT_WEIGHT} ${size}px ${family}`;
    const widths = texts.map((text) => ctx.measureText(text).width);
    return { widths, total: widths.reduce((sum, w) => sum + w, 0) + size * WORD_GAP_EM * (texts.length - 1) };
  };
  // The row never leaves its box: a longer line shrinks to fit it
  const box = look.box;
  const room = (box.right - box.left) * width;
  let row = measure();
  if (row.total > room) {
    size *= room / row.total;
    row = measure();
  }

  ctx.save();
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.fillStyle = look.color;
  ctx.strokeStyle = SHADOW;
  ctx.lineWidth = size * OUTLINE_EM;
  if (look.shadow) {
    ctx.shadowColor = SHADOW;
    ctx.shadowBlur = size * SHADOW_BLUR_EM;
  }
  const y = Math.max(box.top * height + size * HALF_ROW_EM, Math.min(box.bottom * height - size * HALF_ROW_EM, height * look.y));
  const spare = room - row.total;
  let x = box.left * width + (look.align === ALIGN_LEFT ? 0 : look.align === ALIGN_RIGHT ? spare : spare / 2);
  texts.forEach((text, i) => {
    const middle = x + row.widths[i] / 2;
    x += row.widths[i] + size * WORD_GAP_EM;
    const lineAge = seconds - words[0][0];
    const age = whole ? FLASH_S : look.mode === MODE_LINE ? lineAge : seconds - words[i][0];
    if (age < 0) return;
    // A word lands a little big and a little low, then settles
    const settle = Math.min(1, age / FLASH_S);
    const grow = 1 + FLASH_SCALE * (1 - settle);
    ctx.save();
    ctx.globalAlpha = Math.min(1, settle * 2 + 0.2);
    ctx.translate(middle, y + size * FLASH_RISE_EM * (1 - settle));
    ctx.scale(grow, grow);
    if (look.shadow) ctx.strokeText(text, 0, 0);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  });
  ctx.restore();
}

/**
 * Draws the line that is on screen at `seconds`. With `preview` and no line
 * on screen, the next line is drawn whole, so the look can be judged while
 * the song is stopped.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} width - the frame, in canvas pixels
 * @param {number} height
 * @param {import("../../../lib/lyricsFormat.js").LyricLine[]} lines - already cut into one-row lines
 * @param {number} seconds
 * @param {LyricLook} look
 * @param {boolean} preview
 */
export function drawLyrics(ctx, width, height, lines, seconds, look, preview) {
  if (!lines || !lines.length) return;
  const index = lineOnScreen(lines, seconds);
  if (index >= 0) {
    drawWords(ctx, width, height, lines[index].w, seconds, look, false);
    return;
  }
  if (!preview) return;
  const next = lines.find((line) => line.w[0][0] >= seconds) || lines[lines.length - 1];
  drawWords(ctx, width, height, next.w, seconds, look, true);
}
