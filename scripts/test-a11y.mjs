// `npm run test:a11y`: the browser suite. Takes every argument Playwright's own `test` command takes, and PW_PORT, PW_CHROME, PW_NO_CAP
// and PW_TRACE (playwright.config.ts); exits as Playwright does.
//
// Without a snapshot (the template), it is plain `playwright test`. Where the site keeps one (tests/site-snapshot/, written by
// `npm run snapshot:site`), the suite runs in two parts: the site specs (tests/a11y/groups.ts) on the real build in ./out, and every other
// spec in a copy of the site with the snapshot laid over the content, built first. The editor's specs then see the same pages in the
// browser, on disk and in the fake GitHub, and none of it is anything the owner can change (docs/PROCESS.md rule 21).
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SNAPSHOT_DIR, SNAPSHOT_PLACES } from "./site-snapshot.mjs";
import { cleanEnv, copyFolder, makeCopy } from "./site-copy.mjs";

const repo = fileURLToPath(new URL("..", import.meta.url));
/** Arguments that never choose which tests run, so both parts surely have some. With any other, each part is asked first. */
const CHOOSES_NOTHING = /^--(?:shard|trace|repeat-each|workers|retries|timeout|global-timeout|reporter|output|max-failures|fully-parallel|forbid-only|quiet|headed)(?:=|$)/;

export const hasSnapshot = (root) => existsSync(join(root, SNAPSHOT_DIR)) && readdirSync(join(root, SNAPSHOT_DIR)).length > 0;

/** Whether the arguments may leave one of the parts with no tests at all, which Playwright calls an error. A value written apart (`--trace off`) belongs to the argument before it. */
export function choosesTests(args) {
  return args.some((arg, at) => {
    if (CHOOSES_NOTHING.test(arg)) return false;
    const before = args[at - 1];
    return !(before !== undefined && CHOOSES_NOTHING.test(before) && !before.includes("=") && !arg.startsWith("-"));
  });
}

/** The arguments with a path in the repo turned into the same path in the copy. */
export const argsIn = (args, from, to) => args.map((arg) => (arg.startsWith(from) ? join(to, arg.slice(from.length)) : arg));

/** The arguments without the shard: what is asked is whether a part has any test, in whichever shard. */
export const withoutShard = (args) => args.filter((arg, at) => !arg.startsWith("--shard=") && arg !== "--shard" && args[at - 1] !== "--shard");

const playwright = (cwd, args, env, stdio = "inherit") => spawnSync("npx", ["--no-install", "playwright", "test", ...args], { cwd, env, stdio, encoding: "utf8" }).status ?? 1;

/**
 * Runs the two parts in turn and answers the exit code: the first that is not 0. `run(cwd, args, env)` runs Playwright there, `list` says
 * whether a part has any of the tests asked for, `snapshotCopy` makes and builds the copy. With no test in either part the site part runs
 * all the same, so Playwright itself says there is none.
 */
export function runParts({ root, args, env, run, list, snapshotCopy }) {
  const reports = join(root, "playwright-report");
  const site = { cwd: root, args, env: { ...env, A11Y_GROUP: "site", A11Y_REPORTS: join(reports, "site") } };
  const editor = { args, env: { ...env, A11Y_GROUP: "editor", A11Y_REPORTS: join(reports, "snapshot") } };
  const picky = choosesTests(args);
  const wantsSite = !picky || list(root, withoutShard(args), site.env);
  const wantsEditor = !picky || list(root, withoutShard(args), editor.env);
  const codes = [];
  if (wantsSite || !wantsEditor) codes.push(run(site.cwd, site.args, site.env));
  if (wantsEditor) {
    const copy = snapshotCopy();
    if (copy === null) codes.push(1);
    else codes.push(run(copy, argsIn(args, root, copy), editor.env));
  }
  return codes.find((code) => code !== 0) ?? 0;
}

/** A built copy of the site with the snapshot over its content, or null when it did not build. */
function snapshotCopy(folder, env) {
  makeCopy({ from: repo, to: folder, overlay: join(repo, SNAPSHOT_DIR), cleared: SNAPSHOT_PLACES });
  for (const script of ["sync:config", "build"]) {
    const done = spawnSync("npm", ["run", script], { cwd: folder, env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (done.status === 0) continue;
    console.error(`The copy of the site with the snapshot (${SNAPSHOT_DIR}) failed \`npm run ${script}\`. A change to the code may need a new one: npm run snapshot:site\n${done.stdout}${done.stderr}`);
    return null;
  }
  return folder;
}

function main(args) {
  // A11Y_GROUP names one part by hand (`A11Y_GROUP=site npm run test:a11y`): it runs on the build that is there.
  if (!hasSnapshot(repo) || process.env.A11Y_GROUP) return playwright(repo, args, process.env);
  const env = cleanEnv();
  const folder = copyFolder("site-snapshot");
  try {
    rmSync(join(repo, "playwright-report"), { recursive: true, force: true });
    return runParts({ root: repo, args, env, run: playwright, list: (cwd, asked, given) => playwright(cwd, ["--list", ...asked], given, "ignore") === 0, snapshotCopy: () => snapshotCopy(folder, env) });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
