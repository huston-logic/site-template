// Writes the in-site handoff guide: <outDir>/_owner/guide/index.html, print.js and the screenshots from
// src/content/handoff-shots/ (docs/superpowers/specs/2026-12-13-owner-home-guide-and-note-design.md, B5). Only a site with the
// editor on calls it; the Worker serves the folder to the signed-in owner at /owner/guide/ and to nobody else.
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderGuide } from "../../src/handoff/guide.ts";
import { gatherGuideData, shotsIn } from "./guide-data.mjs";
import { PRINT_JS } from "./print-js.mjs";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
export const SHOTS_DIR = "src/content/handoff-shots";

/** Returns the names of the screenshots copied. `root` is for tests. */
export function writeOwnerGuide(outDir, siteConfig, root = REPO) {
  const target = join(outDir, "_owner", "guide");
  mkdirSync(target, { recursive: true });
  const names = shotsIn(join(root, SHOTS_DIR));
  for (const name of names) copyFileSync(join(root, SHOTS_DIR, `${name}.jpg`), join(target, `${name}.jpg`));
  const data = gatherGuideData({ root, siteConfig, shots: names, target: "site" });
  const shots = Object.fromEntries(names.map((name) => [name, `/owner/guide/${name}.jpg`]));
  writeFileSync(join(target, "index.html"), renderGuide(data, { shots, printScript: true }));
  writeFileSync(join(target, "print.js"), PRINT_JS);
  return names;
}

export const guideWritten = (outDir) => existsSync(join(outDir, "_owner", "guide", "index.html"));
