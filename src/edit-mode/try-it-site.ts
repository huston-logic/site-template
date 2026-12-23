// The two files try-it mode reads about the whole site (build 6, D8): <out>/_try-it/site.json (the live pages, for the Page screen)
// and <out>/_try-it/brand.json (the brand and its judged swatches, for the Style screen). Import-free apart from the shared
// views, so scripts/finish-build.mjs and the tests use them.
import type { Palette } from "../brand/contrast-pairs.ts";
import type { FontRole } from "../brand/fonts.ts";
import type { QuickJob } from "./capabilities.ts";
import { shownAt, type ShownAt } from "./shows-where.ts";
import { looksFor, lookNow, type LookView } from "./looks.ts";
import { FONT_VARS, DEFAULT_PHOTO_BYTES, approvedSwatches, fontOptions, listPages, logoOf, logoRulesState, otherSwatches, type FontOptions, type LogoRulesState, type PageEntry, type Swatch } from "./site-view.ts";

export interface TrySiteFile {
  pages: PageEntry[];
  /** Quick changes: the jobs this site can do, in the order to show them (what the Worker's state answer carries). */
  jobs: QuickJob[];
  /** The first page that shows each type of section, for where a change shows (shows-where.ts). */
  shows: ShownAt;
}

export interface TryBrandFile {
  fixed: boolean;
  colors: { brand: string; accent: string };
  palette: Palette;
  fonts: Record<FontRole, string>;
  fontOptions: FontOptions;
  fontVars: Record<FontRole, string>;
  logo: { src: string; alt: string } | null;
  logoRules: LogoRulesState;
  approved: { brand: Swatch[]; accent: Swatch[] };
  swatches: { brand: Swatch[]; accent: Swatch[] };
  /** The looks offered against the published palette (build 8); none on a fixed brand. */
  looks: LookView[];
}

export function tryItSite(pages: Iterable<unknown>, jobs: QuickJob[] = [], registry: Parameters<typeof shownAt>[1] = []): TrySiteFile {
  const files = [...pages];
  const listed = listPages(files);
  const sections = listed.map(({ path }) => {
    const file = files.find((page) => typeof page === "object" && page !== null && "path" in page && page.path === path) as { blocks?: unknown } | undefined;
    const blocks: unknown[] = Array.isArray(file?.blocks) ? file.blocks : [];
    return { path, sections: blocks.flatMap((block, index) => (typeof block === "object" && block !== null && "type" in block && typeof block.type === "string" && !("hidden" in block && block.hidden === true) ? [{ type: block.type, key: String(index) }] : [])) };
  });
  return { pages: listed, jobs, shows: shownAt(sections, registry) };
}

/** The brand file for a brand.json, or null when that file does not hold a palette and fonts. */
export function tryItBrand(brand: unknown, fixed: boolean, photoBytes: number = DEFAULT_PHOTO_BYTES): TryBrandFile | null {
  if (typeof brand !== "object" || brand === null) return null;
  const { colors, fonts } = brand as { colors?: Palette; fonts?: Record<FontRole, string> };
  if (!colors || !fonts) return null;
  return {
    fixed,
    colors: { brand: colors.green, accent: colors.rust },
    palette: colors,
    fonts: { display: fonts.display, body: fonts.body, accent: fonts.accent },
    fontOptions: fontOptions(),
    fontVars: FONT_VARS,
    logo: logoOf(brand),
    logoRules: logoRulesState(photoBytes),
    approved: { brand: approvedSwatches(brand, colors, "brand"), accent: approvedSwatches(brand, colors, "accent") },
    swatches: { brand: otherSwatches(brand, colors, "brand"), accent: otherSwatches(brand, colors, "accent") },
    looks: fixed ? [] : looksFor(colors, brand, lookNow(colors, fonts), 5),
  };
}
