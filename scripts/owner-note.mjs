// The monthly note for a site's owner (docs/TRACKING.md, "Reports for the monthly note"; docs/EDITING.md, "Your notes").
//   npm run owner-note -- --month 2026-11 [--repo owner/name] [--kv] [--suggestions file] [--save]
// Writes out-notes/<month>/{data.json, note.html, note-email.html, review.html}. Runs on Huston Logic's computer with its own gh and
// wrangler logins and, for Google, a service account key file outside the repo named by GOOGLE_REPORTS_KEY_FILE. Never run in CI.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { nextThing } from "./owner-note/rules.mjs";
import { OWNER_WORD_LIMIT, noteProblems, buildNote, renderNoteEmail, renderOwnerNote, renderReview, wordCount, noteText } from "./owner-note/render.mjs";
import { gatherGithub, gatherGoogle, gatherKv, gatherLighthouse, mergeParts, spawnRunner } from "./owner-note/sources.mjs";
import { worthALook } from "./owner-note/worth-a-look.mjs";

const USAGE = "Usage: npm run owner-note -- --month YYYY-MM [--repo owner/name] [--kv] [--suggestions file] [--save]";

export function parseArgs(argv) {
  const args = { month: null, repo: null, kv: false, suggestions: null, save: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--month") args.month = argv[++i] ?? null;
    else if (a === "--repo") args.repo = argv[++i] ?? null;
    else if (a === "--suggestions") args.suggestions = argv[++i] ?? null;
    else if (a === "--kv") args.kv = true;
    else if (a === "--save") args.save = true;
    else throw new Error(`Unknown option ${a}. ${USAGE}`);
  }
  if (!args.month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(args.month)) throw new Error(`--month must look like 2026-11. ${USAGE}`);
  if (args.repo !== null && !/^[\w.-]+\/[\w.-]+$/.test(args.repo)) throw new Error(`--repo must look like owner/name. ${USAGE}`);
  return args;
}

/** The plan and the sender, from src/content/handoff.json when it exists (it is made by the handoff guide); defaults otherwise. */
export function readHandoff(root, read = (p) => (existsSync(p) ? readFileSync(p, "utf8") : null)) {
  let plan = "standard";
  let from = { name: "Grant Huston", business: "Huston Logic" };
  try {
    const text = read(join(root, "src/content/handoff.json"));
    const data = text ? JSON.parse(text) : {};
    if (data.plan === "plus") plan = "plus";
    if (data.from && typeof data.from === "object") {
      const name = typeof data.from.name === "string" && data.from.name.trim() ? data.from.name.trim() : null;
      const business = typeof data.from.business === "string" && data.from.business.trim() ? data.from.business.trim() : null;
      from = { name: name ?? from.name, business: business ?? from.business };
    }
  } catch {
    // A damaged file means the defaults.
  }
  return { plan, from };
}

/** Everything the command needs from outside, so a test can pass fakes. */
export async function buildData({ args, siteConfig, handoff, deps }) {
  const { plan, from } = handoff;
  const repo = args.repo;
  const parts = await Promise.all([
    gatherGithub({ repo, month: args.month, run: deps.run }),
    gatherLighthouse({ repo, month: args.month, run: deps.run, ...(deps.lighthouseFs ? { fs: deps.lighthouseFs } : {}) }),
    gatherKv({ month: args.month, kv: args.kv, run: deps.run, siteConfig }),
    gatherGoogle({ month: args.month, reports: siteConfig.reports, plan, getToken: deps.getToken, readGa4: deps.readGa4, readSearch: deps.readSearch, fetch: deps.fetch }),
  ]);
  const merged = mergeParts(parts);
  const data = { month: args.month, plan, from, editMode: siteConfig.editor?.enabled === true && siteConfig.editor?.editMode?.enabled === true, ...merged, suggestions: plan === "plus" ? deps.suggestions ?? [] : [] };
  data.next = nextThing(data);
  const worth = worthALook({ month: args.month, siteConfig, ...(deps.contentDir ? { contentDir: deps.contentDir } : {}) });
  // An extra: it is left out of a note it would take past the word limit, so it can never be why a note is not saved.
  if (worth !== undefined && wordCount(noteText(buildNote({ ...data, worth }))) < OWNER_WORD_LIMIT) data.worth = worth;
  return data;
}

