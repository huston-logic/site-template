// The busy owner (docs/superpowers/specs/2026-12-27-edit-mode-build-13-design.md, 4.3; docs/PROCESS.md rule 21): proof that nothing an
// owner taps in Edit mode can fail a required check. It plays two owners' sessions on this site's real files through the editor's own
// draft methods (worker/editor/busy-owner/), writes what they would have published into two real copies of the site, and runs this
// repo's own checks on each. Busy has everything added and filled in; Spare has everything taken away.
//
//   npm run check:busy                          everything: the checks, the page scans and Lighthouse, on both copies
//   npm run check:busy -- --stage checks        what the `check` job runs on GitHub (worker/editor/busy-owner.test.ts)
//   npm run check:busy -- --stage lighthouse    what the `lighthouse` job runs (scripts/test-lighthouse.mjs)
//   npm run check:busy -- --stage lighthouse --all-pages
//                                               every page of the busy copy, not only the four heaviest (docs/proposals/build-13/)
//   npm run check:busy -- --copy spare --keep   one copy, kept afterwards (its folder is printed)
//   npm run check:busy -- --copy busy --find "npm run build"
//                                               which publish broke that check: the session is cut in half until one is left
//
// Nothing is ever written in the repo itself. Exit code 1 when a check fails on a copy, or when the editor refuses a publish it had
// taken every tap of.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { IS_TEMPLATE, SESSION_NAMES, SessionFault, play, siteFiles, templateStart } from "../worker/editor/busy-owner/session.ts";
import { copyEnv, failureText, runIn } from "./busy-owner/run.mjs";
import { copyFolder, makeCopy } from "./site-copy.mjs";

const repo = fileURLToPath(new URL("..", import.meta.url));
const PICTURES = join(repo, "tests/fixtures/pictures");
/** How many pages of the busy copy Lighthouse audits: the required job has 15 minutes, and the normal run comes first. */
const HEAVIEST = 4;
const PORTS = { busy: 4824, spare: 4825 };

const npm = (name) => ["npm", "run", "--silent", name];
const script = (name) => ({ name: `npm run ${name}`, command: npm(name) });
const BUILD = script("build");
/**
 * What the `check` job runs, and the repo's two content checks. The site's own type check is not run twice: the build makes it, on the same
 * files, so only the Worker's is run by itself.
 */
const CHECKS = [script("check:config"), { name: "npm run typecheck (worker)", command: ["npx", "--no-install", "tsc", "--noEmit", "-p", "worker"] }, script("test:worker"), script("check:content"), script("check:design"), BUILD];
const SCANS = { name: "the page scans", command: ["npx", "--no-install", "playwright", "test"] };

/** Whether a stage runs after the job's own work: on GitHub, and never on an owner's own publish, which must not get slower. */
export const onGitHubForCode = (env = process.env) => env.GITHUB_ACTIONS === "true" && !(env.GITHUB_HEAD_REF ?? "").startsWith("change/") && env.BUSY_OWNER_COPY !== "1";

export function parseArgs(args) {
  const out = { stage: "all", copies: [...SESSION_NAMES], keep: false, allPages: false, find: null };
  for (let at = 0; at < args.length; at += 1) {
    const [name, value] = [args[at], args[at + 1]];
    if (name === "--keep") out.keep = true;
    else if (name === "--all-pages") out.allPages = true;
    else if (name === "--stage" && ["checks", "scans", "lighthouse", "all"].includes(value)) [out.stage, at] = [value, at + 1];
    else if (name === "--copy" && SESSION_NAMES.includes(value)) [out.copies, at] = [[value], at + 1];
    else if (name === "--find" && value) [out.find, at] = [value, at + 1];
    else throw new Error(`Not understood: ${name}. See the top of scripts/busy-owner.mjs.`);
  }
  return out;
}

/** The bytes a visitor would get for an upload: a card, or a picture as big as the converter makes them; every third is a small one. The logo's size is in its file, so it keeps the size it was recorded with. */
function pictureFor(path, logo) {
  if (path.endsWith("-card.webp")) return "photo-card.webp";
  const number = Number(/(\d+)\.webp$/.exec(path)?.[1] ?? 0);
  return number % 3 === 2 && !logo.includes(path.replace(/^public/, "")) ? "small.webp" : "photo.webp";
}

