// `npm run provision -- --check <site folder>`: reads an existing site and says what is set, missing or unknown (could not read).
// It is given `readOnly(io)`, so a bug cannot change anything. Spec section 4.
import { join } from "node:path";
import { acct, cfCall, cfList, describeCf } from "./cf-api.mjs";
import { parseRegister } from "./register.mjs";
import { parseWranglerRequired, TEMPLATE } from "./steps.mjs";

const decode = (content) => Buffer.from(String(content ?? "").replace(/\n/g, ""), "base64").toString("utf8");
const FOUR_CHECKS = ["check", "a11y", "lighthouse", "dependency-review"];
const THIRTY_ONE_DAYS = 2678400;
const NAME = /^[a-z0-9-]+$/;
const ACCOUNT_ID = /^[0-9a-f]{32}$/;

/** Reads the account's subscriptions and says the Workers plan. Never returns error text, the token or the raw answer. */
async function workersPlan(io, base) {
  const r = await cfCall(io, "GET", `${base}/subscriptions`);
  const refused = r.status === 401 || r.status === 403 || /auth|permission/i.test(r.message);
  if (!r.ok) {
    return refused
      ? { name: "Workers plan: unknown: this token cannot read the account's subscriptions", status: "unknown", next: "Reading the plan needs the permission Account > Billing > Read on the token. The rest of this check does not need it." }
      : { name: "Workers plan: unknown", status: "unknown", next: "Could not read the plan. Look at Billing in the Cloudflare dashboard." };
  }
  if (!Array.isArray(r.result)) return { name: "Workers plan: unknown", status: "unknown", next: "Could not read the plan. Look at Billing in the Cloudflare dashboard." };
  const paid = r.result.some((sub) => {
    if (!sub || typeof sub !== "object") return false;
    const text = [sub.rate_plan?.id, sub.rate_plan?.public_name, sub.product?.name].filter((v) => typeof v === "string").join(" ").toLowerCase();
    return text.includes("workers") && text.includes("paid");
  });
  return paid
    ? { name: "Workers plan: Workers Paid", status: "set" }
    : { name: "Workers plan: Workers Free: no Workers Paid subscription on this account", status: "missing", next: "Client sites need the Workers Paid plan: the Free plan allows only 50 outside calls per request, and Edit mode can pass that (docs/HOSTING.md). Choosing the plan is yours in the Cloudflare dashboard (Billing); this script never changes it." };
}

