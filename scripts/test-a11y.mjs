// `npm run test:a11y`: the browser suite. Takes every argument Playwright's own `test` command takes, and PW_PORT, PW_CHROME, PW_NO_CAP
// and PW_TRACE (playwright.config.ts); exits as Playwright does.
//
// Without a snapshot (the template), it is plain `playwright test`. Where the site keeps one (tests/site-snapshot/, written by
// `npm run snapshot:site`), the suite runs in two parts: the site specs (tests/a11y/groups.ts) on the real build in ./out, and every other
// spec in a copy of the site with the snapshot laid over the content, built first. The editor's specs then see the same pages in the
// browser, on disk and in the fake GitHub, and none of it is anything the owner can change (docs/PROCESS.md rule 21).
//
// On GitHub, for code, with four shards or more, the first two then each scan the pages of one of the busy owner's two copies (scripts/busy-owner.mjs, --stage scans); with fewer the `check` job does.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { onGitHubForCode, scansInCheck } from "./busy-owner/run.mjs";
import { hasSnapshot, SNAPSHOT_DIR, SNAPSHOT_PLACES } from "./site-snapshot.mjs";
import { cleanEnv, copyFolder, makeCopy } from "./site-copy.mjs";

const repo = fileURLToPath(new URL("..", import.meta.url));
/** Arguments that never choose which tests run, so both parts surely have some. With any other, each part is asked first. */
const CHOOSES_NOTHING = /^--(?:shard|trace|repeat-each|workers|retries|timeout|global-timeout|reporter|output|max-failures|fully-parallel|forbid-only|quiet|headed)(?:=|$)/;

export { hasSnapshot };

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

/** The `n/total` a run was asked for, or undefined. */
export function shardOf(args) {
  const at = args.indexOf("--shard");
  return at === -1 ? args.find((arg) => arg.startsWith("--shard="))?.slice("--shard=".length) : args[at + 1];
}

/**
 * How many of every so many tests each shard takes, for this number of shards (tests/a11y/shards.json: measured, not guessed). Playwright
 * gives each shard the same number of tests, and a phone's tests take longer than a computer's, so one shard ran out of the job's time
 * while another stood still. Every test still runs in exactly one shard. A number of shards the file does not name is shared evenly.
 */
export function shardEnv(args, env, weights) {
  const share = weights[shardOf(args)?.split("/")[1] ?? ""];
  return share === undefined ? env : { ...env, PWTEST_SHARD_WEIGHTS: share.join(":") };
}
const WEIGHTS = JSON.parse(readFileSync(join(repo, "tests", "a11y", "shards.json"), "utf8"));

const PLAYWRIGHT = ["--no-install", "playwright", "test"];
const playwright = (cwd, args, env) => spawnSync("npx", [...PLAYWRIGHT, ...args], { cwd, env: shardEnv(args, env, WEIGHTS), stdio: "inherit" }).status ?? 1;

/**
 * What Playwright's list says of a part: how many tests it has, or, when the list itself failed, `error` with what it printed. Playwright
 * says "Total: 0 tests" both when nothing matches and when a spec cannot be loaded; asked with --pass-with-no-tests, only the second fails.
 */
export function readList({ status, stdout, stderr, error }) {
  const total = /^Total: (\d+) tests? in \d+ files?$/m.exec(stdout ?? "");
  if (status === 0 && total !== null) return { tests: Number(total[1]) };
  return { error: [error?.message, stdout, stderr].filter(Boolean).join("\n") || `it ended with ${status} and said nothing` };
}
const listOf = (cwd, args, env) => readList(spawnSync("npx", [...PLAYWRIGHT, "--list", "--pass-with-no-tests", ...args], { cwd, env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));

/**
 * Runs the two parts in turn and answers the exit code: the first that is not 0. `run(cwd, args, env)` runs Playwright there, `list` says
 * how many of the tests asked for a part has (readList), `snapshotCopy` makes and builds the copy. With no test in either part the site part runs
 * all the same, so Playwright itself says there is none. A list that fails is a failure of the whole run, never a part with no tests.
 */
export function runParts({ root, args, env, run, list, snapshotCopy }) {
  const reports = join(root, "playwright-report");
  const site = { cwd: root, args, env: { ...env, A11Y_GROUP: "site", A11Y_REPORTS: join(reports, "site") } };
  const editor = { args, env: { ...env, A11Y_GROUP: "editor", A11Y_REPORTS: join(reports, "snapshot") } };
  const picky = choosesTests(args);
  const [siteList, editorList] = [site, editor].map((part) => (picky ? list(root, withoutShard(args), part.env) : { tests: 1 }));
  for (const [name, { error }] of [["site", siteList], ["editor", editorList]]) {
    if (error === undefined) continue;
    console.error(`Playwright could not list the ${name} specs, so nothing was run:\n${error}`);
    return 1;
  }
  const [wantsSite, wantsEditor] = [siteList.tests > 0, editorList.tests > 0];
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

function suite(args) {
  // A11Y_GROUP names one part by hand (`A11Y_GROUP=site npm run test:a11y`): it runs on the build that is there.
  if (!hasSnapshot(repo) || process.env.A11Y_GROUP) return playwright(repo, args, process.env);
  const env = cleanEnv();
  const folder = copyFolder("site-snapshot");
  try {
    rmSync(join(repo, "playwright-report"), { recursive: true, force: true });
    return runParts({ root: repo, args, env, run: playwright, list: listOf, snapshotCopy: () => snapshotCopy(folder, env) });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * Which of the busy owner's two copies this run scans afterwards: none unless it is on GitHub, for code (never an owner's own publish)
 * and the whole suite was asked for. The two are shared between the first two shards, one copy each (the spare one, the lighter, with
 * the first shard, which is the longest): with both in the first shard it took 13 min 54 s of the job's 15 (pull request 152's own
 * run). A suite with too few shards for that scans none here: the `check` job does (`scansInCheck`).
 */
export function copiesToScan(args, env, inCheck = scansInCheck()) {
  if (inCheck || !onGitHubForCode(env) || env.A11Y_GROUP || choosesTests(args)) return [];
  const shard = shardOf(args);
  if (shard === undefined || shard === "1/1") return ["busy", "spare"];
  if (shard.startsWith("1/")) return ["spare"];
  if (shard.startsWith("2/")) return ["busy"];
  return [];
}

/** GitHub stops the job at 15 minutes with no word of why, and its first steps take under one (45 s, read from a run of 27 December 2026). So the suite and the scans together get 800 s, and the scans at most 420 of them. */
export const secondsForScans = (spent) => Math.max(1, Math.min(420, 800 - spent));

async function main(args) {
  const started = Date.now();
  const code = suite(args);
  const copies = copiesToScan(args, process.env);
  if (copies.length === 0) return code;
  const { main: busyOwner } = await import("./busy-owner.mjs");
  const limit = secondsForScans(Math.round((Date.now() - started) / 1000));
  // Each copy's report goes where the job uploads from.
  const reports = ({ name, folder }) => existsSync(join(folder, "playwright-report")) && cpSync(join(folder, "playwright-report"), join(repo, "playwright-report", `busy-owner-${name}`), { recursive: true });
  const scanned = await busyOwner(["--stage", "scans", "--limit", String(limit), ...(copies.length === 1 ? ["--copy", copies[0]] : [])], { reports });
  return code === 0 ? scanned : code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main(process.argv.slice(2));
