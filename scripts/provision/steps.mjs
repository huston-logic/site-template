// The steps of `npm run provision` (docs/superpowers/specs/2026-12-20-provision-design.md, section 3). Every step is "read, then
// create only what is missing". The same code serves the dry run (mode "dry": the io is readOnly, so a create cannot happen) and
// `--apply`. A secret lives in one variable between a prompt (or an API answer) and Wrangler's stdin.
import { join } from "node:path";
import { acct, cfCall, cfList, describeCf } from "./cf-api.mjs";
import { setConfigValues } from "./config-edit.mjs";
import { guardWrangler, readOnly } from "./io.mjs";
import { reserveIds } from "./register.mjs";

export const TEMPLATE = "huston-logic/site-template";
export const PRODUCTION_ONLY = ["GITHUB_APP_PRIVATE_KEY", "ANTHROPIC_API_KEY", "TRY_IT_ANTHROPIC_API_KEY"];
/** Secrets that are whole key files: asked for as a path, read whole, piped to Wrangler. */
export const FILE_SECRETS = {
  GITHUB_APP_PRIVATE_KEY: { file: "the GitHub App's .pem key file", doc: "docs/EDITING.md (b)" },
  GOOGLE_SERVICE_ACCOUNT_KEY: { file: "the service account's .json key file", doc: "docs/SECRETS.md" },
};
export const R2_OFF = "R2 is not turned on for this Cloudflare account. Turn it on once in the dashboard (R2, it asks for a payment card), then run this again.";
const RULESET_DROP = ["id", "node_id", "_links", "created_at", "updated_at", "source", "source_type", "current_user_can_bypass"];
const LABEL = { name: "owner-request", color: "d93f0b", description: "A request the AI could not fill" };
const BRANCH = "chore/provision";
const MIN_NODE = [22, 19];
const ACCOUNT_ID = /^[0-9a-f]{32}$/;
/** The only files this command ever stages: site.config.ts and what `npm run sync:config` writes from it. */
export const WRITTEN_FILES = ["site.config.ts", "wrangler.jsonc", "public/_headers", "src/app/palette.css", "src/lib/fonts.ts", "src/forms/registry.generated.ts", "src/blocks/contact-path.generated.ts"];
const NPM_CI = ["--yes", "npm@10.9.9", "ci"];

const decode = (content) => Buffer.from(String(content ?? "").replace(/\n/g, ""), "base64").toString("utf8");
const encode = (text) => Buffer.from(text, "utf8").toString("base64");
const ghMessage = (r) => (r.json && typeof r.json.message === "string" ? `: ${r.json.message.slice(0, 100)}` : "");
const tail = (text, n = 15) => String(text ?? "").trim().split("\n").slice(-n).join("\n");