/** The owner's sections only: numbers, words and their source labels. No review notes, no not-connected list. */
export function ownerCopyOf(data) {
  const { month, plan, from, facts, next, suggestions, worth } = data;
  const lists = { work: data.lists.work, sources: data.lists.sources, queries: data.lists.queries };
  for (const key of Object.keys(lists)) if (lists[key] === undefined) delete lists[key];
  return { month, plan, from, facts, lists, next, suggestions, ...(worth === undefined ? {} : { worth }) };
}

export function writeOutputs(outDir, data, theme) {
  const dir = join(outDir, data.month);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "data.json"), `${JSON.stringify(data, null, 2)}\n`);
  writeFileSync(join(dir, "note.html"), renderOwnerNote(data, { theme }));
  writeFileSync(join(dir, "note-email.html"), renderNoteEmail(data, { theme }));
  writeFileSync(join(dir, "review.html"), renderReview(data, { theme }));
  return dir;
}

async function main() {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const args = parseArgs(process.argv.slice(2));
  const { siteConfig } = await import(pathToFileURL(join(root, "site.config.ts")).href);
  const run = spawnRunner;
  if (!args.repo) {
    const r = await run("gh", ["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"]);
    args.repo = r.code === 0 ? r.stdout.toString("utf8").trim() : null;
    if (!args.repo) throw new Error(`Could not tell which repository this is: pass --repo owner/name. ${USAGE}`);
  }
  const { readGa4Month } = await import(pathToFileURL(join(root, "worker/reports/ga4.ts")).href);
  const { readSearchMonth } = await import(pathToFileURL(join(root, "worker/reports/search-console.ts")).href);
  const { reportsToken, ANALYTICS_SCOPE, SEARCH_CONSOLE_SCOPE } = await import(pathToFileURL(join(root, "worker/reports/auth.ts")).href);
  const keyFile = process.env.GOOGLE_REPORTS_KEY_FILE;
  const keyJson = keyFile && existsSync(keyFile) ? readFileSync(keyFile, "utf8") : undefined;
  const getToken = (which) => (keyJson ? reportsToken(keyJson, which === "analytics" ? ANALYTICS_SCOPE : SEARCH_CONSOLE_SCOPE) : Promise.resolve(null));
  const suggestions = args.suggestions ? readFileSync(args.suggestions, "utf8").split(/\r?\n/).map((l) => l.trim()).filter(Boolean) : [];
  const handoff = readHandoff(root);
  const data = await buildData({ args, siteConfig, handoff, deps: { run, getToken, readGa4: readGa4Month, readSearch: readSearchMonth, fetch: (url, init) => fetch(url, init), suggestions } });
  const theme = siteConfig.editor?.pageColors;
  const dir = writeOutputs(join(root, "out-notes"), data, theme);
  const note = buildNote(data);
  const problems = noteProblems(note);
  console.log(`Wrote ${dir} (owner copy: ${wordCount(noteText(note))} words)`);
  for (const m of data.missing) console.log(`  not connected: ${m.section}: ${m.step}`);
  for (const p of problems) console.log(`  PROBLEM: ${p}`);
  if (args.save) {
    if (problems.length > 0) throw new Error("Not saved: fix the problems above first.");
    const saveDir = join(root, "src/content/owner-notes");
    mkdirSync(saveDir, { recursive: true });
    writeFileSync(join(saveDir, `${args.month}.json`), `${JSON.stringify(ownerCopyOf(data), null, 2)}\n`);
    console.log(`Saved src/content/owner-notes/${args.month}.json`);
  }
  if (problems.length > 0) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
