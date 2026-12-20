// Test support only: an in-memory GitHub, Cloudflare, git and Wrangler behind the same shape as the real `io`. Nothing here
// reaches the network. Every call is recorded in `io.calls`; a route the fake does not know throws, so a test fails loudly.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import { loadSiteConfig } from "./io.mjs";

const TEMPLATE = "huston-logic/site-template";
const b64 = (text) => Buffer.from(text, "utf8").toString("base64");
const unb64 = (text) => Buffer.from(text, "base64").toString("utf8");

export const FAKE_SECRET = "SECRET-CANARY-123";
export const FAKE_ACCOUNT = "0123456789abcdef0123456789abcdef";

export function makeFakeIo({ root, hostingMd, siteConfigText, ruleset, overrides = {} }) {
  const { cf: cfOverrides = {}, ...otherOverrides } = overrides;
  const s = {
    ghSignedIn: true,
    repos: {},
    rulesets: {},
    labels: {},
    subscriptions: {},
    alerts: {},
    codeScanning: "not-configured",
    apps: { "acme-app": { id: 4242 } },
    installations: [{ app_slug: "acme-app", id: 9191 }],
    installationsPageSize: 100,
    hosting: { main: hostingMd },
    pulls: {},
    refs: [],
    remoteBranches: [],
    requiredSecrets: ["RESEND_API_KEY", "TURNSTILE_SECRET_KEY", "SHEET_WEBHOOK_URL", "SHEET_WEBHOOK_SECRET", "GITHUB_APP_PRIVATE_KEY", "ANTHROPIC_API_KEY"],
    // `porcelain` is what `git status` shows once sync:config has run; before that (and after a commit or a restore) the tree is `preDirty`.
    porcelain: " M site.config.ts\n M wrangler.jsonc\n",
    preDirty: "",
    synced: false,
    remoteDiff: "",
    mainConfigText: siteConfigText,
    originalWrangler: null,
    checkFastCode: 0,
    cf: {
      tokenOk: true,
      accountTokenOk: false,
      pageSize: 100,
      subdomain: "acme-sub",
      workerSecrets: null,
      kv: [],
      buckets: [],
      lifecycle: {},
      r2Enabled: true,
      zone: { status: "active" },
      team: "acme-team.cloudflareaccess.com",
      idps: [{ id: "otp-1", type: "onetimepin" }],
      accessApps: [],
      widgets: [],
      failPaths: {},
      subscriptions: [{ id: "sub-1", rate_plan: { id: "workers_paid", public_name: "Workers Paid" } }],
    },
    ...otherOverrides,
  };
  s.cf = { ...s.cf, ...cfOverrides };
  const calls = [];
  const logs = [];
  const writes = [];
  const asked = [];
  const wranglerCalls = [];
  const env = { CLOUDFLARE_API_TOKEN: "fake-token", CLOUDFLARE_ACCOUNT_ID: FAKE_ACCOUNT, HOME: "/home/fake", ...(overrides.env ?? {}) };
  const answersToQuestions = overrides.answers ?? {};
  const secretValues = overrides.secrets ?? {};
  const files = overrides.files ?? {};

  const ok = (json, status = 200) => ({ status, json });
  const err = (status, code, message) => ({ status, json: { success: false, errors: [{ code, message }], result: null } });
  const cfOk = (result, info) => ({ status: 200, json: { success: true, errors: [], result, ...(info ? { result_info: info } : {}) } });
  const paged = (list, query) => {
    const page = Number(query.get("page") ?? 1);
    const size = Math.min(Number(query.get("per_page") ?? 100), s.cf.pageSize);
    return cfOk(list.slice((page - 1) * size, page * size), { page, per_page: size, total_pages: Math.max(1, Math.ceil(list.length / size)) });
  };

  async function gh(method, path, body) {
    calls.push({ kind: "gh", method, path, body });
    const [p, qs = ""] = path.split("?");
    const query = new URLSearchParams(qs);
    if (!s.ghSignedIn) return { status: 401, json: { message: "Bad credentials" } };
    if (p === "user") return ok({ login: "grant" });
    for (const [needle, status] of Object.entries(s.ghFail ?? {})) if (method === "GET" && p.includes(needle)) return ok({ message: "Forbidden" }, status);
    let m;
    if (p === `repos/${TEMPLATE}/generate` && method === "POST") {
      const full = `${body.owner}/${body.name}`;
      s.repos[full] = { full_name: full, private: body.private, template_repository: { full_name: TEMPLATE }, allow_auto_merge: false };
      return ok(s.repos[full], 201);
    }
    if (p === `repos/${TEMPLATE}/contents/docs/HOSTING.md`) {
      if (method === "GET") {
        const text = s.hosting[query.get("ref") ?? "main"];
        const ref = query.get("ref") ?? "main";
        return text === undefined ? ok({ message: "Not Found" }, 404) : ok({ content: b64(text), sha: ref === "main" ? "sha-hosting" : "sha-hosting-branch" });
      }
      if (method === "PUT") {
        s.hosting[body.branch] = unb64(body.content);
        return ok({}, 200);
      }
    }
    if (p === `repos/${TEMPLATE}/git/ref/heads/main`) return ok({ object: { sha: "sha-main" } });
    if ((m = new RegExp(`^repos/${TEMPLATE}/git/ref/heads/(.+)$`).exec(p))) return s.refs.includes(`refs/heads/${m[1]}`) ? ok({ object: { sha: `sha-${m[1]}` } }) : ok({ message: "Not Found" }, 404);
    if (p === `repos/${TEMPLATE}/git/refs` && method === "POST") {
      s.refs.push(body.ref);
      s.hosting[body.ref.replace("refs/heads/", "")] = s.hosting.main;
      return ok({}, 201);
    }
    if ((m = /^repos\/([^/]+\/[^/]+)\/pulls$/.exec(p))) {
      const list = (s.pulls[m[1]] ??= []);
      if (method === "GET") {
        const head = (query.get("head") ?? "").split(":").pop();
        return ok(list.filter((x) => x.head === head && x.state === "open"));
      }
      if (method === "POST") {
        const pr = { number: list.length + 1, head: body.head, state: "open", body: body.body, title: body.title };
        list.push(pr);
        return ok(pr, 201);
      }
    }
    if ((m = /^repos\/([^/]+\/[^/]+)$/.exec(p))) {
      const repo = s.repos[m[1]];
      if (!repo) return ok({ message: "Not Found" }, 404);
      if (method === "PATCH") Object.assign(repo, body);
      return ok(repo);
    }
    if ((m = /^repos\/([^/]+\/[^/]+)\/rulesets$/.exec(p))) {
      const list = (s.rulesets[m[1]] ??= []);
      if (method === "GET") return ok(list.map((r) => ({ id: r.id, name: r.name })));
      list.push({ ...body, id: list.length + 1 });
      return ok({}, 201);
    }
    if ((m = /^repos\/([^/]+\/[^/]+)\/rulesets\/(\d+)$/.exec(p))) {
      const found = (s.rulesets[m[1]] ?? []).find((r) => String(r.id) === m[2]);
      return found ? ok(found) : ok({ message: "Not Found" }, 404);
    }
    if ((m = /^repos\/([^/]+\/[^/]+)\/labels$/.exec(p))) {
      const list = (s.labels[m[1]] ??= []);
      if (method === "GET") return ok(list);
      list.push(body);
      return ok(body, 201);
    }
    if ((m = /^repos\/([^/]+\/[^/]+)\/subscription$/.exec(p))) {
      if (method === "GET") return s.subscriptions[m[1]] ? ok({ subscribed: true }) : ok({ message: "Not Found" }, 404);
      s.subscriptions[m[1]] = body.subscribed === true;
      return ok({ subscribed: true });
    }
    if ((m = /^repos\/([^/]+\/[^/]+)\/vulnerability-alerts$/.exec(p))) {
      if (method === "GET") return s.alerts[m[1]] ? { status: 204, json: null } : ok({ message: "Not Found" }, 404);
      s.alerts[m[1]] = true;
      return { status: 204, json: null };
    }
    if (/^repos\/[^/]+\/[^/]+\/code-scanning\/default-setup$/.test(p)) return ok({ state: s.codeScanning });
    if ((m = /^apps\/([^/]+)$/.exec(p))) return s.apps[m[1]] ? ok(s.apps[m[1]]) : ok({ message: "Not Found" }, 404);
    if (/^orgs\/[^/]+\/installations$/.test(p)) {
      const page = Number(query.get("page") ?? 1);
      const size = Math.min(Number(query.get("per_page") ?? 30), s.installationsPageSize);
      return ok({ total_count: s.installations.length, installations: s.installations.slice((page - 1) * size, page * size) });
    }
    throw new Error(`fake io: no gh route ${method} ${path}`);
  }

  async function cf(method, path, body) {
    calls.push({ kind: "cf", method, path, body });
    const [full, qs = ""] = path.split("?");
    const query = new URLSearchParams(qs);
    for (const [needle, answer] of Object.entries(s.cf.failPaths)) if (full.includes(needle) && (answer.method ?? "GET") === method) return answer.reply;
    if (full === "/user/tokens/verify") return s.cf.tokenOk ? cfOk({ status: "active" }) : err(401, 1000, "Invalid API Token");
    if (full === `/accounts/${FAKE_ACCOUNT}/tokens/verify`) return s.cf.accountTokenOk ? cfOk({ status: "active" }) : err(401, 1000, "Invalid API Token");
    const m = new RegExp(`^/accounts/${FAKE_ACCOUNT}(/.*)$`).exec(full);
    if (full === "/zones") return s.cf.zone ? cfOk([s.cf.zone]) : cfOk([]);
    if (!m) throw new Error(`fake io: no cf route ${method} ${path}`);
    const rest = m[1];
    let r;
    if (rest === "/subscriptions") return cfOk(s.cf.subscriptions);
    if (rest === "/workers/subdomain") return s.cf.subdomain ? cfOk({ subdomain: s.cf.subdomain }) : err(404, 10007, "no subdomain");
    if ((r = /^\/workers\/scripts\/([^/]+)\/secrets$/.exec(rest))) return s.cf.workerSecrets === null ? err(404, 10007, "This Worker does not exist on your account.") : cfOk(s.cf.workerSecrets.map((name) => ({ name, type: "secret_text" })));
    if (rest === "/storage/kv/namespaces") {
      if (method === "GET") return paged(s.cf.kv, query);
      const ns = { id: String(s.cf.kv.length + 1).padStart(32, "0"), title: body.title };
      s.cf.kv.push(ns);
      return cfOk(ns);
    }
    if (rest === "/r2/buckets") {
      if (!s.cf.r2Enabled) return err(403, 10042, "Please enable R2 through the Cloudflare Dashboard.");
      if (method === "GET") return cfOk({ buckets: s.cf.buckets.map((name) => ({ name })) });
      s.cf.buckets.push(body.name);
      return cfOk({ name: body.name });
    }
    if ((r = /^\/r2\/buckets\/([^/]+)$/.exec(rest))) {
      if (!s.cf.r2Enabled) return err(403, 10042, "Please enable R2 through the Cloudflare Dashboard.");
      return s.cf.buckets.includes(r[1]) ? cfOk({ name: r[1] }) : err(404, 10006, "The specified bucket does not exist.");
    }
    if ((r = /^\/r2\/buckets\/([^/]+)\/lifecycle$/.exec(rest))) {
      if (method === "GET") return s.cf.lifecycle[r[1]] ? cfOk({ rules: s.cf.lifecycle[r[1]] }) : err(404, 10059, "The lifecycle configuration does not exist.");
      s.cf.lifecycle[r[1]] = body.rules;
      return cfOk({});
    }
    if (rest === "/access/organizations") return s.cf.team ? cfOk({ auth_domain: s.cf.team }) : err(403, 9999, "Zero Trust is not set up");
    if (rest === "/access/identity_providers") return cfOk(s.cf.idps);
    if (rest === "/access/apps") {
      if (method === "GET") return paged(s.cf.accessApps, query);
      const app = { id: `app-${s.cf.accessApps.length + 1}`, aud: `aud-${s.cf.accessApps.length + 1}`, ...body };
      s.cf.accessApps.push(app);
      return cfOk(app);
    }
    if ((r = /^\/access\/apps\/([^/]+)\/policies$/.exec(rest))) return cfOk((s.cf.accessApps.find((a) => a.id === r[1])?.policies ?? []).map((p) => p));
    if (rest === "/challenges/widgets") {
      if (method === "GET") return paged(s.cf.widgets.map((w) => { const c = { ...w }; delete c.secret; return c; }), query);
      const w = { sitekey: `0xKEY${s.cf.widgets.length + 1}`, secret: FAKE_SECRET, ...body };
      s.cf.widgets.push(w);
      return cfOk(w);
    }
    if ((r = /^\/challenges\/widgets\/([^/]+)$/.exec(rest))) {
      const w = s.cf.widgets.find((x) => x.sitekey === r[1]);
      return w ? cfOk(w) : err(404, 1003, "widget not found");
    }
    throw new Error(`fake io: no cf route ${method} ${path}`);
  }

  async function git(args, opts = {}) {
    calls.push({ kind: "git", args, cwd: opts.cwd });
    const [cmd] = args;
    if (cmd === "clone") {
      const dir = args[args.length - 1];
      mkdirSync(dir, { recursive: true });
      s.originalWrangler = `{\n  // Names only.\n  "name": "x",\n  "secrets": {\n    "required": ${JSON.stringify(s.requiredSecrets)}\n  }\n}\n`;
      writeFileSync(`${dir}/site.config.ts`, siteConfigText);
      writeFileSync(`${dir}/wrangler.jsonc`, s.originalWrangler);
      return { code: 0, stdout: "" };
    }
    if (cmd === "show") return args[1] === "origin/main:site.config.ts" ? { code: 0, stdout: s.mainConfigText } : { code: 128, stdout: "" };
    if (cmd === "diff") return { code: 0, stdout: s.remoteDiff };
    if (cmd === "checkout") {
      for (const file of args.slice(args.indexOf("--") + 1)) {
        if (file === "site.config.ts") writeFileSync(`${opts.cwd}/site.config.ts`, s.mainConfigText);
        if (file === "wrangler.jsonc" && s.originalWrangler !== null) writeFileSync(`${opts.cwd}/wrangler.jsonc`, s.originalWrangler);
      }
      s.synced = false;
      return { code: 0, stdout: "" };
    }
    if (cmd === "commit") {
      s.synced = false;
      return { code: 0, stdout: "" };
    }
    if (cmd === "remote") return { code: 0, stdout: `https://github.com/${s.originFor ?? "huston-logic/demo-site"}.git\n` };
    if (cmd === "ls-remote") return { code: 0, stdout: s.remoteBranches.includes("chore/provision") ? "abc\trefs/heads/chore/provision\n" : "" };
    if (cmd === "status") return { code: 0, stdout: s.synced ? s.porcelain : s.preDirty };
    if (cmd === "push") {
      if (!s.remoteBranches.includes("chore/provision")) s.remoteBranches.push("chore/provision");
      return { code: 0, stdout: "" };
    }
    return { code: 0, stdout: "" };
  }

  return {
    state: s,
    env,
    calls,
    logs,
    writes,
    asked,
    wranglerCalls,
    gh,
    cf,
    git,
    async wrangler(args, opts = {}) {
      calls.push({ kind: "wrangler", args });
      wranglerCalls.push({ args, stdin: opts.stdin, cwd: opts.cwd });
      if (s.wranglerMissing) return { code: 1, missing: true };
      if (args[0] === "secret" && args[1] === "put" && Array.isArray(s.cf.workerSecrets)) s.cf.workerSecrets.push(args[2]);
      return { code: 0 };
    },
    async run(cmd, args, opts = {}) {
      calls.push({ kind: "run", cmd, args, cwd: opts.cwd });
      if (cmd === "node") return { code: 0, stdout: "v22.23.0\n", stderr: "" };
      if (cmd === "npm" && args.join(" ") === "run sync:config") s.synced = true;
      if (cmd === "npm" && args.join(" ") === "run check:fast") return { code: s.checkFastCode, stdout: "", stderr: s.checkFastCode ? "lint failed\n" : "" };
      return { code: 0, stdout: "ok\n", stderr: "" };
    },
    readFile(path) {
      if (path in files) return files[path];
      return existsSync(path) ? readFileSync(path, "utf8") : null;
    },
    writeFile(path, text) {
      writes.push({ path, text });
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
    },
    exists: (path) => path in files || existsSync(path),
    async ask(question, fallback = "") {
      asked.push(question);
      for (const [needle, value] of Object.entries(answersToQuestions)) if (question.includes(needle)) return value;
      return fallback;
    },
    async askSecret(question) {
      asked.push(question);
      for (const [needle, value] of Object.entries(secretValues)) if (question.includes(needle)) return value;
      return "";
    },
    async loadConfig(dir) {
      const config = await loadSiteConfig(dir);
      if (typeof s.configTransform === "function") s.configTransform(config);
      return config;
    },
    readSecretFile: (path) => (path in (overrides.secretFiles ?? {}) ? overrides.secretFiles[path] : null),
    log: (line) => logs.push(line),
    root,
    ruleset,
  };
}
