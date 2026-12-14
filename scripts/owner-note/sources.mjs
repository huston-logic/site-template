// Where each number of the monthly note comes from. Every gatherer takes its outside reach as an argument
// (a command runner, a file reader, a fetch), so the tests run on fakes: no network, no account, no real key.
// A gatherer returns { facts, lists, missing, skipped }; a source it cannot reach adds one `missing` entry and no numbers.
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { monthName } from "./render.mjs";

export const EDITOR_BRANCH_PREFIX = "change/owner-";
const MAX_PAGES = 10;
const LIGHTHOUSE_ARTIFACT = "lighthouse-reports";

export const empty = () => ({ facts: {}, lists: {}, missing: [], skipped: [] });
const fact = (value, source) => ({ value, source });

/** The default runner: `run(command, args)` resolves { code, stdout (Buffer), stderr (string) } and never rejects. */
export function spawnRunner(command, args) {
  return new Promise((resolve) => {
    execFile(command, args, { encoding: "buffer", maxBuffer: 200 * 1024 * 1024 }, (error, stdout, stderr) => {
      const code = error ? (typeof error.code === "number" ? error.code : 1) : 0;
      resolve({ code, stdout: Buffer.isBuffer(stdout) ? stdout : Buffer.from(String(stdout ?? "")), stderr: Buffer.isBuffer(stderr) ? stderr.toString("utf8") : String(stderr ?? "") });
    });
  });
}

/** First and last day (UTC) of a YYYY-MM month. */
export function monthBounds(month) {
  const [y, m] = month.split("-").map(Number);
  return { start: new Date(Date.UTC(y, m - 1, 1)), end: new Date(Date.UTC(y, m, 1)), lastDay: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) };
}

const CONVENTIONAL = /^(feat|fix|chore|docs|test|tests|refactor|perf|ci|build|style|revert)(\([^)]*\))?!?:\s*/i;

const NOTE_MAX = 160;
const NO_NOTE = /^(none|n\/a|na|no|nothing|upkeep|-|\.|tbd)\.?$/i;

