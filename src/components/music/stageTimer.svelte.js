/**
 * stageTimer: the full-screen timer button's one bit of shared state. The
 * button sits in the top row (StageTimerButton) while the setting it picks is
 * named for a moment in the deck's name slot (MilkdropControls), so the name
 * lives here where both can see it.
 */
import { presetDeck, TIMER_CHOREO, TIMER_CLOCK, TIMER_OFF } from "../../lib/visualizer/presetDeck.svelte.js";
import { AUTO_ADVANCE_MS } from "../../lib/visualizer/MilkdropEngine.js";

export const AUTO_SECONDS = AUTO_ADVANCE_MS / 1000;
/** Each timer setting by name: shown in the deck for a moment when it is picked. */
const TIMER_NAMES = {
  [TIMER_CHOREO]: "Choreographed",
  [TIMER_CLOCK]: `${AUTO_SECONDS} second timer`,
  [TIMER_OFF]: "Timer off",
};
/** How long the picked setting's name stays in the deck. */
const TIMER_NAME_MS = 1800;

/** name: the timer setting just picked, until it gives the preset's name its place back */
export const stageTimer = $state({ name: "" });
let nameTimer = null;

/** Moves the deck's timer to its next setting and names it in the deck for a moment. */
export function cycleStageTimer() {
  stageTimer.name = TIMER_NAMES[presetDeck.cycleTimer()];
  clearTimeout(nameTimer);
  nameTimer = setTimeout(() => (stageTimer.name = ""), TIMER_NAME_MS);
}
