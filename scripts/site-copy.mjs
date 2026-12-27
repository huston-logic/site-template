// The one way this repo makes a whole copy of itself to try something on: the site as it is on disk, outside the repo folder, that can be
// tested, built and scanned without touching the real one. Used by scripts/busy-owner.mjs, scripts/test-a11y.mjs and
// scripts/owner-edits.test.mjs. `node_modules` is hard-linked, not copied (each file is a second name for the same bytes: under a second,
// no space). A symlinked folder does not do: Turbopack refuses to build through one.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readlinkSync, rmSync, statSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";

/** Left out at any depth where there is no git to ask: secrets first, then history, packages and what tools write. */
const NEVER = [/^\.env(?!\.example$)/, /^\.dev\.vars/, /^secrets$/, /\.(pem|key)$/, /^\.(git|next|wrangler|open-next|lighthouseci|vercel|idea|pnp)$/, /^\.pnp\./, /^node_modules$/, /^\.DS_Store$/, /\.(log|tsbuildinfo|swp|swo)$/];
/** Left out at the root only: builds, reports and the raw source images. */
const NEVER_AT_ROOT = /^(out(-.*)?|build|coverage|test-results|playwright-report|change-report|incoming)$/;

/** The environment without git's own variables, so git works on the folder it is given even when a git hook started this. */
export const cleanEnv = (extra = {}) => ({ ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_"))), ...extra });

function walk(root, dir = "") {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = dir === "" ? entry.name : `${dir}/${entry.name}`;
    if (NEVER.some((name) => name.test(entry.name)) || (dir === "" && NEVER_AT_ROOT.test(entry.name))) return [];
    return entry.isDirectory() ? walk(root, path) : [path];
  });
}

/**
 * Every file of the site: what git tracks and what it would track, never what .gitignore leaves out. Paths from the root, with "/".
 * Only git knows for sure what is private here (.dev.vars, a key), so without its answer this stops. `withoutGit` is for a made-up folder
 * with no .git: it is walked instead, by a list of names to leave out.
 */
export function siteFilesOf(root, { withoutGit = false } = {}) {
  const hasGit = existsSync(join(root, ".git"));
  if (!hasGit && withoutGit) return walk(root);
  const asked = hasGit ? spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, env: cleanEnv(), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }) : null;
  if (asked?.status !== 0) {
    const why = asked === null ? "it has no .git folder" : asked.stderr?.trim() || asked.error?.message || `git ended with ${asked.status}`;
    throw new Error(`Git could not list the files of ${root}: ${why}. The site is copied only by git's list, because only .gitignore says which files are secret.`);
  }
  const names = [...new Set(asked.stdout.split("\0").filter(Boolean))];
  // A file deleted but not committed is still on git's list.
  return names.filter((name) => existsSync(join(root, name)) && !statSync(join(root, name)).isDirectory());
}

function put(from, to) {
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
}

/** A folder again under another name, its files hard-linked; a file is copied when it cannot be linked (another disk). `.cache` is left out: a build writes there. */
export function linkTree(from, to, link = linkSync) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (entry.name === ".cache") continue;
    const [source, target] = [join(from, entry.name), join(to, entry.name)];
    if (entry.isDirectory()) linkTree(source, target, link);
    else if (entry.isSymbolicLink()) symlinkSync(readlinkSync(source), target);
    else {
      try {
        link(source, target);
      } catch {
        copyFileSync(source, target);
      }
    }
  }
}

/**
 * Copies the site at `from` into the new folder `to` and returns it. `packages: false` leaves node_modules out. `overlay` is a folder whose
 * files go over the copy's, after `cleared` (folders and files, from the root) are taken out of it, so nothing shows through from below. `withoutGit` as in siteFilesOf.
 */
export function makeCopy({ from, to, packages = true, overlay, cleared = [], withoutGit = false }) {
  const [source, target] = [resolve(from), resolve(to)];
  if (target === source || target.startsWith(source + sep)) throw new Error(`A copy of the site goes outside it, not in ${target}.`);
  if (existsSync(target) && readdirSync(target).length > 0) throw new Error(`${target} is not empty.`);
  for (const name of siteFilesOf(source, { withoutGit })) put(join(source, name), join(target, name));
  if (overlay !== undefined) {
    for (const name of cleared) rmSync(join(target, name), { recursive: true, force: true });
    for (const name of walk(overlay)) put(join(overlay, name), join(target, name));
  }
  if (packages) linkTree(join(source, "node_modules"), join(target, "node_modules"));
  return target;
}

/** A new, empty folder for a copy, in the system's temporary folder. */
export const copyFolder = (name) => mkdtempSync(join(tmpdir(), `${name}-`));
