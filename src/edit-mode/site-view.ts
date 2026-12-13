// What Edit mode's Page and Style screens read about the whole site (build 6, D3 and D8): the list of live pages and the brand
// as the owner sees it. Shared by the Worker's state answer and the build's try-it files, so both judge a color with the same
// functions the operation uses (`roleFailures`, `deriveFromBrand`, `nearestPassing`). Import-free apart from src/brand.
import { CURATED_FONTS, FONT_ROLES, FONT_VARS, type FontRole } from "../brand/fonts.ts";
import { deriveFromBrand, nearestPassing, roleFailures, type Role } from "../brand/derive.ts";
import type { Palette } from "../brand/contrast-pairs.ts";
import { ACCENT_SWATCHES, BRAND_SWATCHES } from "./brand-swatches.ts";
import { LOGO_ALT_MAX, LOGO_MAX_RATIO, LOGO_MIN_HEIGHT, LOGO_MIN_WIDTH, LOGO_TIPS, LOGO_WORDS } from "./logo-rules.ts";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export interface PageEntry {
  path: string;
  /** The menu label when the page has a menu entry, else its title. */
  name: string;
  title: string;
  description: string;
  menuLabel: string | null;
}

/** Every live page, pages with a menu entry first by menu order, then the rest by path. Anything that is not a live page file is skipped. */
export function listPages(pages: Iterable<unknown>): PageEntry[] {
  const found: { entry: PageEntry; order: number | null }[] = [];
  for (const page of pages) {
    if (!isRecord(page) || page.status !== "live" || typeof page.path !== "string") continue;
    const title = typeof page.title === "string" ? page.title : "";
    const description = typeof page.description === "string" ? page.description : "";
    const menu = isRecord(page.menu) && typeof page.menu.label === "string" && page.menu.label !== "" ? page.menu : null;
    const order = menu !== null && typeof menu.order === "number" ? menu.order : menu !== null ? 0 : null;
    const menuLabel = menu === null ? null : String(menu.label);
    // The home page's search title is a sentence for search results, not a name; it is "Home" unless the menu names it.
    const name = menuLabel ?? (page.path === "/" ? "Home" : title);
    found.push({ entry: { path: page.path, name, title, description, menuLabel }, order });
  }
  found.sort((a, b) => {
    if ((a.entry.path === "/") !== (b.entry.path === "/")) return a.entry.path === "/" ? -1 : 1;
    if (a.order !== null && b.order !== null && a.order !== b.order) return a.order - b.order;
    if ((a.order === null) !== (b.order === null)) return a.order === null ? 1 : -1;
    return a.entry.path < b.entry.path ? -1 : a.entry.path > b.entry.path ? 1 : 0;
  });
  return found.map((item) => item.entry);
}

/** What the operation does to the palette for a brand or accent color (applyBrandOp): the brand re-derives its companions, the accent is `rust`. */
export function withColor(palette: Palette, role: Role, value: string): Palette {
  return role === "brand" ? deriveFromBrand(palette, value) : { ...palette, rust: value.toLowerCase() };
}

export type FontOptions = Record<FontRole, { id: string; name: string; file: string }[]>;

/** The editor-only font files (build 7, E2): one per curated font and role, under /_edit-fonts/ in a build that carries Edit mode or try-it. */
export function fontOptions(): FontOptions {
  const out = {} as FontOptions;
  for (const role of FONT_ROLES) out[role] = CURATED_FONTS[role].map((font) => ({ id: font.id, name: font.label, file: `/_edit-fonts/${role}-${font.id}.woff2` }));
  return out;
}

export { FONT_VARS };

/** The most a photo upload may weigh when the build does not say (the template's `uploads.maxPhotoBytes`). */
export const DEFAULT_PHOTO_BYTES = 20_000_000;

export interface LogoRulesState {
  minWidth: number;
  minHeight: number;
  maxRatio: number;
  altMax: number;
  photoBytes: number;
  tips: string[];
  words: typeof LOGO_WORDS;
}

/** The logo rules the Style screen shows and the browser checks, as the state answer and the demo's brand file carry them. */
export const logoRulesState = (photoBytes: number): LogoRulesState => ({
  minWidth: LOGO_MIN_WIDTH,
  minHeight: LOGO_MIN_HEIGHT,
  maxRatio: LOGO_MAX_RATIO,
  altMax: LOGO_ALT_MAX,
  photoBytes,
  tips: LOGO_TIPS,
  words: LOGO_WORDS,
});

/** The logo as the sheet shows it: its file and its description, or null when the site has none. */
export function logoOf(brand: unknown): { src: string; alt: string } | null {
  const logo = isRecord(brand) ? brand.logo : null;
  return isRecord(logo) && typeof logo.src === "string" && typeof logo.alt === "string" ? { src: logo.src, alt: logo.alt } : null;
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

/** One swatch judged against the site's palette, as the operation would judge it. */
export function judgeSwatch(palette: Palette, role: Role, value: string): Swatch {
  if (roleFailures(palette, role, value).length === 0) return { value, ok: true, palette: withColor(palette, role, value) };
  const nearest = nearestPassing(palette, role, value);
  return { value, ok: false, reason: `That color is too hard to read on this site.${nearest === null ? "" : ` Try ${nearest}.`}`, ...(nearest === null ? {} : { nearest }) };
}

const hexList = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

/** The approved colors of a role: the published color first, then the brand file's `approved` list, no repeats, each judged against `palette`. */
export function approvedSwatches(brandFile: unknown, palette: Palette, role: Role): Swatch[] {
  const approved = isRecord(brandFile) && isRecord(brandFile.approved) ? hexList(brandFile.approved[role]) : [];
  const published = role === "brand" ? palette.green : palette.rust;
  const seen = new Set<string>();
  const out: Swatch[] = [];
  for (const value of [published, ...approved]) {
    const hex = value.toLowerCase();
    if (seen.has(hex)) continue;
    seen.add(hex);
    out.push(judgeSwatch(palette, role, hex));
  }
  return out;
}

/** The fixed swatches that are not already approved, judged against `palette`. */
export function otherSwatches(brandFile: unknown, palette: Palette, role: Role): Swatch[] {
  const approved = new Set(approvedSwatches(brandFile, palette, role).map((swatch) => swatch.value));
  return (role === "brand" ? BRAND_SWATCHES : ACCENT_SWATCHES).filter((value) => !approved.has(value)).map((value) => judgeSwatch(palette, role, value));
}
