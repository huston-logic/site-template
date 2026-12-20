// The answers a run needs (spec section 3). Saved without secrets to out-provision/<repo>/answers.json (git-ignored).

export const ANSWERS_PATH = (repo) => `out-provision/${repo}/answers.json`;

const ALLOWED = ["repo", "private", "domain", "workerName", "businessName", "ownerEmails", "destination", "sheetWriter", "pipelineUrl", "siteEmail", "schedulerUrl", "editor", "appSlug", "uploads", "editMode", "ai", "signInLink"];
const SECRET_LOOKING = /secret|token|password|passwd|pem|key/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEFAULTS = { private: false, destination: "sheet", sheetWriter: "apps-script", pipelineUrl: null, siteEmail: null, schedulerUrl: null, editor: false, appSlug: null, uploads: false, editMode: false, ai: false, signInLink: false, ownerEmails: [] };

function looksSecret(value) {
  return typeof value === "string" && (/\.pem\s*$/i.test(value) || /-----BEGIN /.test(value));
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
  if (typeof a.private !== "boolean") problems.push("private must be true or false.");
  for (const flag of ["editor", "uploads", "editMode", "ai", "signInLink"]) if (typeof a[flag] !== "boolean") problems.push(`${flag} must be true or false.`);
  if (!Array.isArray(a.ownerEmails) || a.ownerEmails.some((e) => typeof e !== "string" || !EMAIL.test(e))) problems.push("ownerEmails must be a list of email addresses.");
  else a.ownerEmails = a.ownerEmails.map((e) => e.trim().toLowerCase());
  if (!["sheet", "pipeline"].includes(a.destination)) problems.push('destination must be "sheet" or "pipeline".');
  if (!["apps-script", "service-account"].includes(a.sheetWriter)) problems.push('sheetWriter must be "apps-script" or "service-account".');
  if (a.destination === "pipeline" && !(isString(a.pipelineUrl) && /^https:\/\/[^/\s]+$/.test(a.pipelineUrl))) problems.push("pipelineUrl must be an https origin with no path, such as https://pipeline.example.com.");
  if (a.siteEmail !== null && !(isString(a.siteEmail) && EMAIL.test(a.siteEmail))) problems.push("siteEmail must be an email address.");
  if (a.schedulerUrl !== null && !(isString(a.schedulerUrl) && /^https:\/\/\S+$/.test(a.schedulerUrl))) problems.push("schedulerUrl must be an https address.");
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
    out.ai = await bool("The ask box (needs an Anthropic key)?", d.ai);
    out.signInLink = await bool("A 'Site owner? Sign in' footer link?", d.signInLink);
  }
  return out;
}
