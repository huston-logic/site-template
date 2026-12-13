import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { CONTRAST_PAIRS, type ColorToken } from "./contrast-pairs.ts";

/** Tailwind color utility name to palette token. `hairline` is the guide's `line`; the glow and deep greens are decorative. */
const TOKEN: Record<string, ColorToken> = { ink: "ink", "ink-2": "ink2", silver: "silver", "silver-2": "silver2", white: "white", green: "green", tint: "tint", mint: "mint", rust: "rust" };

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(path);
    return entry.name.endsWith(".tsx") ? [path] : [];
  });
}

/** Every text color and background that one class string puts on the same element (no state or arbitrary variants; sizes are kept). */
function pairsIn(classString: string): Array<{ fg: ColorToken; bg: ColorToken }> {
  const classes = classString
    .split(/\s+/)
    .filter((c) => !/[[\]]/.test(c) && (!c.includes(":") || /^(?:sm|md|lg|xl):/.test(c)))
    .map((c) => c.replace(/^(?:sm|md|lg|xl):/, "").replace(/\/\d+$/, ""));
  const bgs = classes.filter((c) => c.startsWith("bg-")).map((c) => TOKEN[c.slice(3)]);
  const fgs = classes.filter((c) => c.startsWith("text-")).map((c) => TOKEN[c.slice(5)]);
  return bgs.flatMap((bg) => fgs.flatMap((fg) => (bg !== undefined && fg !== undefined ? [{ fg, bg }] : [])));
}

test("every text color and background a component puts together is a pair CONTRAST_PAIRS checks at 4.5", () => {
  const checked = new Set(CONTRAST_PAIRS.filter((pair) => pair.min === 4.5).map((pair) => `${pair.fg} on ${pair.bg}`));
  const missing = new Map<string, string>();
  for (const dir of ["src/components", "src/blocks", "src/site-blocks", "src/app"]) {
    for (const file of tsxFiles(join(process.cwd(), dir))) {
      for (const match of readFileSync(file, "utf8").matchAll(/(["'`])((?:(?!\1)[^\n])*?\b(?:bg|text)-[a-z][^\n]*?)\1/g)) {
        for (const { fg, bg } of pairsIn(match[2] ?? "")) if (!checked.has(`${fg} on ${bg}`)) missing.set(`${fg} on ${bg}`, file);
      }
    }
  }
  assert.deepEqual([...missing], [], "Add these pairs to CONTRAST_PAIRS (docs/PROCESS.md rule 16), or use a pair it checks.");
});
