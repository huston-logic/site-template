// What Edit mode's Page and Style screens read about the whole site (build 6, D3 and D8): the list of live pages and the brand
// as the owner sees it. Shared by the Worker's state answer and the build's try-it files, so both judge a color with the same
// functions the operation uses (`roleFailures`, `deriveFromBrand`, `nearestPassing`). Import-free apart from src/brand.
import { CURATED_FONTS, FONT_ROLES, type FontRole } from "../brand/fonts.ts";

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

export type FontOptions = Record<FontRole, { id: string; name: string }[]>;

export function fontOptions(): FontOptions {
  const out = {} as FontOptions;
  for (const role of FONT_ROLES) out[role] = CURATED_FONTS[role].map((font) => ({ id: font.id, name: font.label }));
  return out;
}

/** The logo as the sheet shows it: its file and its description, or null when the site has none. */
export function logoOf(brand: unknown): { src: string; alt: string } | null {
  const logo = isRecord(brand) ? brand.logo : null;
  return isRecord(logo) && typeof logo.src === "string" && typeof logo.alt === "string" ? { src: logo.src, alt: logo.alt } : null;
}

export { judgeSwatch, withColor, type Swatch } from "./judge.ts";
