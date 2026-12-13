// The two files try-it mode reads about the whole site (build 6, D8): <out>/_try-it/site.json (the live pages, for the Page screen)
// and <out>/_try-it/brand.json (the brand and its judged swatches, for the Style screen). Import-free apart from the shared
// views, so scripts/finish-build.mjs and the tests use them.
import type { Palette } from "../brand/contrast-pairs.ts";
import type { FontRole } from "../brand/fonts.ts";
import { ACCENT_SWATCHES, BRAND_SWATCHES } from "./brand-swatches.ts";
import { fontOptions, judgeSwatch, listPages, logoOf, type FontOptions, type PageEntry, type Swatch } from "./site-view.ts";

export interface TrySiteFile {
  pages: PageEntry[];
}

export interface TryBrandFile {
  fixed: boolean;
  colors: { brand: string; accent: string };
  palette: Palette;
  fonts: Record<FontRole, string>;
  fontOptions: FontOptions;
  logo: { src: string; alt: string } | null;
  swatches: { brand: Swatch[]; accent: Swatch[] };
}

export const tryItSite = (pages: Iterable<unknown>): TrySiteFile => ({ pages: listPages(pages) });

/** The brand file for a brand.json, or null when that file does not hold a palette and fonts. */
export function tryItBrand(brand: unknown, fixed: boolean): TryBrandFile | null {
  if (typeof brand !== "object" || brand === null) return null;
  const { colors, fonts } = brand as { colors?: Palette; fonts?: Record<FontRole, string> };
  if (!colors || !fonts) return null;
  return {
    fixed,
    colors: { brand: colors.green, accent: colors.rust },
    palette: colors,
    fonts: { display: fonts.display, body: fonts.body, accent: fonts.accent },
    fontOptions: fontOptions(),
    logo: logoOf(brand),
    swatches: { brand: BRAND_SWATCHES.map((value) => judgeSwatch(colors, "brand", value)), accent: ACCENT_SWATCHES.map((value) => judgeSwatch(colors, "accent", value)) },
  };
}
