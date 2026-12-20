// The answers a run needs (spec section 3). Saved without secrets to out-provision/<repo>/answers.json (git-ignored).
import { isHttpsOrigin } from "../../worker/pipeline-url.ts"; // the Worker's own rule for the Pipeline address (import-free, so Node strips its types)

export const ANSWERS_PATH = (repo) => `out-provision/${repo}/answers.json`;

const ALLOWED = ["repo", "private", "domain", "workerName", "businessName", "ownerEmails", "destination", "sheetWriter", "pipelineUrl", "siteEmail", "schedulerUrl", "editor", "appSlug", "uploads", "editMode", "ai", "signInLink"];
const SECRET_LOOKING = /secret|token|password|passwd|pem|key/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEFAULTS = { private: false, destination: "sheet", sheetWriter: "apps-script", pipelineUrl: null, siteEmail: null, schedulerUrl: null, editor: false, appSlug: null, uploads: false, editMode: true, ai: false, signInLink: false, ownerEmails: [] };

const KEY_PREFIX = /^(sk-|sk_live_|sk_test_|rk_live_|rk_test_|re_|ghp_|github_pat_|whsec_|xox)/;
const BAD_SCHEDULER_HOSTS = ["script.google.com", "script.googleusercontent.com"];
const SECRET_QUERY_KEY = /token|key|secret|sig|auth/i;

function looksSecret(value) {
  if (Array.isArray(value)) return value.some(looksSecret);
  return typeof value === "string" && (/\.pem\s*$/i.test(value) || /-----BEGIN /.test(value) || KEY_PREFIX.test(value.trim()));
}

/** A booking link: https, no credentials, not an Apps Script address, no token-like query. Returns a problem or null. */
function schedulerProblem(value) {
  if (!isString(value) || /\s/.test(value)) return "schedulerUrl must be an https address.";
  let url;
  try {
    url = new URL(value);
  } catch {
    return "schedulerUrl must be an https address.";
  }
  if (url.protocol !== "https:") return "schedulerUrl must be an https address.";
  if (url.username !== "" || url.password !== "") return "schedulerUrl may not hold a user name or password.";
  if (BAD_SCHEDULER_HOSTS.includes(url.hostname)) return "schedulerUrl may not be a Google Apps Script address (those web apps are private endpoints).";
  for (const key of url.searchParams.keys()) if (SECRET_QUERY_KEY.test(key)) return "schedulerUrl has a query that looks like it holds a token or key; a booking link never needs one.";
  return null;
}

function scanSecrets(obj, problems, path = "") {
  for (const [k, v] of Object.entries(obj)) {
    if (SECRET_LOOKING.test(k)) problems.push(`The answers file may not hold "${path}${k}": it looks like a secret. Secrets are typed at the prompt, never saved.`);
    else if (looksSecret(v)) problems.push(`The answer "${path}${k}" looks like a secret or a key file. Secrets are typed at the prompt, never saved.`);
    if (v && typeof v === "object" && !Array.isArray(v)) scanSecrets(v, problems, `${path}${k}.`);
  }
}

const isString = (v) => typeof v === "string" && v.trim() !== "";
const orNull = (v) => (v === undefined || v === null || v === "" ? null : v);