/** Writes the site as it was after `count` publishes into the copy, over whatever state it is in. */
function writeState(folder, played, base, count = played.player.publishes.length) {
  const all = played.player.changedFiles();
  const now = played.player.changedFiles(count);
  const start = IS_TEMPLATE ? templateStart(base) : base;
  const logo = now.get("src/content/brand.json")?.text ?? "";
  for (const path of new Set([...all.keys(), ...now.keys(), ...Object.keys(start).filter((name) => start[name] !== base[name])])) {
    const file = join(folder, path);
    const change = now.get(path);
    const text = change === undefined ? start[path] : change.text;
    if (change === undefined && text === undefined) rmSync(file, { force: true });
    else {
      mkdirSync(dirname(file), { recursive: true });
      if (change?.upload) copyFileSync(join(PICTURES, pictureFor(path, logo)), file);
      else writeFileSync(file, text);
    }
  }
}

/**
 * The pages of the built copy that weigh the most, counting each page's own HTML and every file of the site it names. The newest post is
 * always one of them: it opens with the owner's photo, which makes the picture itself what a visitor waits for.
 */
export function heaviest(out, routes, count = HEAVIEST) {
  const weigh = (route) => {
    const file = [join(out, `${route}.html`), join(out, route, "index.html")].find((path) => existsSync(path));
    if (file === undefined) return 0;
    const html = readFileSync(file, "utf8");
    const named = new Set([...html.matchAll(/(?:src|href)="(\/[^"?#]+\.[a-z0-9]+)"/g)].map((match) => match[1]));
    return [...named].reduce((sum, path) => sum + (existsSync(join(out, path)) ? statSync(join(out, path)).size : 0), html.length);
  };
  const byWeight = routes.map((route) => ({ route, bytes: weigh(route) })).sort((a, b) => b.bytes - a.bytes).map(({ route }) => route);
  const post = byWeight.filter((route) => /^\/blog\/(?!page\/)/.test(route)).slice(0, 1);
  return [...post, ...byWeight.filter((route) => !post.includes(route))].slice(0, count);
}

const ROUTES = ["--disable-warning=ExperimentalWarning", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "--input-type=module", "-e", 'const { auditRoutes } = await import("./src/lib/routes.ts"); process.stdout.write(JSON.stringify(auditRoutes));'];

/** One command in a copy: its line in the table, and on a failure the report. */
async function step(copy, { name, command }, env = {}) {
  const { code, output, seconds } = await runIn(copy.folder, command, copyEnv(env));
  console.log(`  ${code === 0 ? "pass" : "FAIL"}  ${String(seconds).padStart(4)} s  ${copy.name}: ${name}`);
  if (code === 0) return true;
  copy.failed = true;
  console.error(`\n${failureText({ copy: copy.name, step: name, output, publishes: copy.played.player.publishes, folder: copy.folder })}\n`);
  return false;
}

const scanEnv = (copy) => ({ A11Y_GROUP: "site", A11Y_REPORTS: join(copy.folder, "playwright-report"), PW_PORT: String(PORTS[copy.name]), PW_NO_CAP: "1" });

async function lighthouse(copy, allPages) {
  const { output } = await runIn(copy.folder, [process.execPath, ...ROUTES], copyEnv());
  const routes = heaviest(join(copy.folder, "out"), JSON.parse(output), allPages ? Infinity : HEAVIEST);
  const port = String(PORTS[copy.name]);
  return step(copy, { name: `Lighthouse on ${routes.join(", ")}`, command: ["npx", "--no-install", "lhci", "autorun"] }, { LIGHTHOUSE_ROUTES: routes.join(","), LIGHTHOUSE_PORT: port, PORT: port });
}

/** The editor logs one line for each publish and refusal; a session has hundreds, so they are left out while it plays. */
async function quietly(work) {
  const { log } = console;
  console.log = (...args) => (typeof args[0] === "string" && args[0].startsWith('{"event":') ? undefined : log(...args));
  try {
    return await work();
  } finally {
    console.log = log;
  }
}

/** Plays a session and writes what it published into a new copy. */
async function prepare(name, base, today) {
  const started = Date.now();
  const played = await quietly(() => play(name, IS_TEMPLATE ? templateStart(base) : base, { today }));
  const folder = makeCopy({ from: repo, to: copyFolder(`busy-owner-${name}`) });
  writeState(folder, played, base);
  const taps = [...played.player.landed.values()].reduce((sum, count) => sum + count, 0);
  console.log(`  play  ${String(Math.round((Date.now() - started) / 1000)).padStart(4)} s  ${name}: ${taps} taps in ${played.player.publishes.length} publishes, ${played.player.refusals.length} refused, ${played.player.changedFiles().size} files changed`);
  return { name, folder, played, failed: false };
}

/** Which publish broke a check: the state after half of them, and half of the half it is in, until one is left. */
async function find(copy, base, name) {
  const { publishes } = copy.played.player;
  if (name.startsWith("Lighthouse")) throw new Error("Lighthouse is timed, so half a session tells nothing: look at the page's report in the copy's .lighthouseci folder.");
  const wanted = name === SCANS.name ? [BUILD, SCANS] : [CHECKS.find((check) => check.name === name) ?? { name, command: name.split(" ") }];
  const breaksAt = async (count) => {
    writeState(copy.folder, copy.played, base, count);
    for (const check of wanted) if ((await runIn(copy.folder, check.command, copyEnv(check === SCANS ? scanEnv(copy) : {}))).code !== 0) return true;
    return false;
  };
  if (!(await breaksAt(publishes.length))) return console.log(`"${name}" passes on the ${copy.name} copy.`);
  let [good, bad] = [0, publishes.length];
  if (await breaksAt(0)) return console.log(`"${name}" fails before the first publish: it is not an owner's change that breaks it.`);
  while (bad - good > 1) {
    const middle = Math.floor((good + bad) / 2);
    if (await breaksAt(middle)) bad = middle;
    else good = middle;
    console.log(`  passes after change ${good}, fails after change ${bad}`);
  }
  console.log(`Change ${bad} breaks "${name}". What was tapped in it:\n${publishes[bad - 1].taps.map((tap) => `  ${tap.key} (${tap.what})`).join("\n")}`);
}

/** `reports(folder)` is called with a copy once Lighthouse has been over it, before the copy goes. */
export async function main(args = process.argv.slice(2), { reports } = {}) {
  const { stage, copies: names, keep, allPages, find: wanted } = parseArgs(args);
  const base = siteFiles(repo);
  const today = new Date();
  // Lighthouse asks how heavy a page can get, so it needs only the copy with everything added.
  const chosen = stage === "lighthouse" ? names.filter((name) => name === "busy") : names;
  console.log(`The busy owner: ${chosen.join(" and ")}`);
  const copies = [];
  try {
    for (const name of chosen) copies.push(await prepare(name, base, today));
  } catch (fault) {
    if (!(fault instanceof SessionFault)) throw fault;
    console.error(`\nTHE BUSY OWNER COULD NOT PUBLISH.\n${fault.message}`);
    return 1;
  }
  if (wanted !== null) for (const copy of copies) await find(copy, base, wanted);
  else {
    // The copies side by side, each one's checks in order: a runner has four cores, and the tests of one copy keep about two busy.
    await Promise.all(
      copies.map(async (copy) => {
        let built = false;
        for (const check of stage === "checks" || stage === "all" ? CHECKS : [BUILD]) built = await step(copy, check);
        if (built && stage !== "lighthouse") await step(copy, SCANS, scanEnv(copy));
      }),
    );
    // Lighthouse measures time, so it has the machine to itself.
    if (stage === "lighthouse" || stage === "all") for (const copy of copies) if (copy.name === "busy" && existsSync(join(copy.folder, "out/index.html"))) {
      await lighthouse(copy, allPages);
      reports?.(copy.folder);
    }
  }
  for (const copy of copies) {
    if (copy.failed || keep) console.log(`${copy.name}: ${copy.folder}`);
    else rmSync(copy.folder, { recursive: true, force: true });
  }
  return copies.some((copy) => copy.failed) ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main();
