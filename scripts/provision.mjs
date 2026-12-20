// One-command site setup (docs/PROVISION.md; design: docs/superpowers/specs/2026-12-20-provision-design.md).
//   npm run provision -- --site <repo-name> [--answers file] [--dir folder] [--org org]            dry run: reads, prints the plan, changes nothing
//   npm run provision -- --site <repo-name> --apply [...]                                          does it; safe to run again
//   npm run provision -- --check <path to a site checkout>                                         reads a site, changes nothing
// Runs on Grant's computer with his own gh and Cloudflare sign-ins. Never run in CI.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ANSWERS_PATH, askAnswers, validateAnswers } from "./provision/answers.mjs";
import { formatCheck, runCheck } from "./provision/check.mjs";
import { realIo, readOnly } from "./provision/io.mjs";
import { runProvision } from "./provision/steps.mjs";

export const USAGE = `Usage:
  npm run provision -- --site <repo-name> [--answers <file>] [--dir <folder>] [--org <org>]          dry run: prints the plan, changes nothing
  npm run provision -- --site <repo-name> --apply [--answers <file>] [--dir <folder>] [--org <org>]  does the work; safe to run again
  npm run provision -- --check <path to a site checkout>                                             reads a site, changes nothing`;

export function parseArgs(argv) {
  const args = { site: null, apply: false, check: null, answers: null, dir: null, org: "huston-logic", help: false };
  const value = (i, name) => {
    const v = argv[i + 1];
    if (v === undefined || v.startsWith("--")) throw new Error(`${name} needs a value. ${USAGE}`);
    return v;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") args.help = true;
    else if (a === "--apply") args.apply = true;
    else if (a === "--site") args.site = value(i++, a);
    else if (a === "--check") args.check = value(i++, a);
    else if (a === "--answers") args.answers = value(i++, a);
    else if (a === "--dir") args.dir = value(i++, a);
    else if (a === "--org") args.org = value(i++, a);
    else throw new Error(`Unknown option ${a}. ${USAGE}`);
  }
  if (args.check !== null && args.apply) throw new Error(`--check only reads, so it cannot be used with --apply. ${USAGE}`);
  if (args.check !== null && args.site !== null) throw new Error(`Use either --check or --site, not both. ${USAGE}`);
  if (args.site !== null && !/^[a-z0-9-]+$/.test(args.site)) throw new Error(`--site must be lowercase letters, digits and hyphens. ${USAGE}`);
  if (args.org !== null && !/^[A-Za-z0-9-]+$/.test(args.org)) throw new Error(`--org must be a GitHub organisation name. ${USAGE}`);
  if (args.site === null && args.check === null) args.help = true;
  return args;
}

export function formatReport(report, { mode, repo, answersSaved = null }) {
  const lines = [];
  const section = (title, list) => {
    if (list.length === 0) return;
    lines.push("", title, ...list.map((t) => `  - ${t}`));
  };
  const saved = answersSaved ? ` Your answers were saved in ${answersSaved} (no secrets).` : "";
  lines.push(mode === "apply" ? `Provision ${repo}: done.` : `Provision ${repo}: DRY RUN. Nothing was changed on GitHub, Cloudflare or the site folder.${saved} Add --apply to do it.`);
  section("Done", report.done);
  section("Already there", report.already);
  section("Would do", report.wouldDo);
  if (report.leftForYou.length > 0) {
    lines.push("", "Left for you");
    report.leftForYou.forEach((l, i) => lines.push(`  ${i + 1}. ${l.text}${l.doc ? ` (${l.doc})` : ""}`));
  }
  return lines.join("\n");
}

export async function resolveAnswers({ args, io, root }) {
  let raw;
  let saved = null;
  if (args.answers) {
    const text = io.readFile(resolve(args.answers));
    if (text === null) throw new Error(`The answers file ${args.answers} was not found.`);
    try {
      raw = JSON.parse(text);
    } catch {
      throw new Error(`The answers file ${args.answers} is not valid JSON.`);
    }
  } else {
    const file = io.readFile(join(root, ANSWERS_PATH(args.site)));
    if (file !== null) {
      io.log(`Using the saved answers in ${ANSWERS_PATH(args.site)}.`);
      try {
        raw = JSON.parse(file);
      } catch {
        throw new Error(`The saved answers in ${ANSWERS_PATH(args.site)} are not valid JSON. Fix that file or delete it, then run this again.`);
      }
    } else if (process.stdin.isTTY) {
      raw = await askAnswers(io, { repo: args.site });
      const { problems } = validateAnswers(raw);
      if (problems.length === 0) {
        io.writeFile(join(root, ANSWERS_PATH(args.site)), `${JSON.stringify(raw, null, 2)}\n`);
        io.log(`Saved your answers (no secrets) in ${ANSWERS_PATH(args.site)}.`);
        saved = ANSWERS_PATH(args.site);
      }
    } else throw new Error(`No saved answers for ${args.site} and no terminal to ask in. Pass --answers <file>.`);
  }
  if (raw && typeof raw === "object" && raw.repo === undefined) raw.repo = args.site;
  const { answers, problems } = validateAnswers(raw);
  if (problems.length === 0 && answers.repo !== args.site) problems.push(`The answers are for repo "${answers.repo}", not "${args.site}".`);
  if (problems.length > 0) throw new Error(`The answers need fixing:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  return { answers, saved };
}

async function main() {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(USAGE);
    return;
  }
  const io = realIo({ env: process.env, cwd: root });
  if (args.check !== null) {
    const siteDir = resolve(args.check);
    const { items } = await runCheck({ siteDir, io: readOnly(io), templateRoot: root });
    console.log(`Check of ${siteDir} (reads only)\n${formatCheck(items)}`);
    return;
  }
  const { answers, saved } = await resolveAnswers({ args, io, root });
  const siteDir = args.dir ? resolve(args.dir) : resolve(dirname(root), answers.repo);
  const mode = args.apply ? "apply" : "dry";
  const report = await runProvision({ answers, io, mode, templateRoot: root, siteDir, org: args.org });
  console.log(formatReport(report, { mode, repo: `${args.org}/${answers.repo}`, answersSaved: saved }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