export function validateAnswers(obj) {
  const problems = [];
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return { answers: null, problems: ["The answers must be a JSON object."] };
  scanSecrets(obj, problems);
  if (problems.length > 0) return { answers: null, problems };
  for (const k of Object.keys(obj)) if (!ALLOWED.includes(k)) problems.push(`Unknown answer "${k}".`);
  const a = { ...DEFAULTS, ...obj };
  a.workerName = orNull(a.workerName) ?? a.repo;
  if (!isString(a.repo) || !/^[a-z0-9-]+$/.test(a.repo)) problems.push("repo must be lowercase letters, digits and hyphens.");
  if (!isString(a.workerName) || !/^[a-z0-9-]+$/.test(a.workerName)) problems.push("workerName must be lowercase letters, digits and hyphens.");
  if (!isString(a.domain) || !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(a.domain)) problems.push("domain must be a bare host such as example.com (no https://, no path).");
  if (!isString(a.businessName)) problems.push("businessName is required.");
  else if (/[|`\r\n\u2028\u2029]/.test(a.businessName) || a.businessName.length > 120) problems.push("businessName may not hold | or backticks or line breaks, and is at most 120 characters.");
  if (typeof a.private !== "boolean") problems.push("private must be true or false.");
  for (const flag of ["editor", "uploads", "editMode", "ai", "signInLink"]) if (typeof a[flag] !== "boolean") problems.push(`${flag} must be true or false.`);
  if (!Array.isArray(a.ownerEmails) || a.ownerEmails.some((e) => typeof e !== "string" || !EMAIL.test(e))) problems.push("ownerEmails must be a list of email addresses.");
  else a.ownerEmails = a.ownerEmails.map((e) => e.trim().toLowerCase());
  if (!["sheet", "pipeline"].includes(a.destination)) problems.push('destination must be "sheet" or "pipeline".');
  if (!["apps-script", "service-account"].includes(a.sheetWriter)) problems.push('sheetWriter must be "apps-script" or "service-account".');
  if (a.destination === "pipeline" && !(isHttpsOrigin(a.pipelineUrl))) problems.push("pipelineUrl must be an https origin with no path, such as https://pipeline.example.com.");
  if (a.siteEmail !== null && !(isString(a.siteEmail) && EMAIL.test(a.siteEmail))) problems.push("siteEmail must be an email address.");
  if (a.schedulerUrl !== null) {
    const bad = schedulerProblem(a.schedulerUrl);
    if (bad) problems.push(bad);
  }
  if (a.editor === true && a.ai === true && a.editMode === false) problems.push("ai needs editMode: the ask box lives in Edit mode, so set editMode to true or ai to false.");
  if (a.appSlug !== null && !(isString(a.appSlug) && /^[A-Za-z0-9-]+$/.test(a.appSlug))) problems.push("appSlug must be the GitHub App's slug (letters, digits, hyphens).");
  if (problems.length > 0) return { answers: null, problems };
  return { answers: Object.fromEntries(ALLOWED.map((k) => [k, a[k]])), problems: [] };
}

const yes = (text, fallback) => (text === "" ? fallback : /^y/i.test(text));

/** Asks the questions in plain words; `saved` supplies the defaults. Returns the raw answers (run them through validateAnswers). */
export async function askAnswers(io, saved = {}) {
  const d = { ...DEFAULTS, ...saved };
  const text = async (q, fb) => (await io.ask(q, fb ?? "")).trim();
  const bool = async (q, fb) => yes((await io.ask(`${q} (y/n)`, fb ? "y" : "n")).trim(), fb);
  const out = {};
  out.repo = await text("Repo name (lowercase, hyphens)", d.repo);
  out.private = await bool("Private repo? (a private repo cannot get the Protect main ruleset without a paid GitHub plan)", d.private);
  out.domain = await text("Domain, such as example.com", d.domain);
  out.workerName = await text("Worker name", d.workerName ?? out.repo);
  out.businessName = await text("Business name", d.businessName);
  out.ownerEmails = (await text("Owner emails, separated by commas", (d.ownerEmails ?? []).join(", ")))
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
  const dest = await text("Where form answers go: sheet-apps-script, sheet-service-account or pipeline", d.destination === "pipeline" ? "pipeline" : `sheet-${d.sheetWriter}`);
  if (dest === "pipeline") {
    out.destination = "pipeline";
    out.sheetWriter = d.sheetWriter;
    out.pipelineUrl = await text("The Pipeline app's address (https, no path)", d.pipelineUrl ?? "");
  } else {
    out.destination = "sheet";
    out.sheetWriter = dest === "sheet-service-account" ? "service-account" : "apps-script";
    out.pipelineUrl = null;
  }
  out.siteEmail = orNull(await text("Site email (optional)", d.siteEmail ?? ""));
  out.schedulerUrl = orNull(await text("Booking link (optional)", d.schedulerUrl ?? ""));
  out.editor = await bool("Turn the site editor on?", d.editor);
  if (out.editor) {
    out.appSlug = orNull(await text("The GitHub App's slug (optional; it may not exist yet)", d.appSlug ?? ""));
    out.uploads = await bool("Photo and PDF uploads?", d.uploads);
    out.editMode = await bool("Edit mode?", d.editMode);
    out.ai = out.editMode ? await bool("The ask box (needs an Anthropic key)?", d.ai) : false;
    out.signInLink = await bool("A 'Site owner? Sign in' footer link?", d.signInLink);
  }
  return out;
}
