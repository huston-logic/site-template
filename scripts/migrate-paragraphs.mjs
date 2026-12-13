// Moves a site's page files to the paragraphs shape of Edit mode build 10: in a "prose" or "photo-text" block,
// "paragraphs": ["one", "two"] becomes "paragraphs": [{ "text": "one" }, { "text": "two" }]. Safe to run twice (a paragraph that is
// already an object is left alone). Usage: node scripts/migrate-paragraphs.mjs [pages folder]  (default src/content/pages).
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const TYPES = new Set(["prose", "photo-text"]);

/** The page object with plain-text paragraphs turned into { text } objects; `changed` counts the blocks it moved. */
export function migratePage(page) {
  let changed = 0;
  if (page === null || typeof page !== "object" || !Array.isArray(page.blocks)) return { page, changed };
  for (const block of page.blocks) {
    if (block === null || typeof block !== "object" || !TYPES.has(block.type)) continue;
    const list = block.content?.paragraphs;
    if (!Array.isArray(list) || !list.some((entry) => typeof entry === "string")) continue;
    block.content.paragraphs = list.map((entry) => (typeof entry === "string" ? { text: entry } : entry));
    changed += 1;
  }
  return { page, changed };
}

/** Rewrites every page file in `dir`; returns the file names it changed. Prints nothing itself. */
export function migrateFolder(dir) {
  const done = [];
  for (const name of readdirSync(dir).filter((file) => file.endsWith(".json")).sort()) {
    const path = join(dir, name);
    const text = readFileSync(path, "utf8");
    const { page, changed } = migratePage(JSON.parse(text));
    if (changed === 0) continue;
    writeFileSync(path, `${JSON.stringify(page, null, 2)}\n`);
    done.push({ file: name, blocks: changed });
  }
  return done;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const dir = process.argv[2] ?? "src/content/pages";
  const done = migrateFolder(dir);
  if (done.length === 0) process.stdout.write(`Nothing to change in ${dir}: every paragraph is already an object.\n`);
  for (const entry of done) process.stdout.write(`${entry.file}: ${entry.blocks} block${entry.blocks === 1 ? "" : "s"} moved to { "text": ... } paragraphs\n`);
}