export async function runCheck({ siteDir, io }) {
  const items = [];
  const add = (area, name, status, next) => items.push({ area, name, status, ...(next ? { next } : {}) });
  const unknown = (area, name, why) => add(area, name, "unknown", `Could not read this (${why}). Check it by hand.`);

  let config;
  try {
    config = await io.loadConfig(siteDir);
  } catch (error) {
    add("Site", "site.config.ts", "unknown", `Could not read ${join(siteDir, "site.config.ts")} (${error instanceof Error ? error.message : "unreadable"}).`);
    return { items };
  }
  const worker = config?.domain?.workerName;
  let host = null;
  try {
    host = new URL(config?.domain?.url).host;
  } catch {
    host = null;
  }
  if (typeof worker !== "string" || !NAME.test(worker)) {
    add("Site", "domain.workerName", "unknown", "site.config.ts has no usable Worker name (lowercase letters, digits and hyphens). Cloudflare was not read.");
    return { items };
  }
  if (!host) {
    add("Site", "domain.url", "unknown", "site.config.ts has no usable site address. Cloudflare was not read.");
    return { items };
  }
  const editor = config.editor ?? {};
  const sectionGap = (area, name, section) => unknown(area, name, `site.config.ts has no ${section}`);

  /* GitHub */
  let slug = editor.github?.owner && editor.github?.repo ? `${editor.github.owner}/${editor.github.repo}` : null;
  const remote = await io.git(["remote", "get-url", "origin"], { cwd: siteDir });
  const m = /github\.com[/:]([^/\s]+\/[^/\s]+?)(?:\.git)?\s*$/.exec(String(remote.stdout).trim());
  if (m) slug = m[1];
  if (!slug) add("GitHub", "Repo", "unknown", "Could not tell which GitHub repo this folder is (no origin remote). Run it inside a clone.");
  else {
    const repo = await io.gh("GET", `repos/${slug}`);
    if (repo.status === 200) {
      add("GitHub", `Repo ${slug}`, repo.json?.template_repository?.full_name === TEMPLATE ? "set" : "missing", repo.json?.template_repository?.full_name === TEMPLATE ? undefined : `This repo was not made from ${TEMPLATE}.`);
      add("GitHub", "Auto-merge allowed", repo.json?.allow_auto_merge === true ? "set" : "missing", "Run `npm run provision -- --site <repo> --apply`, or turn on Settings, General, Allow auto-merge.");
      if (repo.json?.private === true) add("GitHub", 'Ruleset "Protect main"', "missing", "A private repo needs a paid GitHub plan for rulesets and the CodeQL rule. Make the repo public or upgrade.");
      else {
        const list = await io.gh("GET", `repos/${slug}/rulesets`);
        const summary = list.status === 200 && Array.isArray(list.json) ? list.json.find((r) => r.name === "Protect main") : null;
        if (list.status !== 200) unknown("GitHub", 'Ruleset "Protect main"', `HTTP ${list.status}`);
        else if (!summary) add("GitHub", 'Ruleset "Protect main"', "missing", "Run `npm run provision -- --site <repo> --apply`.");
        else {
          const detail = await io.gh("GET", `repos/${slug}/rulesets/${summary.id}`);
          const rules = Array.isArray(detail.json?.rules) ? detail.json.rules : null;
          if (!rules) unknown("GitHub", 'Ruleset "Protect main"', `HTTP ${detail.status}`);
          else {
            const contexts = rules.filter((r) => r.type === "required_status_checks").flatMap((r) => (r.parameters?.required_status_checks ?? []).map((c) => c.context));
            const missingChecks = FOUR_CHECKS.filter((c) => !contexts.includes(c));
            add("GitHub", "Ruleset: the four required checks", missingChecks.length === 0 ? "set" : "missing", `The ruleset lacks: ${missingChecks.join(", ")}. Edit it to match docs/ruleset-protect-main.json.`);
            add("GitHub", "Ruleset: the CodeQL rule", rules.some((r) => r.type === "code_scanning") ? "set" : "missing", "Add the code scanning rule from docs/ruleset-protect-main.json.");
          }
        }
      }
      const labels = await io.gh("GET", `repos/${slug}/labels?per_page=100`);
      if (labels.status !== 200) unknown("GitHub", "Label owner-request", `HTTP ${labels.status}`);
      else add("GitHub", "Label owner-request", labels.json.some((l) => l.name === "owner-request") ? "set" : "missing", "Run `npm run provision -- --site <repo> --apply`.");
      const sub = await io.gh("GET", `repos/${slug}/subscription`);
      if (sub.status !== 200 && sub.status !== 404) unknown("GitHub", "Watching the repo", `HTTP ${sub.status}`);
      else add("GitHub", "Watching the repo", sub.status === 200 && sub.json?.subscribed === true ? "set" : "missing", "Run `npm run provision -- --site <repo> --apply`.");
      const alerts = await io.gh("GET", `repos/${slug}/vulnerability-alerts`);
      if (alerts.status !== 204 && alerts.status !== 404) unknown("GitHub", "Dependabot alerts", `HTTP ${alerts.status}`);
      else add("GitHub", "Dependabot alerts", alerts.status === 204 ? "set" : "missing", "Run `npm run provision -- --site <repo> --apply`.");
    } else if (repo.status === 404) add("GitHub", `Repo ${slug}`, "missing", "The repo does not exist: run `npm run provision -- --site <repo> --apply`.");
    else unknown("GitHub", `Repo ${slug}`, `HTTP ${repo.status}`);
  }

  /* The register */
  const ids = config.contact?.rateLimitIds;
  const reg = await io.gh("GET", `repos/${TEMPLATE}/contents/docs/HOSTING.md?ref=main`);
  if (!ids) sectionGap("Register", "docs/HOSTING.md row", "contact.rateLimitIds");
  else if (reg.status !== 200 || !reg.json?.content) unknown("Register", "docs/HOSTING.md row", `HTTP ${reg.status}`);
  else {
    const { rows } = parseRegister(decode(reg.json.content));
    const row = rows.find((r) => r.production === ids.production && r.preview === ids.preview);
    const ok = row && (!editor.enabled || row.editor === editor.rateLimitId);
    add("Register", "docs/HOSTING.md row with this site's ids", ok ? "set" : "missing", `Add a row for ${worker} with ids ${ids.production}, ${ids.preview}${editor.enabled ? `, ${editor.rateLimitId}` : ""} to docs/HOSTING.md on ${TEMPLATE} (the provision PR \`provision/hosting-${worker}\` may still be open).`);
  }

  /* Cloudflare */
  const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = io.env;
  if (!token || !account) {
    add("Cloudflare", "Sign-in", "unknown", "Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID to read Cloudflare (docs/PROVISION.md).");
    return { items };
  }
  if (!ACCOUNT_ID.test(account)) {
    add("Cloudflare", "Sign-in", "unknown", "CLOUDFLARE_ACCOUNT_ID is not a 32-character account id (letters a to f and digits). Copy it from the dashboard.");
    return { items };
  }
  const base = acct(io);
  const plan = await workersPlan(io, base);
  add("Cloudflare", plan.name, plan.status, plan.next);
  const have = await cfCall(io, "GET", `${base}/workers/scripts/${worker}/secrets`);
  let names = [];
  try {
    names = parseWranglerRequired(io.readFile(join(siteDir, "wrangler.jsonc")) ?? "");
  } catch {
    unknown("Cloudflare", "Secret names", "wrangler.jsonc has no readable secrets.required");
  }
  if (!have.ok) {
    if (have.status === 404 || have.code === 10007) add("Cloudflare", `Worker ${worker}`, "missing", "Connect the repo in Cloudflare (Workers & Pages, Create) so Workers Builds makes the Worker.");
    else unknown("Cloudflare", `Worker ${worker}`, describeCf(have));
  } else {
    add("Cloudflare", `Worker ${worker}`, "set");
    const set = new Set((Array.isArray(have.result) ? have.result : []).map((s) => s.name));
    for (const n of names) add("Cloudflare", `Secret ${n} (production)`, set.has(n) ? "set" : "missing", `Run \`npx wrangler secret put ${n}\` in the site folder, or \`npm run provision -- --site <repo> --apply\`.`);
  }
  const previewNames = names.filter((n) => !["GITHUB_APP_PRIVATE_KEY", "ANTHROPIC_API_KEY", "TRY_IT_ANTHROPIC_API_KEY"].includes(n));
  add("Cloudflare", "Secrets for previews", "unknown", `Check by hand: Cloudflare has no read call this command could confirm. Run \`npx wrangler preview base-config secret list\` in the site folder and look for ${previewNames.join(", ")}.`);

  const widgets = await cfList(io, `${base}/challenges/widgets`);
  if (!widgets.ok) unknown("Cloudflare", "Turnstile widget", describeCf(widgets));
  else {
    const siteKey = config.contact?.turnstileSiteKey;
    const w = siteKey ? widgets.items.find((x) => x.sitekey === siteKey) : null;
    const domains = Array.isArray(w?.domains) ? w.domains : [];
    const sub = editor.workersSubdomain;
    const wanted = [host, ...(sub ? [`${sub}.workers.dev`] : [])];
    const lacking = wanted.filter((d) => !domains.includes(d));
    if (!siteKey) add("Cloudflare", "Turnstile widget", "missing", "contact.turnstileSiteKey is not set in site.config.ts.");
    else if (!w) add("Cloudflare", "Turnstile widget", "missing", `No widget has the site key ${siteKey}.`);
    else add("Cloudflare", "Turnstile widget (site key, domain and workers.dev host)", lacking.length === 0 ? "set" : "missing", `Add ${lacking.join(" and ")} to the widget's domains.`);
  }
  const zone = await cfCall(io, "GET", `/zones?name=${encodeURIComponent(host)}&account.id=${account}`);
  if (!zone.ok) unknown("Cloudflare", `Zone ${host}`, describeCf(zone));
  else {
    const z = Array.isArray(zone.result) ? zone.result[0] : null;
    add("Cloudflare", `Zone ${host} active`, z?.status === "active" ? "set" : "missing", z ? "Finish the nameserver change at the registrar." : "Add the domain to Cloudflare as a zone (DNS is yours to do).");
  }

  if (editor.enabled) {
    const kv = await cfList(io, `${base}/storage/kv/namespaces`);
    for (const [label, id] of [["OAUTH_KV", editor.kv?.oauth], ["EDITOR_KV", editor.kv?.editor]]) {
      if (!editor.kv) sectionGap("Editor", `KV namespace ${label}`, "editor.kv");
      else if (!kv.ok) unknown("Editor", `KV namespace ${label}`, describeCf(kv));
      else add("Editor", `KV namespace ${label}`, id && kv.items.some((n) => n.id === id) ? "set" : "missing", "Run `npm run provision -- --site <repo> --apply`, or make the namespace and put its id in site.config.ts.");
    }
    const sub = await cfCall(io, "GET", `${base}/workers/subdomain`);
    if (!sub.ok) unknown("Editor", "Workers subdomain", describeCf(sub));
    else add("Editor", "Workers subdomain matches site.config.ts", sub.result?.subdomain === editor.workersSubdomain ? "set" : "missing", `site.config.ts says "${editor.workersSubdomain}"; the account has "${sub.result?.subdomain}".`);
    const apps = await cfList(io, `${base}/access/apps`);
    if (!apps.ok) unknown("Editor", `Access application for ${host}/owner`, describeCf(apps));
    else {
      const app = apps.items.find((x) => x.domain === `${host}/owner`);
      if (!app) add("Editor", `Access application for ${host}/owner`, "missing", "Run `npm run provision -- --site <repo> --apply` once the zone is active.");
      else {
        if (!editor.access) sectionGap("Editor", "Access application AUD matches site.config.ts", "editor.access");
        else add("Editor", "Access application AUD matches site.config.ts", app.aud === editor.access.aud ? "set" : "missing", "Copy the application's AUD tag into editor.access.aud in site.config.ts.");
        const pol = await cfCall(io, "GET", `${base}/access/apps/${app.id}/policies`);
        if (!pol.ok || !Array.isArray(pol.result)) unknown("Editor", "Access allow list", describeCf(pol));
        else {
          const emails = new Set(pol.result.flatMap((p) => (Array.isArray(p.include) ? p.include : []).map((i) => String(i.email?.email ?? "").toLowerCase()).filter(Boolean)));
          const want = new Set((Array.isArray(editor.ownerEmails) ? editor.ownerEmails : []).map((e) => String(e).toLowerCase()));
          const lacking = [...want].filter((e) => !emails.has(e));
          const extra = [...emails].filter((e) => !want.has(e));
          add("Editor", "Access allow list equals ownerEmails", lacking.length === 0 && extra.length === 0 ? "set" : "missing", `${lacking.length ? `Add ${lacking.join(", ")} to the Access policy. ` : ""}${extra.length ? `Remove ${extra.join(", ")} from the Access policy (or add to ownerEmails).` : ""}`.trim());
        }
      }
    }
    if (editor.uploads?.enabled) {
      const bucket = editor.uploads.bucket;
      if (typeof bucket !== "string" || !NAME.test(bucket)) unknown("Editor", "R2 bucket", "editor.uploads.bucket is not a usable bucket name");
      else {
        const found = await cfCall(io, "GET", `${base}/r2/buckets/${bucket}`);
        if (found.code === 10042) add("Editor", "R2 turned on", "missing", "R2 is not turned on for this Cloudflare account. Turn it on once in the dashboard (R2, it asks for a payment card).");
        else if (!found.ok && found.status !== 404) unknown("Editor", "R2", describeCf(found));
        else {
          add("Editor", "R2 turned on", "set");
          add("Editor", `R2 bucket ${bucket}`, found.ok ? "set" : "missing", "Run `npm run provision -- --site <repo> --apply`.");
          if (found.ok) {
            const life = await cfCall(io, "GET", `${base}/r2/buckets/${bucket}/lifecycle`);
            if (!life.ok && life.status !== 404) unknown("Editor", "Bucket 31-day rule", describeCf(life));
            else {
              const rules = life.ok && Array.isArray(life.result?.rules) ? life.result.rules : [];
              const rule = rules.find((r) => r.id === "expire-inbox");
              add("Editor", "Bucket 31-day rule", rule?.deleteObjectsTransition?.condition?.maxAge === THIRTY_ONE_DAYS ? "set" : "missing", "Run `npm run provision -- --site <repo> --apply`.");
            }
          }
        }
      }
    }
  }
  return { items };
}

const MARK = { set: "set    ", missing: "MISSING", unknown: "unknown" };

export function formatCheck(items) {
  const lines = [];
  let area = null;
  for (const it of items) {
    if (it.area !== area) {
      area = it.area;
      lines.push("", `${area}`);
    }
    lines.push(`  ${MARK[it.status]}  ${it.name}`);
    if (it.next && it.status !== "set") lines.push(`           next: ${it.next}`);
  }
  const counts = { set: 0, missing: 0, unknown: 0 };
  for (const it of items) counts[it.status]++;
  lines.push("", `${counts.set} set, ${counts.missing} missing, ${counts.unknown} unknown.`);
  return lines.join("\n").replace(/^\n/, "");
}
