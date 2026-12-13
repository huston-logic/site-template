// Looks (build 8, L1): a few ready-made style combinations (brand color, accent color and the three fonts) the owner can try in one tap.
// Deterministic, no AI. Import-free apart from src/brand and ./judge.ts, so the Worker, the build, the demo and the tests share it.
import { failingPairs, type Palette } from "../brand/contrast-pairs.ts";
import { roleFailures } from "../brand/derive.ts";
import { CURATED_FONTS, FONT_ROLES, type FontRole } from "../brand/fonts.ts";
import { withColor } from "./judge.ts";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export const LOOK_PAIRINGS: { id: string; name: string; display: string; body: string; accent: string }[] = [
  { id: "clean", name: "Clean", display: "outfit", body: "inter", accent: "newsreader" },
  { id: "classic", name: "Classic", display: "fraunces", body: "source-sans-3", accent: "fraunces" },
  { id: "friendly", name: "Friendly", display: "plus-jakarta-sans", body: "nunito-sans", accent: "lora" },
  { id: "modern", name: "Modern", display: "sora", body: "work-sans", accent: "playfair-display" },
  { id: "bookish", name: "Bookish", display: "manrope", body: "lora", accent: "newsreader" },
  { id: "simple", name: "Simple", display: "dm-sans", body: "figtree", accent: "newsreader" },
];

export interface LookView {
  id: string;
  name: string;
  colors: { brand: string; accent: string };
  fonts: Record<FontRole, string>;
  fontNames: Record<FontRole, string>;
  palette: Palette;
}

// The Style screen names swatches the same way (script.ts COLOR_WORDS and guessWord); a color with no name is named by its hue.
const COLOR_WORDS: Record<string, string> = { "#1e4fa3": "blue", "#1f6b3a": "forest green", "#0f766e": "teal", "#6d28d9": "violet", "#be123c": "crimson", "#334155": "slate", "#9a3412": "rust", "#f5e663": "pale yellow", "#b91c1c": "red", "#a21caf": "magenta", "#1d4ed8": "bright blue", "#166534": "green", "#7c2d12": "brown", "#fb923c": "light orange" };

function guessWord(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const tone = l < 0.3 ? "dark " : l > 0.75 ? "light " : "";
  if (d < 0.08) return l < 0.15 ? "black" : l > 0.9 ? "white" : `${tone}gray`;
  let h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  const name = h < 15 || h >= 345 ? "red" : h < 40 ? "orange" : h < 70 ? "yellow" : h < 160 ? "green" : h < 195 ? "teal" : h < 255 ? "blue" : h < 290 ? "violet" : "pink";
  return tone + name;
}

/** A color's plain word ("forest green"), never its hex. */
export function lookColorWord(hex: string): string {
  const h = String(hex).toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(h)) return h;
  return COLOR_WORDS[h] ?? guessWord(h);
}

const fontLabel = (role: FontRole, id: string): string | null => CURATED_FONTS[role].find((font) => font.id === id)?.label ?? null;

function fontNamesOf(fonts: Record<FontRole, string>): Record<FontRole, string> | null {
  const out = {} as Record<FontRole, string>;
  for (const role of FONT_ROLES) {
    const label = fontLabel(role, fonts[role]);
    if (label === null) return null;
    out[role] = label;
  }
  return out;
}

/** The look the draft is in now: "Your look now". Font ids that are not on the curated list are shown as they are. */
export function lookNow(palette: Palette, fonts: Record<FontRole, string>): LookView {
  const fontNames = {} as Record<FontRole, string>;
  for (const role of FONT_ROLES) fontNames[role] = fontLabel(role, fonts[role]) ?? fonts[role];
  return { id: "now", name: "Your look now", colors: { brand: palette.green.toLowerCase(), accent: palette.rust.toLowerCase() }, fonts: { display: fonts.display, body: fonts.body, accent: fonts.accent }, fontNames, palette };
}

const approvedList = (brandFile: unknown, role: "brand" | "accent"): string[] => {
  const approved = isRecord(brandFile) && isRecord(brandFile.approved) ? brandFile.approved[role] : null;
  return Array.isArray(approved) ? approved.filter((v): v is string => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v)) : [];
};

const unique = (values: string[]): string[] => [...new Set(values.map((v) => v.toLowerCase()))];

/**
 * Up to `max` looks other than `now`, each judged on the whole palette the operations would make from `live`
 * (brand, then accent): no contrast pair fails, and neither role's own check fails. Never throws.
 */
export function looksFor(live: Palette, brandFile: unknown, now: LookView, max = 4): LookView[] {
  const brands = unique([live.green, ...approvedList(brandFile, "brand")]);
  const accents = unique([live.rust, ...approvedList(brandFile, "accent")]);
  const combos: { brand: string; accent: string; palette: Palette }[] = [];
  for (const brand of brands) {
    for (const accent of accents) {
      try {
        if (roleFailures(live, "brand", brand).length > 0 || roleFailures(live, "accent", accent).length > 0) continue;
        const palette = withColor(withColor(live, "brand", brand), "accent", accent);
        if (failingPairs(palette).length === 0) combos.push({ brand, accent, palette });
      } catch {
        // a value that is not a color is never offered
      }
    }
  }
  // Colors that differ from now come first (a new brand color, then only a new accent), now's own colors last.
  const rank = (c: { brand: string; accent: string }) => (c.brand !== now.colors.brand ? 0 : c.accent !== now.colors.accent ? 1 : 2);
  const ordered = combos.map((combo, index) => ({ combo, index })).sort((a, b) => rank(a.combo) - rank(b.combo) || a.index - b.index).map((item) => item.combo);
  if (ordered.length === 0) return [];
  const out: LookView[] = [];
  let turn = 0;
  for (const pairing of LOOK_PAIRINGS) {
    if (out.length >= max) break;
    const fonts = { display: pairing.display, body: pairing.body, accent: pairing.accent };
    const fontNames = fontNamesOf(fonts);
    if (fontNames === null) continue;
    if (FONT_ROLES.every((role) => fonts[role] === now.fonts[role])) continue;
    const combo = ordered[turn % ordered.length];
    turn += 1;
    out.push({ id: `${pairing.id}:${combo.brand}:${combo.accent}`, name: `${pairing.name} in ${lookColorWord(combo.brand)}`, colors: { brand: combo.brand, accent: combo.accent }, fonts, fontNames, palette: combo.palette });
  }
  return out;
}
