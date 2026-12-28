// `npm run snapshot:site`: writes tests/site-snapshot/, a copy of the files the site's owner can change as they are now. The editor's
// browser specs run on it (scripts/test-a11y.mjs), so an owner's change cannot break them. A client site has one; run this again after a
// port or any change to the content by a developer, never after an owner's. The template has none: its content is the developer's own.
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { siteConfig } from "../site.config.ts";
import { GENERATED_BRAND_FILES } from "../src/brand/generated.ts";
import { REGISTRY_PATH } from "../src/forms/registry.ts";
import { OWNER_WRITABLE_DIRS, OWNER_WRITABLE_FILES } from "../src/settings/owner-writable.ts";
import { siteFilesOf } from "./site-copy.mjs";

export const SNAPSHOT_DIR = "tests/site-snapshot";

/**
 * What a snapshot holds and replaces: the settings files and the whole folders of pages, items and forms (the contact form comes along). Left
 * out: the palette, the fonts and the list of forms, which `npm run sync:config` writes in the copy from the snapshot's own brand and forms
 * (with a fixed brand they are the site's code and stay as they are), and uploads, which are only ever added under names of their own.
 */
export const SNAPSHOT_PLACES = [...OWNER_WRITABLE_DIRS.filter((dir) => dir.startsWith("src/content/")).map((dir) => dir.slice(0, -1)), ...OWNER_WRITABLE_FILES.filter((path) => !GENERATED_BRAND_FILES.includes(path) && path !== REGISTRY_PATH)];

/** Whether a path from the root is a file a snapshot holds. */
export const inSnapshot = (path) => path.endsWith(".json") && SNAPSHOT_PLACES.some((place) => path === place || path.startsWith(`${place}/`));

/** The files a snapshot of `root` holds. */
export const snapshotFiles = (root) => siteFilesOf(root).filter(inSnapshot);

/** Whether the site at `root` keeps a snapshot. */
export const hasSnapshot = (root) => existsSync(join(root, SNAPSHOT_DIR)) && readdirSync(join(root, SNAPSHOT_DIR)).length > 0;

/** Writes the snapshot of `root` into `target`, over an older one. Answers how many files. */
export function writeSnapshot(root, target = join(root, SNAPSHOT_DIR)) {
  const files = snapshotFiles(root);
  rmSync(target, { recursive: true, force: true });
  for (const path of files) {
    mkdirSync(dirname(join(target, path)), { recursive: true });
    copyFileSync(join(root, path), join(target, path));
  }
  return files.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (siteConfig.domain.url === "https://example.com") {
    console.error("This is the template: its content is not an owner's, so it keeps no snapshot.");
    process.exitCode = 1;
  } else console.log(`${SNAPSHOT_DIR}: ${writeSnapshot(fileURLToPath(new URL("..", import.meta.url)))} files.`);
}