/** One safe line from a pull request's `Owner note:` line: first line only, markdown and HTML taken out, at most NOTE_MAX characters. "" when it is blank or says none. null when the body has no such line. */
export function ownerNoteLine(body) {
  const found = /^[ \t>*_-]*Owner note:[ \t]*(.*)$/im.exec(String(body ?? ""));
  if (!found) return null;
  let text = found[1]
    // Plain text only: comments (the template's hint) go first, then every angle bracket, so no tag can survive in any form.
    .replace(/<!--[\s\S]*?(?:-->|$)/g, " ")
    .replace(/<[a-zA-Z/!][^<>]*>/g, " ")
    .replace(/[<>]/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*_~#>|\\]/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\[\[|\]\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (NO_NOTE.test(text)) return "";
  if (text.length > NOTE_MAX) {
    const cut = text.slice(0, NOTE_MAX - 1);
    text = `${cut.slice(0, Math.max(cut.lastIndexOf(" "), NOTE_MAX / 2)).replace(/[\s,;:.-]+$/, "")}\u2026`;
  }
  return text;
}

/** A pull request in plain words: its `Owner note:` line if it has one, else its title without a `feat(x):` prefix and `(#12)` suffix. */
export function plainWords(pull) {
  const noted = ownerNoteLine(pull.body);
  let text = noted ? noted : String(pull.title ?? "").replace(CONVENTIONAL, "").replace(/\s*\(#\d+\)\s*$/, "").trim();
  if (text === "") text = "A change to your site";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** True for upkeep an owner would not care to read about (docs, tooling, tests, status notes). An `Owner note:` with words is never upkeep; one that says none always is. */
export function isUpkeep(pull) {
  const noted = ownerNoteLine(pull.body);
  if (noted === "") return true;
  if (noted !== null) return false;
  const title = String(pull.title ?? "");
  return /^(docs|chore|ci|test|build)(\([^)]*\))?!?:/i.test(title) || /\b(STATUS|PROCESS|CLAUDE|AGENTS)\.md\b|pre-commit|pre-push|\bhooks?\b/i.test(title);
}

/** "security" (Dependabot), "owner" (the owner's own published change) or "work" (Huston Logic's). */
export function classify(pull) {
  const login = String(pull.user?.login ?? "");
  if (/dependabot/i.test(login)) return "security";
  if (String(pull.head?.ref ?? "").startsWith(EDITOR_BRANCH_PREFIX) || String(pull.head?.ref ?? "").startsWith("editor/") || (login.endsWith("[bot]") && !/dependabot/i.test(login))) return "owner";
  return "work";
}

async function ghJson(run, path) {
  const result = await run("gh", ["api", path]);
  if (result.code !== 0) return null;
  try {
    return JSON.parse(result.stdout.toString("utf8"));
  } catch {
    return null;
  }
}

/** Merged pull requests into main during the month. */
export async function gatherGithub({ repo, month, run }) {
  const out = empty();
  const { start, end } = monthBounds(month);
  const merged = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const pulls = await ghJson(run, `repos/${repo}/pulls?state=closed&base=main&sort=updated&direction=desc&per_page=100&page=${page}`);
    if (!Array.isArray(pulls)) {
      out.missing.push({ section: "Changes", step: "the GitHub CLI (gh), signed in with access to the repository" });
      return out;
    }
    for (const pull of pulls) {
      const at = pull.merged_at ? new Date(pull.merged_at) : null;
      if (at && at >= start && at < end) merged.push(pull);
    }
    const oldest = pulls.length > 0 ? new Date(pulls[pulls.length - 1].updated_at) : null;
    if (pulls.length < 100 || (oldest && oldest < start)) break;
  }
  const source = `GitHub: pull requests merged into main in ${monthName(month)}`;
  const kinds = merged.map(classify);
  out.facts["changes.passed"] = fact(merged.length, source);
  out.facts["changes.owner"] = fact(kinds.filter((k) => k === "owner").length, `${source}, made by the site editor`);
  out.facts["changes.security"] = fact(kinds.filter((k) => k === "security").length, `${source}, made by Dependabot`);
  out.lists.work = merged.filter((_, i) => kinds[i] === "work").map((p) => ({ text: plainWords(p), source: `GitHub pull request #${p.number}`, ...(isUpkeep(p) ? { upkeep: true } : {}) }));
  return out;
}

/** Middle value of a list of numbers. */
export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}

/** Speed and accessibility from the newest green CI run of main (on or before the month's last day) that still has its Lighthouse reports. */
export async function gatherLighthouse({ repo, month, run, fs = { mkdtemp: () => mkdtempSync(join(tmpdir(), "owner-note-")), write: writeFileSync, read: readFileSync, list: (dir) => [...walk(dir)] } }) {
  const out = empty();
  const need = { section: "Speed and accessibility", step: "a green main run whose Lighthouse reports are still kept (GitHub keeps them 14 days), with gh signed in" };
  const { lastDay } = monthBounds(month);
  const runs = await ghJson(run, `repos/${repo}/actions/workflows/ci.yml/runs?branch=main&status=success&per_page=5&created=%3C%3D${lastDay}`);
  const candidates = Array.isArray(runs?.workflow_runs) ? runs.workflow_runs : null;
  if (!candidates) {
    out.missing.push({ ...need, step: "the GitHub CLI (gh), signed in with access to the repository" });
    return out;
  }
  for (const candidate of candidates) {
    const artifacts = await ghJson(run, `repos/${repo}/actions/runs/${candidate.id}/artifacts`);
    const found = artifacts?.artifacts?.find((a) => a.name === LIGHTHOUSE_ARTIFACT && !a.expired);
    if (!found) continue;
    const zip = await run("gh", ["api", `repos/${repo}/actions/artifacts/${found.id}/zip`]);
    if (zip.code !== 0 || zip.stdout.length === 0) continue;
    const dir = fs.mkdtemp();
    const zipPath = join(dir, "reports.zip");
    fs.write(zipPath, zip.stdout);
    const unzipped = await run("unzip", ["-q", "-o", zipPath, "-d", join(dir, "reports")]);
    if (unzipped.code !== 0) {
      out.missing.push({ section: need.section, step: "the unzip command on this computer" });
      return out;
    }
    const scores = { performance: [], accessibility: [] };
    for (const file of fs.list(join(dir, "reports"))) {
      if (!/lhr-[^/]*\.json$/.test(file)) continue;
      try {
        const lhr = JSON.parse(fs.read(file, "utf8"));
        for (const key of Object.keys(scores)) if (typeof lhr.categories?.[key]?.score === "number") scores[key].push(lhr.categories[key].score * 100);
      } catch {
        // A damaged report is skipped; the others still count.
      }
    }
    if (scores.performance.length === 0 && scores.accessibility.length === 0) continue;
    const date = String(candidate.created_at ?? "").slice(0, 10);
    const source = `Lighthouse reports of the CI run on main of ${date} (median of ${scores.performance.length} page runs)`;
    if (scores.performance.length > 0) out.facts["speed.performance"] = fact(Math.round(median(scores.performance)), source);
    if (scores.accessibility.length > 0) out.facts["speed.accessibility"] = fact(Math.round(median(scores.accessibility)), source);
    out.facts["speed.date"] = fact(date, source);
    return out;
  }
  out.missing.push(need);
  return out;
}

const KV_NEED = "counts are read with Huston Logic's Cloudflare login: run the command with --kv from a computer signed in with wrangler";

/** Monthly counts and the asks used, read with `wrangler kv key get` only when asked (`--kv`). */
export async function gatherKv({ month, kv, run, siteConfig }) {
  const out = empty();
  if (siteConfig?.editor?.enabled !== true) {
    out.missing.push({ section: "People who got in touch", step: "this site keeps no count (the count is kept only on a site with the editor on)" });
    return out;
  }
  if (!kv) {
    out.missing.push({ section: "People who got in touch", step: KV_NEED });
    return out;
  }
  const get = async (key) => {
    const r = await run("npx", ["wrangler", "kv", "key", "get", "--binding", "EDITOR_KV", "--remote", key]);
    if (r.code === 0) return { ok: true, text: r.stdout.toString("utf8").trim() };
    return /not found|could not find|no such/i.test(r.stderr) ? { ok: true, text: null } : { ok: false, text: null };
  };
  const source = (kind) => `Monthly count kept by the contact Worker (count:${kind}:${month}${kind === "booking" || kind === "order" ? ":*, one key each" : ""})`;
  // A booking or an order is one opaque key under `count:<kind>:<month>:`; wrangler lists every page of them.
  const listCount = async (prefix) => {
    const r = await run("npx", ["wrangler", "kv", "key", "list", "--binding", "EDITOR_KV", "--remote", "--prefix", prefix]);
    if (r.code !== 0) return { ok: false, count: 0 };
    try {
      const keys = JSON.parse(r.stdout.toString("utf8"));
      return Array.isArray(keys) ? { ok: true, count: keys.length } : { ok: false, count: 0 };
    } catch {
      return { ok: false, count: 0 };
    }
  };
  const offered = { contact: true, form: true, booking: siteConfig.booking != null, order: siteConfig.payments != null };
  const counts = {};
  for (const kind of ["contact", "form", "booking", "order"]) {
    if (!offered[kind]) continue;
    if (kind === "booking" || kind === "order") {
      const listed = await listCount(`count:${kind}:${month}:`);
      if (!listed.ok) {
        out.missing.push({ section: "People who got in touch", step: KV_NEED });
        return out;
      }
      counts[kind] = listed.count;
      continue;
    }
    const r = await get(`count:${kind}:${month}`);
    if (!r.ok) {
      out.missing.push({ section: "People who got in touch", step: KV_NEED });
      return out;
    }
    const n = Number(r.text);
    counts[kind] = Number.isInteger(n) && n >= 0 ? n : 0;
  }
  // A kind the site does not offer is not worth a line.
  for (const kind of Object.keys(counts)) out.facts[`count.${kind}`] = fact(counts[kind], source(kind));

  if (siteConfig.editor.editMode?.ai?.enabled === true) {
    const [charged, used] = [await get(`askmonth:${month}`), await get(`askuse:${month}`)];
    if (charged.ok && used.ok) {
      const parse = (text, key) => {
        try {
          const n = Number(JSON.parse(text ?? "{}")?.[key]);
          return Number.isFinite(n) && n >= 0 ? n : 0;
        } catch {
          return 0;
        }
      };
      out.facts["credits.used"] = fact(Math.max(0, parse(charged.text, "asks") - parse(used.text, "refunded")), `The ask box's own counts for ${monthName(month)} (askmonth, askuse)`);
    }
  } else out.skipped.push("The editing assistant is off on this site, so its asks are not counted.");
  return out;
}

/** Visits, sources, campaigns and searches through the Google readers. `token` and the readers are injected; the key file is read by the caller. */
export async function gatherGoogle({ month, reports, plan, getToken, readGa4, readSearch, fetch }) {
  const out = empty();
  if (plan !== "plus") {
    out.skipped.push("Visits, campaigns and Google searches are part of the Plus note; this site is on Standard.");
    return out;
  }
  const keyNeed = "the service account key file: set GOOGLE_REPORTS_KEY_FILE to its path on this computer (docs/TRACKING.md)";
  if (reports?.ga4PropertyId) {
    const token = await getToken("analytics");
    if (!token) out.missing.push({ section: "Visits", step: keyNeed });
    else {
      const r = await readGa4({ propertyId: reports.ga4PropertyId, month, token, fetch });
      if (!r.ok) out.missing.push({ section: "Visits", step: r.message.replace(/^not connected: /, "") });
      else {
        const source = `Google Analytics (GA4 Data API), sessions in ${monthName(month)}`;
        out.facts["visits.total"] = fact(r.value.visits, source);
        out.lists.sources = r.value.sources.map((s) => ({ name: s.name, value: s.visits, source }));
        out.lists.campaigns = r.value.campaigns.map((c) => ({ ...c, source: `${source}, by campaign${c.cost !== undefined ? "; cost from the linked Google Ads account" : ""}` }));
      }
    }
  } else out.missing.push({ section: "Visits", step: "set reports.ga4PropertyId in site.config.ts, then share that Google Analytics property with the service account as a Viewer" });
  if (reports?.searchConsoleSite) {
    const token = await getToken("search");
    if (!token) out.missing.push({ section: "Google searches", step: keyNeed });
    else {
      const r = await readSearch({ site: reports.searchConsoleSite, month, token, fetch });
      if (!r.ok) out.missing.push({ section: "Google searches", step: r.message.replace(/^not connected: /, "") });
      else {
        const source = `Google Search Console, searches in ${monthName(month)}`;
        out.facts["search.clicks"] = fact(r.value.clicks, source);
        out.facts["search.impressions"] = fact(r.value.impressions, source);
        out.lists.queries = r.value.topQueries.map((q) => ({ name: q.query, clicks: q.clicks, impressions: q.impressions, source }));
      }
    }
  } else out.missing.push({ section: "Google searches", step: "set reports.searchConsoleSite in site.config.ts, then add the service account as a user of that Search Console property" });
  return out;
}

/** Merges gatherer results into one data object. */
export function mergeParts(parts) {
  const out = empty();
  for (const p of parts) {
    Object.assign(out.facts, p.facts);
    Object.assign(out.lists, p.lists);
    out.missing.push(...p.missing);
    out.skipped.push(...p.skipped);
  }
  return out;
}

export const fileExists = existsSync;
