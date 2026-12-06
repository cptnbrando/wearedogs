/**
 * The page designs a resume can be drawn with. The text never belongs to a
 * template: every one draws the same parsed model, so swapping is instant.
 * A new design is one Svelte component taking { model, colors, graph } plus an
 * entry here.
 */
import ClassicSerif from "./templates/ClassicSerif.svelte";

export const DEFAULT_TEMPLATE_ID = "classic-serif";

export const TEMPLATES = [
  {
    id: DEFAULT_TEMPLATE_ID,
    label: "Classic Serif",
    note: "Merriweather and Open Sans, two columns, letter size.",
    component: ClassicSerif,
  },
];

/** @param {string} id */
export function templateById(id) {
  return TEMPLATES.find((template) => template.id === id) || TEMPLATES[0];
}