/** A typed key-file path as a plain path, or null when it does not look like one (a pasted key, JSON, a line break, a long text). */
function asPath(text, home) {
  if (text.length > 1024 || /-----BEGIN|[{}\r\n\0]/.test(text)) return null;
  let path = text.replace(/^(["'])(.*)\1$/, "$2").replace(/\\ /g, " ");
  if (!/^[\w .\/~@+(),-]+$/.test(path)) return null;
  path = path.replace(/^~(?=\/|$)/, home ?? "~");
  return path;
}

/** wrangler.jsonc is JSON with whole-line // comments. */
export function parseWranglerRequired(text) {
  const json = JSON.parse(text.split("\n").filter((l) => !l.trim().startsWith("//")).join("\n"));
  const names = json?.secrets?.required;
  if (!Array.isArray(names)) throw new Error("wrangler.jsonc has no secrets.required list");
  return names.filter((n) => typeof n === "string");
}

function makeCtx({ answers, io, mode, templateRoot, siteDir, today, sleep, org }) {
  const report = { done: [], already: [], wouldDo: [], leftForYou: [] };
  const ctx = {
    a: answers,
    raw: io,
    io: mode === "apply" ? io : readOnly(io),
    apply: mode === "apply",
    templateRoot,
    siteDir,
    today,
    sleep,
    org,
    full: `${org}/${answers.repo}`,
    host: answers.domain,
    report,
    gh: false,
    cf: false,
    repo: null,
    ids: null,
    turnstile: null,
    kv: {},
    app: null,
    aud: null,
    team: null,
    subdomain: null,
    bucketReady: false,
    done: (t) => report.done.push(t),
    already: (t) => report.already.push(t),
    would: (t) => report.wouldDo.push(t),
    left(text, doc) {
      if (!report.leftForYou.some((x) => x.text === text)) report.leftForYou.push({ text, doc });
    },
  };
  return ctx;
}

async function preflight(ctx) {
  const tools = [
    ["node", ["--version"], "Install Node 22.19 or newer (https://nodejs.org)"],
    ["git", ["--version"], "Install git"],
    ["gh", ["--version"], "Install the GitHub CLI (https://cli.github.com) and run `gh auth login`"],
  ];
  for (const [cmd, args, fix] of tools) {
    const r = await ctx.io.run(cmd, args, {});
    if (r.code !== 0) {
      if (ctx.apply) throw new Error(`${cmd} is not working here. ${fix}.`);
      ctx.left(`${fix} (${cmd} was not found).`, "docs/PROVISION.md");
    } else if (cmd === "node") {
      const [maj, min] = String(r.stdout).replace(/^v/, "").split(".").map(Number);
      if (maj < MIN_NODE[0] || (maj === MIN_NODE[0] && min < MIN_NODE[1])) {
        if (ctx.apply) throw new Error(`Node ${MIN_NODE.join(".")} or newer is needed (this is ${String(r.stdout).trim()}).`);
        ctx.left(`Use Node ${MIN_NODE.join(".")} or newer (this is ${String(r.stdout).trim()}).`, "docs/PROVISION.md");
      }
    }
  }
  const u = await ctx.io.gh("GET", "user");
  if (u.status === 200 && u.json?.login) ctx.gh = true;
  else if (ctx.apply) throw new Error("GitHub: not signed in. Run `gh auth login`, then run this again.");
  else ctx.left("Not signed in to GitHub (gh): the GitHub steps were not read. Run `gh auth login`.", "docs/PROVISION.md");

  const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = ctx.io.env;
  if (!token || !account) {
    const why = "Not signed in to Cloudflare: set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID (docs/PROVISION.md has the smallest permissions). The Cloudflare steps were not read.";
    if (ctx.apply) throw new Error(why);
    ctx.left(why, "docs/PROVISION.md");
  } else if (!ACCOUNT_ID.test(account)) {
    const why = "CLOUDFLARE_ACCOUNT_ID is not a 32-character account id (letters a to f and digits). Copy it from the dashboard (Workers & Pages overview, right side). The Cloudflare steps were not read.";
    if (ctx.apply) throw new Error(why);
    ctx.left(why, "docs/PROVISION.md");
  } else {
    let v = await cfCall(ctx.io, "GET", "/user/tokens/verify");
    if (!v.ok) {
      const viaAccount = await cfCall(ctx.io, "GET", `${acct(ctx.io)}/tokens/verify`);
      if (viaAccount.ok) v = viaAccount;
    }
    if (v.ok) ctx.cf = true;
    else if (ctx.apply) throw new Error(`Cloudflare: the token did not verify (${describeCf(v)}).`);
    else ctx.left(`Not signed in to Cloudflare: the token did not verify (${describeCf(v)}). The Cloudflare steps were not read.`, "docs/PROVISION.md");
  }
}

/* ------------------------------ GitHub ------------------------------ */

async function repoStep(ctx) {
  const { a, full, io } = ctx;
  if (!ctx.gh) return ctx.would(`Create ${full} from ${TEMPLATE} (not read: GitHub is not signed in)`);
  const r = await io.gh("GET", `repos/${full}`);
  if (r.status === 200) {
    if (r.json?.template_repository?.full_name !== TEMPLATE) {
      throw new Error(`${full} exists but was not made from ${TEMPLATE}. Pick another repo name, or remove that repo by hand if it is a leftover. Stopping.`);
    }
    ctx.repo = r.json;
    return ctx.already(`Repo ${full} (made from the template)`);
  }
  if (r.status !== 404) {
    const why = `could not read ${full} (HTTP ${r.status}${ghMessage(r)})`;
    if (ctx.apply) throw new Error(`${why}.`);
    ctx.left(`Not read: ${why}. Check your gh sign-in and access to ${ctx.org}.`, "docs/PROVISION.md");
    return ctx.would(`Create ${full} from ${TEMPLATE} (not read: ${full} could not be read)`);
  }
  if (!ctx.apply) return ctx.would(`Create ${full} from ${TEMPLATE} (${a.private ? "private" : "public"})`);
  const g = await io.gh("POST", `repos/${TEMPLATE}/generate`, { owner: ctx.org, name: a.repo, private: a.private, include_all_branches: false });
  if (g.status !== 200 && g.status !== 201) throw new Error(`could not create ${full} from the template (HTTP ${g.status}${ghMessage(g)}).`);
  ctx.repo = g.json && typeof g.json === "object" ? g.json : { full_name: full, private: a.private };
  ctx.done(`Created ${full} from the template`);
}

const needRepo = (ctx, label) => {
  if (ctx.repo) return true;
  ctx.would(`${label} (after the repo exists${ctx.gh ? "" : "; not read: GitHub is not signed in"})`);
  return false;
};

async function autoMergeStep(ctx) {
  if (!needRepo(ctx, "Allow auto-merge")) return;
  if (ctx.repo.allow_auto_merge === true) return ctx.already("Auto-merge is allowed");
  if (!ctx.apply) return ctx.would("Allow auto-merge on the repo");
  const r = await ctx.io.gh("PATCH", `repos/${ctx.full}`, { allow_auto_merge: true });
  if (r.status !== 200) throw new Error(`could not allow auto-merge (HTTP ${r.status}${ghMessage(r)}).`);
  ctx.done("Allowed auto-merge");
}

async function rulesetStep(ctx) {
  if (!needRepo(ctx, 'Create the "Protect main" ruleset')) return;
  if (ctx.repo.private === true) {
    return ctx.left('The "Protect main" ruleset and the CodeQL rule are not set: a private repo needs a paid GitHub plan (Team). Make the repo public or upgrade, then run this again.', "docs/HOSTING.md");
  }
  const list = await ctx.io.gh("GET", `repos/${ctx.full}/rulesets`);
  if (list.status !== 200 || !Array.isArray(list.json)) return ctx.left(`Could not read the repo's rulesets (HTTP ${list.status}${ghMessage(list)}): check "Protect main" by hand.`, "docs/PROVISION.md");
  if (list.json.some((r) => r.name === "Protect main")) return ctx.already('Ruleset "Protect main"');
  if (!ctx.apply) return ctx.would('Create the "Protect main" ruleset (four checks and CodeQL)');
  const text = ctx.io.readFile(join(ctx.templateRoot, "docs/ruleset-protect-main.json"));
  if (text === null) throw new Error("docs/ruleset-protect-main.json was not found in the template.");
  const body = JSON.parse(text);
  for (const k of RULESET_DROP) delete body[k];
  const r = await ctx.io.gh("POST", `repos/${ctx.full}/rulesets`, body);
  if (r.status !== 201 && r.status !== 200) throw new Error(`could not create the ruleset (HTTP ${r.status}${ghMessage(r)}).`);
  ctx.done('Created the "Protect main" ruleset');
}

async function labelStep(ctx) {
  if (!needRepo(ctx, "Create the owner-request label")) return;
  const list = await ctx.io.gh("GET", `repos/${ctx.full}/labels?per_page=100`);
  if (list.status !== 200 || !Array.isArray(list.json)) return ctx.left(`Could not read the repo's labels (HTTP ${list.status}${ghMessage(list)}).`, "docs/PROVISION.md");
  if (list.json.some((l) => l.name === LABEL.name)) return ctx.already("Label owner-request");
  if (!ctx.apply) return ctx.would("Create the owner-request label");
  const r = await ctx.io.gh("POST", `repos/${ctx.full}/labels`, LABEL);
  if (r.status !== 201 && r.status !== 200) throw new Error(`could not create the label (HTTP ${r.status}${ghMessage(r)}).`);
  ctx.done("Created the owner-request label");
}

async function watchStep(ctx) {
  if (!needRepo(ctx, "Watch the repo (all activity)")) return;
  const r = await ctx.io.gh("GET", `repos/${ctx.full}/subscription`);
  if (r.status === 200 && r.json?.subscribed === true) return ctx.already("Watching the repo");
  if (r.status !== 200 && r.status !== 404) return ctx.left(`Could not read whether you watch the repo (HTTP ${r.status}).`, "docs/PROVISION.md");
  if (!ctx.apply) return ctx.would("Watch the repo (all activity)");
  const p = await ctx.io.gh("PUT", `repos/${ctx.full}/subscription`, { subscribed: true });
  if (p.status !== 200 && p.status !== 201) throw new Error(`could not watch the repo (HTTP ${p.status}${ghMessage(p)}).`);
  ctx.done("Watching the repo");
}

async function alertsStep(ctx) {
  if (!needRepo(ctx, "Turn on Dependabot alerts")) return;
  const r = await ctx.io.gh("GET", `repos/${ctx.full}/vulnerability-alerts`);
  if (r.status === 204) return ctx.already("Dependabot alerts are on");
  if (r.status !== 404) return ctx.left(`Could not read Dependabot alerts (HTTP ${r.status}).`, "docs/PROVISION.md");
  if (!ctx.apply) return ctx.would("Turn on Dependabot alerts");
  const p = await ctx.io.gh("PUT", `repos/${ctx.full}/vulnerability-alerts`);
  if (p.status !== 204 && p.status !== 200) throw new Error(`could not turn on Dependabot alerts (HTTP ${p.status}${ghMessage(p)}).`);
  ctx.done("Turned on Dependabot alerts");
}

async function codeScanningStep(ctx) {
  if (!ctx.repo) return;
  const r = await ctx.io.gh("GET", `repos/${ctx.full}/code-scanning/default-setup`);
  if (r.status !== 200) return ctx.left(`Could not read CodeQL's default setup (HTTP ${r.status}): make sure it is off in Settings, Code security.`, "docs/PROVISION.md");
  if (r.json?.state === "not-configured") return ctx.already("CodeQL default setup is off (the workflow runs CodeQL)");
  ctx.left("CodeQL default setup is on. Turn it off in the repo's Settings, Code security: the template's own CodeQL workflow is the one the ruleset waits for.", "docs/HOSTING.md");
}

/* ---------------------------- the register ---------------------------- */

async function registerStep(ctx) {
  const { a, io } = ctx;
  if (!ctx.gh) return ctx.would("Reserve rate-limit ids in docs/HOSTING.md and open a PR on the template (not read: GitHub is not signed in)");
  const branch = `provision/hosting-${a.workerName}`;
  const open = await io.gh("GET", `repos/${TEMPLATE}/pulls?head=huston-logic:${branch}&state=open`);
  const openPr = open.status === 200 && Array.isArray(open.json) && open.json.length > 0 ? open.json[0] : null;
  // A branch from an earlier, interrupted run: build on it instead of creating it again.
  const branchRef = await io.gh("GET", `repos/${TEMPLATE}/git/ref/heads/${branch}`);
  const branchExists = branchRef.status === 200;
  const file = await io.gh("GET", `repos/${TEMPLATE}/contents/docs/HOSTING.md?ref=${branchExists ? branch : "main"}`);
  if (file.status !== 200 || !file.json?.content) {
    return ctx.left(`Could not read docs/HOSTING.md on the template (HTTP ${file.status}): pick this site's three rate-limit ids by hand.`, "docs/HOSTING.md");
  }
  const md = decode(file.json.content);
  const res = reserveIds(md, { site: a.businessName, workerName: a.workerName, today: ctx.today });
  const known = res.ids.production !== null && res.ids.preview !== null;
  ctx.ids = known ? res.ids : null;
  const label = `${res.ids.production}, ${res.ids.preview}, ${res.ids.editor ?? "(no editor id)"}`;
  const makePr = async () => {
    const pr = await io.gh("POST", `repos/${TEMPLATE}/pulls`, {
      title: `docs: reserve rate-limit ids for ${a.workerName}`,
      head: branch,
      base: "main",
      body: `Needs your eyes: none\n\nOwner note: none\n\nReserves rate-limit ids ${label} for \`${a.workerName}\` in docs/HOSTING.md. Opened by \`npm run provision\`.`,
    });
    if (pr.status !== 201 && pr.status !== 200) throw new Error(`could not open the register PR (HTTP ${pr.status}${ghMessage(pr)}).`);
    return pr.json?.number;
  };
  if (res.reused) {
    if (!known) ctx.left(`The register row for ${a.workerName} has no production and preview ids: fix docs/HOSTING.md by hand.`, "docs/HOSTING.md");
    if (branchExists && !openPr) {
      // The row is only on the branch: it needs a pull request unless main already holds it.
      const onMain = await io.gh("GET", `repos/${TEMPLATE}/contents/docs/HOSTING.md?ref=main`);
      let mainHas = false;
      try {
        mainHas = onMain.status === 200 && onMain.json?.content ? reserveIds(decode(onMain.json.content), { site: a.businessName, workerName: a.workerName, today: ctx.today }).reused : false;
      } catch {
        mainHas = false;
      }
      if (!mainHas) {
        if (!ctx.apply) return ctx.would(`Open a PR on ${TEMPLATE} for the branch ${branch}, which holds the rate-limit ids ${label}`);
        return ctx.done(`Rate-limit ids ${label} were on ${branch}; opened PR #${await makePr()} on ${TEMPLATE}`);
      }
    }
    return ctx.already(`Rate-limit ids ${label} are in the register${openPr ? ` (PR #${openPr.number} is open)` : ""}`);
  }
  if (!ctx.apply) return ctx.would(`Reserve rate-limit ids ${label} in docs/HOSTING.md and open a PR on ${TEMPLATE}`);
  if (!branchExists) {
    const main = await io.gh("GET", `repos/${TEMPLATE}/git/ref/heads/main`);
    const sha = main.json?.object?.sha;
    if (main.status !== 200 || !sha) throw new Error(`could not read the template's main branch (HTTP ${main.status}).`);
    const ref = await io.gh("POST", `repos/${TEMPLATE}/git/refs`, { ref: `refs/heads/${branch}`, sha });
    if (ref.status !== 201 && ref.status !== 200) throw new Error(`could not create the branch ${branch} (HTTP ${ref.status}${ghMessage(ref)}).`);
  }
  const put = await io.gh("PUT", `repos/${TEMPLATE}/contents/docs/HOSTING.md`, {
    message: `docs: reserve rate-limit ids for ${a.workerName}`,
    content: encode(res.md),
    sha: file.json.sha,
    branch,
  });
  if (put.status !== 200 && put.status !== 201) throw new Error(`could not update docs/HOSTING.md (HTTP ${put.status}${ghMessage(put)}).`);
  const number = openPr ? openPr.number : await makePr();
  ctx.done(`Reserved rate-limit ids ${label} (PR #${number} on ${TEMPLATE})`);
}

/* ---------------------------- Cloudflare ---------------------------- */

async function cloudflareReads(ctx) {
  const { a, io } = ctx;
  if (!ctx.cf) return ctx.would("Read the Cloudflare account: workers subdomain, zone, Zero Trust, R2 (not read: Cloudflare is not signed in)");
  const base = acct(io);
  const sub = await cfCall(io, "GET", `${base}/workers/subdomain`);
  if (sub.ok && typeof sub.result?.subdomain === "string") {
    ctx.subdomain = sub.result.subdomain;
    ctx.already(`Workers subdomain ${ctx.subdomain}.workers.dev`);
  } else ctx.left(`Could not read the account's workers.dev subdomain (${describeCf(sub)}). Check it in the dashboard (Workers & Pages).`, "docs/HOSTING.md");

  const zone = await cfCall(io, "GET", `/zones?name=${encodeURIComponent(a.domain)}&account.id=${io.env.CLOUDFLARE_ACCOUNT_ID}`);
  if (!zone.ok) ctx.left(`Could not read the zone for ${a.domain} (${describeCf(zone)}).`, "docs/HOSTING.md");
  else if (!Array.isArray(zone.result) || zone.result.length === 0) {
    ctx.left(`Add ${a.domain} to Cloudflare as a zone and point its nameservers at Cloudflare (DNS: this command never touches it). The Access app waits for it.`, "docs/HOSTING.md");
  } else if (zone.result[0].status === "active") {
    ctx.zoneActive = true;
    ctx.already(`Zone ${a.domain} is active`);
  } else ctx.left(`The zone ${a.domain} is ${zone.result[0].status}: finish the nameserver change at the registrar. The Access app waits for it.`, "docs/HOSTING.md");

  if (!a.editor) return;
  const org = await cfCall(io, "GET", `${base}/access/organizations`);
  const auth = org.ok ? org.result?.auth_domain : null;
  if (typeof auth === "string" && auth.endsWith(".cloudflareaccess.com")) {
    ctx.team = auth.slice(0, -".cloudflareaccess.com".length);
    ctx.already(`Zero Trust team ${ctx.team}`);
  } else ctx.left(`Zero Trust is not set up on this account (or could not be read: ${describeCf(org)}). Set it up once in the dashboard (Zero Trust), then run this again.`, "docs/EDITING.md (d)");
  const idps = await cfList(io, `${base}/access/identity_providers`);
  const otp = idps.ok ? idps.items.find((p) => p.type === "onetimepin") : null;
  if (otp) {
    ctx.otpId = otp.id;
    ctx.already("Login method One-time PIN is on");
  } else ctx.left("Turn on the One-time PIN login method in Zero Trust (Settings, Authentication). The Access app waits for it.", "docs/EDITING.md (d)");

  if (a.uploads) {
    const r2 = await cfCall(io, "GET", `${base}/r2/buckets/${a.workerName}-uploads`);
    if (r2.ok) {
      ctx.r2On = true;
      ctx.bucketExists = true;
    } else if (r2.code === 10042) ctx.left(R2_OFF, "docs/EDITING.md (h)");
    else if (r2.status === 404) {
      ctx.r2On = true;
      ctx.bucketExists = false;
    } else ctx.left(`Could not read R2 (${describeCf(r2)}).`, "docs/EDITING.md (h)");
  }
}

async function turnstileStep(ctx) {
  const { a, io } = ctx;
  if (!ctx.cf) return;
  const base = acct(io);
  const list = await cfList(io, `${base}/challenges/widgets`);
  if (!list.ok) return ctx.left(`Could not read Turnstile widgets (${describeCf(list)}).`, "docs/HOSTING.md");
  const found = list.items.find((w) => w.name === a.workerName);
  if (found) {
    ctx.turnstile = { sitekey: found.sitekey, secret: null };
    return ctx.already(`Turnstile widget ${a.workerName}`);
  }
  if (!ctx.subdomain) return ctx.left("The Turnstile widget was not made: the workers.dev subdomain is unknown (see above).", "docs/HOSTING.md");
  if (!ctx.apply) return ctx.would(`Create the Turnstile widget ${a.workerName} (${a.domain} and ${ctx.subdomain}.workers.dev)`);
  const r = await cfCall(io, "POST", `${base}/challenges/widgets`, { name: a.workerName, domains: [a.domain, `${ctx.subdomain}.workers.dev`], mode: "managed" });
  if (!r.ok || typeof r.result?.sitekey !== "string") throw new Error(`could not create the Turnstile widget (${describeCf(r)}).`);
  ctx.turnstile = { sitekey: r.result.sitekey, secret: typeof r.result.secret === "string" ? r.result.secret : null };
  ctx.done(`Created the Turnstile widget ${a.workerName}`);
}

async function kvStep(ctx) {
  const { a, io } = ctx;
  if (!ctx.cf || !a.editor) return;
  const base = acct(io);
  const list = await cfList(io, `${base}/storage/kv/namespaces`);
  if (!list.ok) return ctx.left(`Could not read KV namespaces (${describeCf(list)}).`, "docs/EDITING.md (c)");
  for (const [key, suffix] of [["oauth", "oauth"], ["editor", "editor"]]) {
    const title = `${a.workerName}-${suffix}`;
    const found = list.items.find((n) => n.title === title);
    if (found) {
      ctx.kv[key] = found.id;
      ctx.already(`KV namespace ${title}`);
    } else if (!ctx.apply) ctx.would(`Create the KV namespace ${title}`);
    else {
      const r = await cfCall(io, "POST", `${base}/storage/kv/namespaces`, { title });
      if (!r.ok || typeof r.result?.id !== "string") throw new Error(`could not create the KV namespace ${title} (${describeCf(r)}).`);
      ctx.kv[key] = r.result.id;
      ctx.done(`Created the KV namespace ${title}`);
    }
  }
}

async function bucketStep(ctx) {
  const { a, io } = ctx;
  if (!ctx.cf || !a.editor || !a.uploads || !ctx.r2On) return;
  const name = `${a.workerName}-uploads`;
  const base = `${acct(io)}/r2/buckets`;
  if (ctx.bucketExists) {
    ctx.bucketReady = true;
    ctx.already(`R2 bucket ${name}`);
  } else if (!ctx.apply) ctx.would(`Create the R2 bucket ${name}`);
  else {
    const r = await cfCall(io, "POST", base, { name });
    if (!r.ok) throw new Error(`could not create the R2 bucket ${name} (${describeCf(r)}).`);
    ctx.bucketReady = true;
    ctx.done(`Created the R2 bucket ${name}`);
  }
  const life = await cfCall(io, "GET", `${base}/${name}/lifecycle`);
  let rules = [];
  if (life.ok) rules = Array.isArray(life.result?.rules) ? life.result.rules : [];
  else if (life.status !== 404 && ctx.bucketReady) return ctx.left(`Could not read the bucket's 31-day rule (${describeCf(life)}).`, "docs/EDITING.md (i)");
  const existingRule = rules.find((r) => r.id === "expire-inbox");
  if (existingRule) {
    if (existingRule.deleteObjectsTransition?.condition?.maxAge !== 2678400) ctx.left("The bucket's expire-inbox rule is not 31 days (2678400 seconds). Fix it in the dashboard (R2, the bucket, Settings).", "docs/EDITING.md (i)");
    return ctx.already("The 31-day expiry rule on the bucket");
  }
  if (!ctx.apply || !ctx.bucketReady) return ctx.would("Add the 31-day expiry rule (expire-inbox) to the bucket");
  const rule = { id: "expire-inbox", enabled: true, conditions: { prefix: "" }, deleteObjectsTransition: { condition: { type: "Age", maxAge: 2678400 } } };
  const put = await cfCall(io, "PUT", `${base}/${name}/lifecycle`, { rules: [...rules, rule] });
  if (!put.ok) throw new Error(`could not set the bucket's 31-day rule (${describeCf(put)}).`);
  ctx.done("Added the 31-day expiry rule to the bucket");
}

async function accessStep(ctx) {
  const { a, io } = ctx;
  if (!ctx.cf || !a.editor) return;
  const domain = `${a.domain}/owner`;
  const apps = await cfList(io, `${acct(io)}/access/apps`);
  if (!apps.ok) return ctx.left(`Could not read Access applications (${describeCf(apps)}).`, "docs/EDITING.md (d)");
  const found = apps.items.find((x) => x.domain === domain);
  if (found) {
    ctx.aud = found.aud ?? null;
    return ctx.already(`Access application for ${domain}`);
  }
  const waiting = [];
  if (!ctx.zoneActive) waiting.push("the zone is not active yet");
  if (!ctx.team) waiting.push("Zero Trust is not set up");
  if (!ctx.otpId) waiting.push("One-time PIN is not on");
  if (a.ownerEmails.length === 0) waiting.push("there are no owner emails in the answers");
  if (waiting.length > 0) return ctx.left(`The Access application for ${domain} was not made: ${waiting.join(", ")}. Run this again when that is done.`, "docs/EDITING.md (d)");
  if (!ctx.apply) return ctx.would(`Create the Access application for ${domain} (One-time PIN, ${a.ownerEmails.length} owner email${a.ownerEmails.length === 1 ? "" : "s"})`);
  const r = await cfCall(io, "POST", `${acct(io)}/access/apps`, {
    name: `${a.businessName} owner`,
    domain,
    type: "self_hosted",
    allowed_idps: [ctx.otpId],
    auto_redirect_to_identity: true,
    session_duration: "24h",
    policies: [{ name: "Owners", decision: "allow", include: a.ownerEmails.map((email) => ({ email: { email } })) }],
  });
  if (!r.ok || typeof r.result?.aud !== "string") throw new Error(`could not create the Access application (${describeCf(r)}).`);
  ctx.aud = r.result.aud;
  ctx.done(`Created the Access application for ${domain}`);
}

/* --------------------------- the GitHub App --------------------------- */

async function appStep(ctx) {
  const { a, io } = ctx;
  if (!a.editor) return;
  if (!a.appSlug) {
    return ctx.left("Create the site's GitHub App (five permissions, no webhook, this repo only), then put its slug in the answers and run this again.", "docs/EDITING.md (a, b)");
  }
  if (!ctx.gh) return;
  const app = await io.gh("GET", `apps/${a.appSlug}`);
  let inst = { status: 0, json: null };
  let found = null;
  for (let page = 1; page <= 50; page++) {
    inst = await io.gh("GET", `orgs/${ctx.org}/installations?per_page=100&page=${page}`);
    if (inst.status !== 200) break;
    const list = Array.isArray(inst.json?.installations) ? inst.json.installations : [];
    found = list.find((i) => i.app_slug === a.appSlug) ?? null;
    if (found || list.length < 100) break;
  }
  if (app.status === 200 && app.json?.id && found?.id) {
    ctx.app = { appId: String(app.json.id), installationId: String(found.id), botLogin: `${a.appSlug}[bot]` };
    ctx.already(`GitHub App ${a.appSlug} (id and installation read)`);
  } else ctx.left(`Could not read the GitHub App "${a.appSlug}" and its installation on ${ctx.org} (HTTP ${app.status} and ${inst.status}). Check its slug and that it is installed on ${ctx.full} only.`, "docs/EDITING.md (a, b)");
}

/* ------------------------------ the site PR ------------------------------ */

export function buildValues(ctx) {
  const a = ctx.a;
  const v = { businessName: a.businessName, url: `https://${a.domain}`, workerName: a.workerName, destination: a.destination };
  if (a.destination === "sheet") v.sheetWriter = a.sheetWriter;
  else v.pipelineUrl = a.pipelineUrl;
  if (a.siteEmail) v.siteEmail = a.siteEmail;
  if (a.schedulerUrl) v.schedulerUrl = a.schedulerUrl;
  if (ctx.turnstile?.sitekey) v.turnstileSiteKey = ctx.turnstile.sitekey;
  if (ctx.ids) v.rateLimitIds = { production: String(ctx.ids.production), preview: String(ctx.ids.preview) };
  let editorEnabled = false;
  if (a.editor) {
    const ed = { ownerEmails: a.ownerEmails, github: { owner: ctx.org, repo: a.repo } };
    if (ctx.team) ed.teamDomain = ctx.team;
    if (ctx.aud) ed.aud = ctx.aud;
    if (ctx.subdomain) ed.workersSubdomain = ctx.subdomain;
    if (ctx.ids && ctx.ids.editor !== null && ctx.ids.editor !== undefined) ed.rateLimitId = String(ctx.ids.editor);
    if (ctx.kv.oauth || ctx.kv.editor) ed.kv = { ...(ctx.kv.oauth ? { oauth: ctx.kv.oauth } : {}), ...(ctx.kv.editor ? { editor: ctx.kv.editor } : {}) };
    if (ctx.app) ed.github = { ...ed.github, ...ctx.app };
    if (a.uploads) ed.uploads = { bucket: `${a.workerName}-uploads` };
    editorEnabled = Boolean(
      a.ownerEmails.length > 0 && ed.teamDomain && ed.aud && ed.kv?.oauth && ed.kv?.editor && ed.workersSubdomain && ed.rateLimitId && ctx.app && (!a.uploads || ctx.bucketReady),
    );
    // Written even while the editor stays off: the template's default is Edit mode on, so a no must be in the file for later.
    ed.editModeEnabled = a.editMode;
    if (editorEnabled) {
      ed.enabled = true;
      ed.signInLink = a.signInLink;
      ed.aiEnabled = a.ai && a.editMode;
      if (a.uploads) ed.uploads.enabled = true;
    }
    v.editor = ed;
  }
  return { values: v, editorEnabled };
}

/** What `git status` shows, split into this command's own files and everything else (names only; ignored files never show). */
async function treeState(io, cwd) {
  const status = await io.git(["status", "--porcelain", "-uall"], { cwd });
  if (status.code !== 0) throw new Error(`git status failed in ${cwd} (exit ${status.code}).`);
  const own = [];
  const stray = [];
  for (const line of String(status.stdout).split("\n")) {
    if (line.trim() === "") continue;
    const name = line.slice(3).trim().replace(/^"(.*)"$/, "$1");
    if (WRITTEN_FILES.includes(name) && !line.startsWith("??") && !line.includes(" -> ")) own.push(name);
    else stray.push(name);
  }
  return { own, stray };
}

const strayMessage = (dir, stray) => `${dir} has files this command does not write: ${stray.join(", ")}. Nothing was committed. Keep or delete them yourself, then run this again.`;

/** Parses an origin URL (https, git@ or ssh form, with or without .git) into "org/repo", or null. */
export function repoOfRemote(url) {
  const m = /^(?:https:\/\/(?:[^@/\s]+@)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/.exec(String(url).trim());
  return m ? `${m[1]}/${m[2]}`.toLowerCase() : null;
}

async function sitePrStep(ctx) {
  const { a, io, siteDir, full } = ctx;
  if (!ctx.repo) return ctx.would(`Write the site's values into site.config.ts and open a pull request on ${full} (after the repo exists${a.editor ? `; Edit mode ${a.editMode ? "on" : "off"} once the editor is on` : ""})`);
  const { values, editorEnabled } = buildValues(ctx);
  if (!ctx.apply) {
    return ctx.would(`Write the site's values into site.config.ts, run sync:config and check:fast, and open a pull request on ${full} (editor ${a.editor ? (editorEnabled ? `on, Edit mode ${a.editMode ? "on" : "off"}` : "stays off until every editor value is known") : "off"})`);
  }
  if (!ctx.ids) {
    return ctx.left("The site's pull request was not made: the rate-limit ids are not known yet (see above). Run this again once they are.", "docs/HOSTING.md");
  }
  const cwd = siteDir;
  const restore = async () => {
    await io.git(["checkout", "--", ...WRITTEN_FILES], { cwd });
  };
  if (!io.exists(siteDir)) {
    let r = { code: 1 };
    for (let i = 0; i < 5; i++) {
      r = await io.git(["clone", `https://github.com/${full}.git`, siteDir], {});
      if (r.code === 0) break;
      await ctx.sleep(3000);
    }
    if (r.code !== 0) throw new Error(`git clone of ${full} failed (exit ${r.code}). GitHub may still be making the repo: run this again in a minute.`);
  } else {
    const rem = await io.git(["remote", "get-url", "origin"], { cwd });
    if (repoOfRemote(rem.stdout) !== full.toLowerCase()) throw new Error(`${siteDir} exists but is not a clone of ${full}. Stopping.`);
    const before = await treeState(io, cwd);
    if (before.stray.length > 0) throw new Error(strayMessage(siteDir, before.stray));
    if (before.own.length > 0) await restore();
    for (const args of [["fetch", "origin"], ["switch", "main"], ["pull", "--ff-only"]]) {
      const r = await io.git(args, { cwd });
      if (r.code !== 0) throw new Error(`git ${args[0]} failed in ${siteDir} (exit ${r.code}). Fix that folder or remove it, then run this again.`);
    }
  }
  const configPath = join(siteDir, "site.config.ts");
  const read = () => io.readFile(configPath);
  if (read() === null) throw new Error(`${configPath} was not found.`);
  const shown = await io.git(["show", "origin/main:site.config.ts"], { cwd });
  const onMain = shown.code === 0 ? String(shown.stdout) : "";
  if (onMain.trim() === "") throw new Error(`could not read site.config.ts from origin/main in ${siteDir}.`);
  if (setConfigValues(onMain, values) === onMain) return ctx.already("site.config.ts on main already holds every value");

  const remote = await io.git(["ls-remote", "--heads", "origin", BRANCH], { cwd });
  const remoteHas = String(remote.stdout).trim() !== "";
  if (remoteHas) {
    const fetched = await io.git(["fetch", "origin", BRANCH], { cwd });
    if (fetched.code !== 0) throw new Error(`git fetch of ${BRANCH} failed (exit ${fetched.code}).`);
    // Code on that branch would run under `npm ci` and `npm run` below, so look at what it changes before switching to it.
    const diff = await io.git(["diff", "--name-only", `origin/main...origin/${BRANCH}`], { cwd });
    if (diff.code !== 0) throw new Error(`could not compare ${BRANCH} on GitHub with main (exit ${diff.code}). Stopping.`);
    const odd = String(diff.stdout).split("\n").map((l) => l.trim()).filter((l) => l !== "" && !WRITTEN_FILES.includes(l));
    if (odd.length > 0) throw new Error(`${BRANCH} on GitHub changes files this command does not write; look at it, then delete that branch or merge it. Stopping.`);
    await io.git(["switch", "-C", BRANCH, `origin/${BRANCH}`], { cwd });
  } else await io.git(["switch", "-C", BRANCH], { cwd });
  const current = read();
  const next = setConfigValues(current, values);
  const openPr = async () => {
    const r = await io.gh("GET", `repos/${full}/pulls?head=${ctx.org}:${BRANCH}&state=open`);
    return r.status === 200 && Array.isArray(r.json) && r.json.length > 0 ? r.json[0] : null;
  };
  const makePr = async () => {
    const pr = await io.gh("POST", `repos/${full}/pulls`, {
      title: `chore: provision ${a.repo}`,
      head: BRANCH,
      base: "main",
      body: `Needs your eyes: none\n\nOwner note: none\n\nOpened by \`npm run provision\`. It wrote the site's own values (business name, domain, Worker name, form destination, rate-limit ids${a.editor ? ", editor ids" : ""}) into \`site.config.ts\` and ran \`npm run sync:config\`. No secret is in this pull request.`,
    });
    if (pr.status !== 201 && pr.status !== 200) throw new Error(`could not open the pull request (HTTP ${pr.status}${ghMessage(pr)}).`);
    return pr.json?.number;
  };
  if (next === current) {
    const existing = await openPr();
    if (existing) return ctx.already(`Pull request #${existing.number} already holds every value`);
    if (remoteHas) return ctx.done(`Opened pull request #${await makePr()} for the existing ${BRANCH} branch`);
    return ctx.already("site.config.ts already holds every value");
  }
  try {
    io.writeFile(configPath, next);
    if (!io.exists(join(siteDir, "node_modules"))) await installDeps(io, cwd, siteDir);
    const sync = await io.run("npm", ["run", "sync:config"], { cwd });
    if (sync.code !== 0) throw new Error(`npm run sync:config failed in ${siteDir}:\n${tail(sync.stderr || sync.stdout)}`);
    const check = await io.run("npm", ["run", "check:fast"], { cwd });
    if (check.code !== 0) throw new Error(`npm run check:fast failed in ${siteDir}; nothing was committed:\n${tail(check.stderr || check.stdout)}`);
  } catch (error) {
    await restore();
    throw error;
  }
  const after = await treeState(io, cwd);
  if (after.stray.length > 0) {
    await restore();
    throw new Error(strayMessage(siteDir, after.stray));
  }
  if (after.own.length === 0) return ctx.already("site.config.ts already holds every value");
  await io.git(["add", "--", ...after.own], { cwd });
  const commit = await io.git(["commit", "-m", `chore(provision): set up ${a.repo}`, "--", ...after.own], { cwd });
  if (commit.code !== 0) throw new Error(`git commit failed in ${siteDir} (exit ${commit.code}).`);
  const push = await io.git(["push", "-u", "origin", BRANCH], { cwd });
  if (push.code !== 0) throw new Error(`git push failed (exit ${push.code}).`);
  const existing = await openPr();
  if (existing) return ctx.done(`Pushed a new commit to pull request #${existing.number}`);
  ctx.done(`Opened pull request #${await makePr()} on ${full}`);
}

async function installDeps(io, cwd, siteDir) {
  const ci = await io.run("npx", NPM_CI, { cwd });
  if (ci.code !== 0) throw new Error(`npm ci failed in ${siteDir}:\n${tail(ci.stderr)}`);
}

/* ------------------------------- secrets ------------------------------- */

async function secretsStep(ctx) {
  const { a, io, siteDir } = ctx;
  if (!ctx.cf) return ctx.would("Set the Worker's secrets (not read: Cloudflare is not signed in)");
  const base = acct(io);
  const have = await cfCall(io, "GET", `${base}/workers/scripts/${a.workerName}/secrets`);
  if (!have.ok) {
    if (have.status === 404 || have.code === 10007) {
      return ctx.left(`The Worker ${a.workerName} does not exist yet, so no secret was set. Connect the repo in Cloudflare (Workers & Pages, Create, connect ${ctx.full}) so Workers Builds makes it, then run this again.`, "docs/HOSTING.md");
    }
    return ctx.left(`Could not read the Worker's secrets (${describeCf(have)}).`, "docs/SECRETS.md");
  }
  const set = new Set((Array.isArray(have.result) ? have.result : []).map((s) => s.name));
  const wranglerPath = join(siteDir, "wrangler.jsonc");
  const text = io.readFile(wranglerPath);
  if (text === null) return ctx.left(`The secret names are read from ${wranglerPath}, which is not here yet (the site pull request makes it). Run this again after the clone exists.`, "docs/SECRETS.md");
  let names;
  try {
    names = parseWranglerRequired(text);
  } catch (error) {
    return ctx.left(`Could not read the secret names from wrangler.jsonc (${error instanceof Error ? error.message : "unreadable"}).`, "docs/SECRETS.md");
  }
  const missing = names.filter((n) => !set.has(n));
  if (missing.length === 0) return ctx.already(`All ${names.length} secrets are set for production`);
  for (const n of names.filter((x) => set.has(x))) ctx.already(`${n} is set for production`);
  if (!ctx.apply) {
    for (const n of missing) ctx.would(`Set ${n} for production${PRODUCTION_ONLY.includes(n) ? "" : " and previews"} (asked at a hidden prompt, or taken from the widget or a key file)`);
    return;
  }
  if (!io.exists(join(siteDir, "node_modules"))) await installDeps(io, siteDir, siteDir);
  const guarded = guardWrangler(io, wranglerPath);
  const notInstalled = () => new Error(`Wrangler is not installed in ${siteDir}: run \`npx --yes npm@10.9.9 ci\` there, then run this again.`);
  for (const name of missing) {
    let value = "";
    if (name === "TURNSTILE_SECRET_KEY" && ctx.turnstile) {
      value = ctx.turnstile.secret ?? "";
      if (!value) {
        const w = await cfCall(io, "GET", `${base}/challenges/widgets/${ctx.turnstile.sitekey}`);
        value = w.ok && typeof w.result?.secret === "string" ? w.result.secret : "";
      }
    }
    if (!value && FILE_SECRETS[name]) {
      // Key files span many lines, which a one-line prompt would cut at the first line break: read the whole file instead.
      const { file, doc } = FILE_SECRETS[name];
      const typed = (await io.ask(`Path to ${file} (Enter to skip)`, "")).trim();
      if (typed) {
        const path = asPath(typed, io.env.HOME);
        if (path === null) ctx.left(`${name}: That did not look like a file path; nothing was kept. Give the path to the key file.`, doc);
        else {
          value = io.readSecretFile(path) ?? "";
          if (!value) ctx.left(`${name}: the file you named was not found or is empty.`, doc);
          else io.log("Delete that key file once the key is set: keep no copy outside Cloudflare.");
        }
      }
    } else if (!value) {
      value = await io.askSecret(`Value for ${name}`);
    }
    if (!value) {
      if (!ctx.report.leftForYou.some((l) => l.text.startsWith(`${name}`))) ctx.left(`${name} was skipped: set it with \`npx wrangler secret put ${name}\` in the site folder, or run this again.`, "docs/SECRETS.md");
      continue;
    }
    // Previews first, then production: an interrupted run then still sees the secret as missing in production and sets both again.
    if (!PRODUCTION_ONLY.includes(name)) {
      const prev = await guarded.wrangler(["preview", "base-config", "secret", "put", name], { cwd: siteDir, stdin: value });
      if (prev.missing) throw notInstalled();
      if (prev.code !== 0) throw new Error(`wrangler preview base-config secret put ${name} failed (exit ${prev.code}).`);
    }
    const prod = await guarded.wrangler(["secret", "put", name], { cwd: siteDir, stdin: value });
    if (prod.missing) throw notInstalled();
    if (prod.code !== 0) throw new Error(`wrangler secret put ${name} failed (exit ${prod.code}).`);
    const where = PRODUCTION_ONLY.includes(name) ? "production" : "production and previews";
    io.log(`${name} set for ${where}`);
    ctx.done(`${name} set for ${where}`);
    value = "";
  }
}

/* --------------------------------- run --------------------------------- */

const extraLeftForYou = (ctx) => {
  const { a } = ctx;
  ctx.left("Fill in the client's AGENTS.md and CLAUDE.md wording and the site's content in a site-build run.", "docs/PROCESS.md");
  if (a.editor && a.uploads) ctx.left("Check that Cloudflare Images is available on the account (dashboard, Images): the uploads need it.", "docs/EDITING.md (j)");
  if (a.editor && a.editMode && !a.uploads) ctx.left("Edit mode is on, but photos by tapping need uploads, which are off: set them up when the client wants to change photos.", "docs/EDITING.md, Set up uploads on one site");
  if (a.editor && a.editMode && a.ai) ctx.left("Make the Anthropic workspace, its monthly spend limit and key; the key is asked for at the next run once the Worker exists.", "docs/EDITING.md, The ask box");
  ctx.left("Put the custom domain on the Worker and move the live DNS when the preview works; this command never touches DNS.", "docs/HOSTING.md");
};

export async function runProvision({ answers, io, mode, templateRoot, siteDir, today = new Date().toISOString().slice(0, 10), org = "huston-logic", sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const ctx = makeCtx({ answers, io, mode, templateRoot, siteDir, today, sleep, org });
  const steps = [
    ["Preflight", preflight],
    ["GitHub repo", repoStep],
    ["Auto-merge", autoMergeStep],
    ["Ruleset", rulesetStep],
    ["Label", labelStep],
    ["Watch", watchStep],
    ["Dependabot alerts", alertsStep],
    ["CodeQL default setup", codeScanningStep],
    ["Register", registerStep],
    ["Cloudflare reads", cloudflareReads],
    ["Turnstile", turnstileStep],
    ["KV namespaces", kvStep],
    ["R2 bucket", bucketStep],
    ["Access application", accessStep],
    ["GitHub App", appStep],
    ["Site pull request", sitePrStep],
    ["Secrets", secretsStep],
  ];
  for (const [name, fn] of steps) {
    try {
      await fn(ctx);
    } catch (error) {
      throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  extraLeftForYou(ctx);
  return ctx.report;
}
