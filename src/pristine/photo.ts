// What can be said about a photo from its size alone (Edit mode build 12, spec 7.3 and 8.3): how far to scale it before it is
// uploaded, and whether it is too small for the place it goes in. Pure numbers and import-free apart from types, so the editor,
// the demo (scripts/brand-judge.mjs) and the tests share it.
import type { ImageShape } from "../blocks/schema.ts";

/** The size to scale a photo to so its long side is `longest`, or null when it is small enough already. */
export function scaleFor(width: number, height: number, longest = 2000): { width: number; height: number } | null {
  const long = Math.max(width, height);
  if (!(long > longest)) return null;
  const by = longest / long;
  return { width: Math.max(1, Math.round(width * by)), height: Math.max(1, Math.round(height * by)) };
}

/** True when the part of the photo that fills the slot has fewer pixels than the slot's size on the page, so it would look blurry. */
export function tooSmall(photo: { width: number; height: number }, slot: { width: number; height: number }): boolean {
  if (!(slot.width > 0 && slot.height > 0)) return false;
  // Half a pixel is a slot measured in parts of one, not a small photo.
  const shown = Math.min(photo.width, photo.height * (slot.width / slot.height));
  return shown < slot.width - 0.5;
}

/** A shape as width over height: "3:2" is 1.5. */
export function shapeRatio(shape: ImageShape): number {
  const [wide, tall] = shape.split(":").map(Number);
  return wide / tall;
}

/** The screens a photo's place is measured for: phones, tablets both ways round, and computers. */
const SCREENS = [390, 430, 768, 820, 1024, 1180, 1280, 1440, 1920];

/**
 * The widest a photo is drawn on any of those screens, in pixels, from its `sizes` text ("(min-width: 1024px) 700px, 100vw"); 0 when the
 * text says nothing this reads.
 */
export function widestShown(sizes: string): number {
  const rules = sizes.split(",").flatMap((text) => {
    const found = /^\s*(?:\((min|max)-width:\s*(\d+)px\)\s*)?(\d+(?:\.\d+)?)(px|vw)\s*$/.exec(text);
    return found ? [{ from: found[1] === "min" ? Number(found[2]) : 0, to: found[1] === "max" ? Number(found[2]) : Infinity, size: Number(found[3]), unit: found[4] }] : [];
  });
  return SCREENS.reduce((most, screen) => {
    const rule = rules.find((one) => screen >= one.from && screen <= one.to);
    return rule ? Math.max(most, rule.unit === "px" ? rule.size : (screen * rule.size) / 100) : most;
  }, 0);
}
