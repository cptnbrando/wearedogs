/**
 * dogsPack.js
 * The site's own MilkDrop presets: three, built round the DOGS logo, its
 * outline traced into each preset's own waves and shapes (no image is
 * loaded).
 *
 *   DOGS - Shake Off   the logo in rainbow neon, shaken off into sparks on the beat
 *   DOGS - Zoomies     a ring of the logo chasing round a tennis ball
 *   DOGS - Wet Paint   the logo drawn in neon over paint that is still running
 *
 * Kept to three on purpose: they are a signature, not a theme. Each was
 * watched through a full auto-advance (30 s) at HD against a beat.
 *
 * Same shape as a butterchurn-presets pack (getPresets), so MilkdropEngine
 * loads it as one of its PACKS, in its own chunk, only once MilkDrop is on.
 */
import shakeOff from "./shake-off.json";
import zoomies from "./zoomies.json";
import wetPaint from "./wet-paint.json";

const PRESETS = {
  "DOGS - Shake Off": shakeOff,
  "DOGS - Zoomies": zoomies,
  "DOGS - Wet Paint": wetPaint,
};

/** @returns {Record<string, object>} preset name -> Butterchurn preset */
export function getPresets() {
  return PRESETS;
}
