// `npm run check:snapshot`: while only a developer can change a client site's content (the editor is off), tests/site-snapshot/ must be that
// content, or the editor's browser specs walk the old pages, forms and prices with nothing saying so (scripts/test-a11y.mjs). With the
// editor on, or on an owner's own change, the two may differ and nothing is compared. No git and no network: it reads the folders.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { siteConfig } from "../site.config.ts";
import { siteFilesOf } from "./site-copy.mjs";
import { hasSnapshot, inSnapshot, SNAPSHOT_DIR, SNAPSHOT_PLACES } from "./site-snapshot.mjs";

const NAMED = 20;

/** The content files a snapshot of `root` should hold, read from the folders themselves. */
function liveFiles(root) {
  return SNAPSHOT_PLACES.flatMap((place) => {
    const full = join(root, place);
    if (!existsSync(full)) return [];
    if (!statSync(full).isDirectory()) return [place];
    return readdirSync(full, { recursive: true }).map((name) => `${place}/${name.replaceAll("\\", "/")}`);
  }).filter(inSnapshot);
}

/** `{ ok, message }` for the site at `root`: whether its snapshot may stand, and why. */
export function checkSnapshot({ root, env, editorOn }) {
  const pass = (why) => ({ ok: true, message: `check:snapshot: ${why}` });
  if (!hasSnapshot(root)) return pass(`no ${SNAPSHOT_DIR}/, so there is nothing to compare.`);
  if (editorOn) return pass("the editor is on, so an owner may have changed the content since the snapshot.");
  if ((env.GITHUB_HEAD_REF ?? "").startsWith("change/")) return pass("an owner's change branch, so the content may differ from the snapshot.");
  if (env.BUSY_OWNER_COPY === "1") return pass("the busy owner's copy, so the content may differ from the snapshot.");

  const snapshot = join(root, SNAPSHOT_DIR);
  const held = new Set(siteFilesOf(snapshot, { withoutGit: true }));
  const live = new Set(liveFiles(root));
  const differences = [...new Set([...held, ...live])].sort().flatMap((path) => {
    if (!held.has(path)) return [`missing from the snapshot: ${path}`];
    if (!live.has(path)) return [`no longer in the content: ${path}`];
    return readFileSync(join(snapshot, path)).equals(readFileSync(join(root, path))) ? [] : [`changed: ${path}`];
  });
  if (differences.length === 0) return pass(`${SNAPSHOT_DIR}/ is the content.`);
  const more = differences.length > NAMED ? [`and ${differences.length - NAMED} more`] : [];
  const lines = [...differences.slice(0, NAMED), ...more].map((line) => `  - ${line}`);
  return { ok: false, message: [`check:snapshot: ${SNAPSHOT_DIR}/ is not the content:`, ...lines, "Run npm run snapshot:site in this change, then look at what the editor's browser specs see now."].join("\n") };
}

/** checkSnapshot on this repository as it is, for the command and for src/content/snapshot-fresh.test.ts. */
export const checkThisSite = () => checkSnapshot({ root: fileURLToPath(new URL("..", import.meta.url)), env: process.env, editorOn: siteConfig.editor.enabled === true });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { ok, message } = checkThisSite();
  (ok ? console.log : console.error)(message);
  if (!ok) process.exitCode = 1;
}
