// The one color judge (build 6 D8, build 7 E3): a color judged against a palette the way the brand operation would judge it.
// Import-free apart from src/brand, so scripts/brand-judge.mjs can bundle it (with those files) into the demo's script.
import { deriveFromBrand, nearestPassing, roleFailures, type Role } from "../brand/derive.ts";
import type { Palette } from "../brand/contrast-pairs.ts";

/** What the operation does to the palette for a brand or accent color (applyBrandOp): the brand re-derives its companions, the accent is `rust`. */
export function withColor(palette: Palette, role: Role, value: string): Palette {
  return role === "brand" ? deriveFromBrand(palette, value) : { ...palette, rust: value.toLowerCase() };
}

export interface Swatch {
  value: string;
  ok: boolean;
  /** The whole palette this color would give (only when ok). */
  palette?: Palette;
  /** Why it is refused, in the owner's words (only when not ok). */
  reason?: string;
  /** The nearest shade that stays readable, when there is one (only when not ok). */
  nearest?: string;
}

/** What was judged before, by palette, role and color: the answer depends on nothing else, and every request asks for the same sixteen swatches. */
const judged = new Map<string, Swatch>();
const MOST_KEPT = 200;

/** One swatch judged against the site's palette, as the operation would judge it. Each color is worked out once per palette. */
export function judgeSwatch(palette: Palette, role: Role, value: string): Swatch {
  const key = JSON.stringify([role, value, palette]);
  let swatch = judged.get(key);
  if (swatch === undefined) {
    if (judged.size >= MOST_KEPT) judged.clear();
    swatch = judgeOnce(palette, role, value);
    judged.set(key, swatch);
  }
  // A copy, so a caller that changes its answer never changes the next one's.
  return { ...swatch, ...(swatch.palette === undefined ? {} : { palette: { ...swatch.palette } }) };
}

function judgeOnce(palette: Palette, role: Role, value: string): Swatch {
  if (roleFailures(palette, role, value).length === 0) return { value, ok: true, palette: withColor(palette, role, value) };
  const nearest = nearestPassing(palette, role, value);
  return { value, ok: false, reason: `That color is too hard to read on this site.${nearest === null ? "" : ` Try ${nearest}.`}`, ...(nearest === null ? {} : { nearest }) };
}
