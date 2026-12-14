// The owner's notes in the build: out/_owner/notes/index.html and out/_owner/notes/<month>.html, made from
// src/content/owner-notes/*.json, only while the editor is on (the Worker serves them to the signed-in owner at /owner/notes).
// A site with no saved note, or with the editor off, gets no folder at all. The pages carry no script.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderNotesList, renderOwnerNote } from "./render.mjs";

const NOTES_DIR = fileURLToPath(new URL("../../src/content/owner-notes/", import.meta.url));
const MONTH_FILE = /^(\d{4}-(?:0[1-9]|1[0-2]))\.json$/;

/** Returns the months written (newest first), or an empty list when nothing was written. `notesDir` is for tests. */
export function writeOwnerNotes(outDir, siteConfig, notesDir = NOTES_DIR) {
  if (siteConfig?.editor?.enabled !== true || !existsSync(notesDir)) return [];
  const theme = siteConfig.editor.pageColors;
  const months = [];
  for (const name of readdirSync(notesDir).sort()) {
    const match = MONTH_FILE.exec(name);
    if (!match) continue;
    let data;
    try {
      data = JSON.parse(readFileSync(join(notesDir, name), "utf8"));
    } catch {
      continue;
    }
    if (data?.month !== match[1]) continue;
    const folder = join(outDir, "_owner", "notes");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, `${match[1]}.html`), renderOwnerNote(data, { theme, back: "/owner/notes" }));
    months.push(match[1]);
  }
  if (months.length === 0) return [];
  writeFileSync(join(outDir, "_owner", "notes", "index.html"), renderNotesList(months, { theme }));
  return months.sort().reverse();
}
