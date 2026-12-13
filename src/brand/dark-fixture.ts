import { COLOR_TOKENS, type Palette } from "./contrast-pairs.ts";

/**
 * A dark palette that keeps every pair in CONTRAST_PAIRS (a test checks). It is not a brand: it is the fixture that
 * /blocks/dark draws every block under, so a block that reaches for a color outside the checked pairs fails the
 * accessibility run here before a client with a dark brand finds it (docs/PROCESS.md rule 16).
 */
export const DARK_FIXTURE_PALETTE: Palette = {
  silver: "#121a1f",
  silver2: "#0b1115",
  white: "#1b262d",
  ink: "#f1f5f7",
  ink2: "#b9c4cb",
  green: "#7fb0ff",
  greenDeep: "#5b8fe0",
  greenEdge: "#3d5f8f",
  tint: "#1f2f44",
  glow: "#2a3d57",
  mint: "#2c4468",
  rust: "#ff9d7a",
  line: "#3a4650",
};

const kebab = (key: string) => key.replace(/([a-z0-9])([A-Z0-9])/g, "$1-$2").toLowerCase();

/** The fixture as `--hl-*` custom properties, for the style attribute of the wrapper that sits around the dark showcase. */
export function darkFixtureVariables(): Record<string, string> {
  return Object.fromEntries(COLOR_TOKENS.map((token) => [`--hl-${kebab(token)}`, DARK_FIXTURE_PALETTE[token]]));
}
