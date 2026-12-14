import { ARRIVE } from "@/motion/arrive-flag";
import { HERO_ENTRANCE } from "@/motion/hero-flag";
import { PRESS } from "@/motion/press-flag";

// What a block adds for the optional motion layer (docs/TEMPLATE.md, "H. Motion options"). With an option off each helper
// returns nothing at all, so the page's markup is exactly what it was without the layer.

/** A part of the first block's top (eyebrow 0, heading 1, intro 2, actions 3) that rises in on load. */
export function heroStep(step: 0 | 1 | 2 | 3): { "data-hero-step"?: number } {
  return HERO_ENTRANCE ? { "data-hero-step": step } : {};
}

/** A part of a block that fades or rises into view the first time it shows; `step` (1 to 8) staggers neighbours. */
export function arrive(style: "fade" | "rise", step?: number): { "data-arrive"?: string; "data-arrive-step"?: number } {
  if (!ARRIVE) return {};
  return step === undefined ? { "data-arrive": style } : { "data-arrive": style, "data-arrive-step": Math.min(Math.max(Math.round(step), 1), 8) };
}

/** A class (with its leading space) for something tappable that presses in on :active; empty with the option off. */
export const pressClass = PRESS ? " hl-press" : "";

/** A class (with its leading space) for a card that lifts on hover and focus-within; empty with the option off. */
export const liftClass = PRESS ? " hl-hover-lift" : "";
