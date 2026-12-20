import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { validateAnswers } from "./provision/answers.mjs";
import { FAKE_SECRET, makeFakeIo } from "./provision/fake-io.mjs";
import { R2_OFF, repoOfRemote, runProvision, WRITTEN_FILES } from "./provision/steps.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8");
const BASE = { repo: "demo-site", domain: "demo.example", businessName: "Demo Co", ownerEmails: ["Owner@Demo.example"], editor: true, uploads: true, appSlug: "acme-app", editMode: true, ai: true, signInLink: true };

function setup({ answers = {}, fake = {} } = {}) {
  const { answers: a, problems } = validateAnswers({ ...BASE, ...answers });
  assert.deepEqual(problems, []);
  const siteDir = join(mkdtempSync(join(tmpdir(), "prov-run-")), "demo-site");
  const io = makeFakeIo({ root, hostingMd: read("docs/HOSTING.md"), siteConfigText: read("site.config.ts"), overrides: fake });
  const run = (mode) => runProvision({ answers: a, io, mode, templateRoot: root, siteDir, today: "2026-12-20", sleep: async () => {} });
  return { io, run, siteDir, answers: a };
}

const isCreate = (c) =>
  (["gh", "cf"].includes(c.kind) && c.method !== "GET") || c.kind === "wrangler" || (c.kind === "git" && ["clone", "commit", "push"].includes(c.args[0]));
const creates = (io) => io.calls.filter(isCreate);
const has = (io, kind, method, pathPart) => io.calls.some((c) => c.kind === kind && c.method === method && c.path.includes(pathPart));
const get = (io, kind, method, pathPart) => io.calls.find((c) => c.kind === kind && c.method === method && c.path.includes(pathPart));

test("a dry run makes no non-GET call and lists every create as wouldDo", async () => {
  const { io, run } = setup();
  const r = await run("dry");
  assert.deepEqual(creates(io), []);
  assert.deepEqual(io.calls.filter((c) => c.kind === "git" || c.kind === "wrangler"), []);
  assert.deepEqual(r.done, []);
  const text = r.wouldDo.join("\n");
  for (const part of ["Create huston-logic/demo-site", "Allow auto-merge", "Protect main", "owner-request", "Watch the repo", "Dependabot", "rate-limit ids", "Turnstile widget", "demo-site-oauth", "demo-site-editor", "R2 bucket demo-site-uploads", "Access application", "pull request"]) {
    assert.ok(text.includes(part), `wouldDo should mention "${part}":\n${text}`);
  }
});

test("a dry run with no sign-ins prints notes instead of crashing", async () => {
  const { io, run } = setup({ fake: { ghSignedIn: false, env: { CLOUDFLARE_API_TOKEN: "" } } });
  const r = await run("dry");
  assert.ok(r.leftForYou.some((l) => /Not signed in to GitHub/.test(l.text)));
  assert.ok(r.leftForYou.some((l) => /Not signed in to Cloudflare/.test(l.text)));
  assert.deepEqual(creates(io), []);
});

test("apply on an empty fake creates everything, then a second apply creates nothing", async () => {
  const { io, run, siteDir } = setup();
  const first = await run("apply");
  assert.ok(first.done.length > 8);
  assert.ok(has(io, "gh", "POST", "huston-logic/site-template/generate"));
  assert.deepEqual(get(io, "gh", "POST", "huston-logic/site-template/generate").body, { owner: "huston-logic", name: "demo-site", private: false, include_all_branches: false });
  assert.deepEqual(get(io, "gh", "PATCH", "repos/huston-logic/demo-site").body, { allow_auto_merge: true });
  const rs = get(io, "gh", "POST", "demo-site/rulesets").body;
  const expected = JSON.parse(read("docs/ruleset-protect-main.json"));
  for (const k of ["id", "node_id", "_links", "created_at", "updated_at", "source", "source_type", "current_user_can_bypass"]) delete expected[k];
  assert.deepEqual(rs, expected);
  assert.equal(get(io, "gh", "POST", "demo-site/labels").body.name, "owner-request");
  assert.deepEqual(get(io, "gh", "PUT", "demo-site/subscription").body, { subscribed: true });
  assert.ok(has(io, "gh", "PUT", "demo-site/vulnerability-alerts"));
  assert.ok(has(io, "gh", "POST", "site-template/git/refs"));
  assert.ok(has(io, "gh", "PUT", "site-template/contents/docs/HOSTING.md"));
  assert.ok(has(io, "gh", "POST", "site-template/pulls"));
  const widget = get(io, "cf", "POST", "/challenges/widgets").body;
  assert.deepEqual(widget, { name: "demo-site", domains: ["demo.example", "acme-sub.workers.dev"], mode: "managed" });
  const kvTitles = io.calls.filter((c) => c.kind === "cf" && c.method === "POST" && c.path.includes("/storage/kv/namespaces")).map((c) => c.body.title);
  assert.deepEqual(kvTitles, ["demo-site-oauth", "demo-site-editor"]);
  assert.deepEqual(get(io, "cf", "POST", "/r2/buckets").body, { name: "demo-site-uploads" });
  assert.deepEqual(get(io, "cf", "PUT", "/lifecycle").body.rules, [{ id: "expire-inbox", enabled: true, conditions: { prefix: "" }, deleteObjectsTransition: { condition: { type: "Age", maxAge: 2678400 } } }]);
  const access = get(io, "cf", "POST", "/access/apps").body;
  assert.equal(access.domain, "demo.example/owner");
  assert.equal(access.name, "Demo Co owner");
  assert.deepEqual(access.allowed_idps, ["otp-1"]);
  assert.deepEqual(access.policies[0].include, [{ email: { email: "owner@demo.example" } }]);
  assert.ok(io.calls.some((c) => c.kind === "git" && c.args[0] === "clone"));
  assert.ok(io.calls.some((c) => c.kind === "git" && c.args[0] === "commit" && c.args.includes("--")));
  const pr = get(io, "gh", "POST", "demo-site/pulls").body;
  assert.ok(pr.body.startsWith("Needs your eyes: none"));
  assert.ok(pr.body.includes("Owner note: none"));
  assert.ok(io.calls.some((c) => c.kind === "run" && c.cmd === "npx" && c.args.join(" ") === "--yes npm@10.9.9 ci"));
  assert.ok(io.calls.some((c) => c.kind === "run" && c.cmd === "npm" && c.args.join(" ") === "run sync:config"));
  const cfg = readFileSync(join(siteDir, "site.config.ts"), "utf8");
  assert.match(cfg, /workerName: "demo-site"/);
  assert.match(cfg, /rateLimitIds: \{ production: "2004", preview: "2005" \}/);
  assert.match(cfg, /rateLimitId: "2006"/);
  assert.match(cfg, /ownerEmails: \["owner@demo\.example"\]/);
  assert.match(cfg, /botLogin: "acme-app\[bot\]"/);
  assert.match(cfg, /\n    enabled: true,\n    \/\*\* Who may sign in/);

  io.calls.length = 0;
  const second = await run("apply");
  assert.deepEqual(creates(io), []);
  assert.deepEqual(second.done, []);
});

test("R2 not turned on leaves the bucket for you and makes no bucket call", async () => {
  const { io, run } = setup({ fake: { cf: { r2Enabled: false } } });
  const r = await run("apply");
  assert.ok(r.leftForYou.some((l) => l.text.includes("R2 is not turned on for this Cloudflare account")));
  assert.ok(r.leftForYou.some((l) => l.text === R2_OFF));
  assert.equal(io.calls.some((c) => c.kind === "cf" && c.path.includes("/r2/buckets") && c.method !== "GET"), false);
  assert.equal(io.calls.some((c) => c.kind === "cf" && c.path.includes("/lifecycle")), false);
});

test("a pending zone makes no Access call and is left for you", async () => {
  const { io, run } = setup({ fake: { cf: { zone: { status: "pending" } } } });
  const r = await run("apply");
  assert.equal(io.calls.some((c) => c.kind === "cf" && c.path.includes("/access/apps") && c.method === "POST"), false);
  assert.ok(r.leftForYou.some((l) => /Access application/.test(l.text) && /zone is not active/.test(l.text)));
});

test("a private repo gets no ruleset and is left for you", async () => {
  const { io, run } = setup({ answers: { private: true } });
  const r = await run("apply");
  assert.equal(io.calls.some((c) => c.path?.includes("/rulesets")), false);
  assert.ok(r.leftForYou.some((l) => /paid GitHub plan/.test(l.text)));
});

test("a Worker that does not exist yet means no Wrangler call and a left-for-you line", async () => {
  const { io, run } = setup();
  const r = await run("apply");
  assert.deepEqual(io.wranglerCalls, []);
  assert.ok(r.leftForYou.some((l) => /Worker demo-site does not exist yet/.test(l.text)));
});

test("a Worker that exists gets each missing secret once for production and once for previews", async () => {
  const { io, run } = setup({
    fake: {
      cf: { workerSecrets: ["RESEND_API_KEY"] },
      answers: { ".pem": "~/key.pem" },
      secrets: { SHEET_WEBHOOK_URL: FAKE_SECRET, SHEET_WEBHOOK_SECRET: FAKE_SECRET, ANTHROPIC_API_KEY: FAKE_SECRET },
      secretFiles: { "/home/fake/key.pem": FAKE_SECRET },
    },
  });
  await run("apply");
  const puts = io.wranglerCalls.map((c) => c.args.join(" "));
  const count = (name, prefix) => puts.filter((p) => p === `${prefix} ${name}`).length;
  for (const name of ["TURNSTILE_SECRET_KEY", "SHEET_WEBHOOK_URL", "SHEET_WEBHOOK_SECRET"]) {
    assert.equal(count(name, "secret put"), 1, name);
    assert.equal(count(name, "preview base-config secret put"), 1, name);
  }
  for (const name of ["GITHUB_APP_PRIVATE_KEY", "ANTHROPIC_API_KEY"]) {
    assert.equal(count(name, "secret put"), 1, name);
    assert.equal(count(name, "preview base-config secret put"), 0, name);
  }
  assert.equal(count("RESEND_API_KEY", "secret put"), 0);
  assert.equal(io.wranglerCalls.length, 8);
  assert.ok(io.wranglerCalls.every((c) => c.stdin === FAKE_SECRET));
  assert.equal(io.asked.some((q) => q.includes("TURNSTILE_SECRET_KEY")), false, "the widget's secret is never prompted for");
});

test("an empty answer skips a secret and leaves it for you", async () => {
  const { io, run } = setup({ fake: { cf: { workerSecrets: [] } } });
  const r = await run("apply");
  assert.equal(io.wranglerCalls.filter((c) => c.args[0] === "secret").length, 1, "only the Turnstile secret, which needs no prompt");
  assert.ok(r.leftForYou.some((l) => l.text.startsWith("SHEET_WEBHOOK_URL was skipped")));
});

test("a secret appears in no log, file, git argument, gh body, cf body or report", async () => {
  const { io, run } = setup({
    fake: {
      cf: { workerSecrets: [] },
      answers: { ".pem": "~/key.pem" },
      secrets: { RESEND_API_KEY: FAKE_SECRET, SHEET_WEBHOOK_URL: FAKE_SECRET, SHEET_WEBHOOK_SECRET: FAKE_SECRET, ANTHROPIC_API_KEY: FAKE_SECRET },
      secretFiles: { "/home/fake/key.pem": FAKE_SECRET },
    },
  });
  const report = await run("apply");
  assert.ok(io.wranglerCalls.length > 0);
  assert.ok(io.wranglerCalls.some((c) => c.stdin === FAKE_SECRET));
  const seen = JSON.stringify({
    logs: io.logs,
    writes: io.writes,
    git: io.calls.filter((c) => c.kind === "git").map((c) => c.args),
    run: io.calls.filter((c) => c.kind === "run").map((c) => c.args),
    gh: io.calls.filter((c) => c.kind === "gh").map((c) => [c.path, c.body]),
    cf: io.calls.filter((c) => c.kind === "cf").map((c) => [c.path, c.body]),
    wranglerArgv: io.wranglerCalls.map((c) => c.args),
    asked: io.asked,
    report,
  });
  assert.equal(seen.includes(FAKE_SECRET), false);
});

test("a repo of that name that was not made from the template stops the run", async () => {
  const { io, run } = setup({ fake: { repos: { "huston-logic/demo-site": { full_name: "huston-logic/demo-site", private: false } } } });
  await assert.rejects(run("apply"), /GitHub repo: huston-logic\/demo-site exists but was not made from huston-logic\/site-template/);
  assert.deepEqual(creates(io), []);
});

test("a repo made from another template also stops the run", async () => {
  const { run } = setup({ fake: { repos: { "huston-logic/demo-site": { full_name: "huston-logic/demo-site", private: false, template_repository: { full_name: "someone/else" } } } } });
  await assert.rejects(run("apply"), /not made from/);
});

test("Cloudflare lists are paged: a namespace on page two is found, not made again", async () => {
  const kv = [
    { id: "1".repeat(32), title: "other" },
    { id: "2".repeat(32), title: "demo-site-oauth" },
    { id: "3".repeat(32), title: "demo-site-editor" },
  ];
  const { io, run } = setup({ fake: { cf: { kv, pageSize: 1 } } });
  await run("apply");
  assert.equal(io.calls.some((c) => c.kind === "cf" && c.method === "POST" && c.path.includes("/storage/kv/namespaces")), false);
  assert.ok(io.calls.some((c) => c.kind === "cf" && c.path.includes("page=3")));
});

test("an unexpected Cloudflare answer is reported, not guessed or thrown", async () => {
  const garbage = { status: 200, json: null };
  const { io, run } = setup({ fake: { cf: { failPaths: { "/storage/kv/namespaces": { reply: garbage } } } } });
  const r = await run("apply");
  assert.ok(r.leftForYou.some((l) => /Could not read KV namespaces/.test(l.text)));
  assert.equal(io.calls.some((c) => c.kind === "cf" && c.method === "POST" && c.path.includes("/storage/kv/namespaces")), false);
});

test("the editor stays off until every editor value is known", async () => {
  const { siteDir, run } = setup({ answers: { appSlug: null } });
  const r = await run("apply");
  assert.ok(r.leftForYou.some((l) => /Create the site's GitHub App/.test(l.text)));
  const cfg = readFileSync(join(siteDir, "site.config.ts"), "utf8");
  assert.match(cfg, /\n    enabled: false,\n    \/\*\* Who may sign in/);
  assert.match(cfg, /kv: \{ oauth: "0{31}1" as string \| null, editor: "0{31}2" as string \| null \}/);
});

test("a failing check:fast stops before any commit", async () => {
  const { io, run } = setup({ fake: { checkFastCode: 1 } });
  await assert.rejects(run("apply"), /Site pull request: npm run check:fast failed/);
  assert.equal(io.calls.some((c) => c.kind === "git" && ["commit", "push"].includes(c.args[0])), false);
});

test("answers that look like secrets are refused before any call", () => {
  for (const bad of [{ apiKey: "x" }, { RESEND_API_KEY: "x" }, { token: "x" }, { password: "x" }, { siteEmail: "a@b.co", pem: "x" }, { schedulerUrl: "/home/me/app.pem" }]) {
    const { answers, problems } = validateAnswers({ ...BASE, ...bad });
    assert.equal(answers, null);
    assert.ok(problems.length > 0);
  }
  const ok = validateAnswers({ ...BASE });
  assert.deepEqual(ok.problems, []);
  assert.deepEqual(ok.answers.ownerEmails, ["owner@demo.example"]);
  assert.equal(ok.answers.workerName, "demo-site");
});

test("answers are checked: repo name, domain, destination", () => {
  assert.ok(validateAnswers({ ...BASE, repo: "Bad Name" }).problems.length > 0);
  assert.ok(validateAnswers({ ...BASE, domain: "https://demo.example" }).problems.length > 0);
  assert.ok(validateAnswers({ ...BASE, destination: "pipeline" }).problems.some((p) => /pipelineUrl/.test(p)));
  assert.deepEqual(validateAnswers({ ...BASE, destination: "pipeline", pipelineUrl: "https://pipeline.demo.example" }).problems, []);
  assert.ok(validateAnswers({ ...BASE, surprise: 1 }).problems.some((p) => /Unknown answer/.test(p)));
});

test("a repo that cannot be read: the dry run says so, apply stops", async () => {
  const dry = setup({ fake: { ghFail: { "repos/huston-logic/demo-site": 403 } } });
  const r = await dry.run("dry");
  assert.ok(r.leftForYou.some((l) => /Not read: could not read huston-logic\/demo-site \(HTTP 403/.test(l.text)));
  assert.deepEqual(creates(dry.io), []);
  const apply = setup({ fake: { ghFail: { "repos/huston-logic/demo-site": 403 } } });
  await assert.rejects(apply.run("apply"), /GitHub repo: could not read huston-logic\/demo-site \(HTTP 403/);
});

test("the service account key is read whole from its file, never from the one-line prompt", async () => {
  const keyJson = `{\n  "type": "service_account",\n  "private_key": "${FAKE_SECRET}"\n}\n`;
  const { io, run } = setup({
    fake: {
      cf: { workerSecrets: [] },
      requiredSecrets: ["GOOGLE_SERVICE_ACCOUNT_KEY"],
      answers: { ".json key file": "~/sa.json" },
      secretFiles: { "/home/fake/sa.json": keyJson },
    },
  });
  await run("apply");
  const puts = io.wranglerCalls.filter((c) => c.args.at(-1) === "GOOGLE_SERVICE_ACCOUNT_KEY");
  assert.equal(puts.length, 2, "production and previews");
  assert.ok(puts.every((c) => c.stdin === keyJson));
  assert.equal(io.asked.some((q) => q.startsWith("Value for GOOGLE_SERVICE_ACCOUNT_KEY")), false);
});

const gitCalls = (io, name) => io.calls.filter((c) => c.kind === "git" && c.args[0] === name);
const pwned = "sa-key.json";

test("S1: only the fixed files are staged; any other changed or untracked file stops the run with names only", async () => {
  const ok = setup();
  await ok.run("apply");
  const staged = gitCalls(ok.io, "add").flatMap((c) => c.args.slice(2));
  assert.deepEqual(staged.sort(), ["site.config.ts", "wrangler.jsonc"]);
  assert.ok(staged.every((f) => WRITTEN_FILES.includes(f)));

  const bad = setup({ fake: { porcelain: ` M site.config.ts\n?? ${pwned}\n M package.json\n` } });
  await assert.rejects(bad.run("apply"), (error) => error.message.includes(pwned) && error.message.includes("package.json") && /Nothing was committed/.test(error.message));
  assert.deepEqual(gitCalls(bad.io, "add"), []);
  assert.deepEqual(gitCalls(bad.io, "commit"), []);
  assert.deepEqual(gitCalls(bad.io, "push"), []);
  assert.ok(gitCalls(bad.io, "checkout").length > 0, "the written files are put back");
});

test("S1: stray files in an existing clone stop the run before anything is fetched or switched", async () => {
  const { io, run, siteDir } = setup({ fake: { preDirty: `?? ${pwned}\n` } });
  mkdirSync(siteDir, { recursive: true });
  await assert.rejects(run("apply"), (error) => error.message.includes(pwned));
  assert.deepEqual(gitCalls(io, "fetch").concat(gitCalls(io, "switch"), gitCalls(io, "commit")), []);
});

test("S1: a dirty tree of this command's own files is put back before switching branches", async () => {
  const { io, run, siteDir } = setup({ fake: { preDirty: " M site.config.ts\n" } });
  mkdirSync(siteDir, { recursive: true });
  await run("apply");
  const order = io.calls.filter((c) => c.kind === "git").map((c) => c.args[0]);
  assert.ok(order.indexOf("checkout") !== -1 && order.indexOf("checkout") < order.indexOf("switch"));
});

test("S2: a chore/provision branch on GitHub that changes other files is never switched to", async () => {
  const bad = setup({ fake: { remoteBranches: ["chore/provision"], remoteDiff: "package.json\nsite.config.ts\n" } });
  await assert.rejects(bad.run("apply"), /chore\/provision on GitHub changes files this command does not write; look at it, then delete that branch or merge it/);
  assert.equal(bad.io.calls.some((c) => c.kind === "git" && c.args[0] === "switch" && c.args.includes("origin/chore/provision")), false);
  assert.deepEqual(bad.io.calls.filter((c) => c.kind === "run" && c.cmd === "npm"), []);
  const good = setup({ fake: { remoteBranches: ["chore/provision"], remoteDiff: "site.config.ts\nwrangler.jsonc\n" } });
  await good.run("apply");
  assert.ok(good.io.calls.some((c) => c.kind === "git" && c.args[0] === "switch" && c.args.includes("origin/chore/provision")));
});

test("S4/C8: a clone without node_modules is installed with npm 10 before the first Wrangler call; no Wrangler means a stop with the fix", async () => {
  const { io, run } = setup({ fake: { cf: { workerSecrets: [] } } });
  await run("apply");
  const firstWrangler = io.calls.findIndex((c) => c.kind === "wrangler");
  const lastCi = io.calls.map((c, i) => (c.kind === "run" && c.cmd === "npx" && c.args.join(" ") === "--yes npm@10.9.9 ci" ? i : -1)).filter((i) => i >= 0).pop();
  assert.ok(firstWrangler > 0 && lastCi < firstWrangler);
  const missing = setup({ fake: { cf: { workerSecrets: [] }, wranglerMissing: true } });
  await assert.rejects(missing.run("apply"), /Wrangler is not installed in .*demo-site: run `npx --yes npm@10\.9\.9 ci` there, then run this again\./);
});

test("S5: a pasted key at the key-file prompt is refused, never repeated and never kept", async () => {
  const pasted = `-----BEGIN RSA PRIVATE KEY-----\\n${FAKE_SECRET}\\n-----END RSA PRIVATE KEY-----`;
  for (const answer of [pasted, `{"private_key": "${FAKE_SECRET}"}`, `line one\n${FAKE_SECRET}`, `x`.repeat(1025), "!!! not a path"]) {
    const { io, run } = setup({ fake: { cf: { workerSecrets: ["RESEND_API_KEY"] }, answers: { ".pem": answer }, secrets: { SHEET_WEBHOOK_URL: "v", SHEET_WEBHOOK_SECRET: "v", ANTHROPIC_API_KEY: "v" } } });
    const report = await run("apply");
    assert.ok(report.leftForYou.some((l) => l.text === "GITHUB_APP_PRIVATE_KEY: That did not look like a file path; nothing was kept. Give the path to the key file."), JSON.stringify(answer).slice(0, 30));
    assert.equal(io.wranglerCalls.some((c) => c.args.at(-1) === "GITHUB_APP_PRIVATE_KEY"), false);
    const seen = JSON.stringify({ logs: io.logs, writes: io.writes, asked: io.asked, report, calls: io.calls.filter((c) => c.kind !== "wrangler") });
    assert.equal(seen.includes(FAKE_SECRET), false);
  }
  const named = setup({ fake: { cf: { workerSecrets: ["RESEND_API_KEY"] }, answers: { ".pem": "~/nope.pem" } } });
  const report = await named.run("apply");
  assert.ok(report.leftForYou.some((l) => l.text === "GITHUB_APP_PRIVATE_KEY: the file you named was not found or is empty."));
  assert.equal(JSON.stringify(report).includes("nope.pem"), false);
});

test("S10: an account id that is not 32 hex characters stops apply and is noted in a dry run", async () => {
  const apply = setup({ fake: { env: { CLOUDFLARE_ACCOUNT_ID: "acct1" } } });
  await assert.rejects(apply.run("apply"), /Preflight: CLOUDFLARE_ACCOUNT_ID is not a 32-character account id/);
  const dry = setup({ fake: { env: { CLOUDFLARE_ACCOUNT_ID: "acct1" } } });
  const r = await dry.run("dry");
  assert.ok(r.leftForYou.some((l) => /32-character account id/.test(l.text)));
  assert.equal(dry.io.calls.some((c) => c.kind === "cf"), false);
});

test("S7: the dry run's version checks go through the read-only io", async () => {
  const { io, run } = setup();
  await run("dry");
  assert.ok(io.calls.some((c) => c.kind === "run" && c.args.join(" ") === "--version"));
  assert.ok(io.calls.filter((c) => c.kind === "run").every((c) => c.args.join(" ") === "--version"));
});

test("C1: a failed check:fast puts the files back, and the next run still commits and opens the PR", async () => {
  const { io, run, siteDir } = setup({ fake: { checkFastCode: 1 } });
  await assert.rejects(run("apply"), /npm run check:fast failed/);
  assert.equal(readFileSync(join(siteDir, "site.config.ts"), "utf8"), read("site.config.ts"), "site.config.ts is back to main's");
  assert.equal(gitCalls(io, "commit").length, 0);
  io.state.checkFastCode = 0;
  await run("apply");
  assert.equal(gitCalls(io, "commit").length, 1);
  assert.ok(has(io, "gh", "POST", "demo-site/pulls"));
});

test("C1: a failed sync:config or install also puts the files back", async () => {
  const { io, run, siteDir } = setup();
  const realRun = io.run;
  io.run = async (cmd, args, opts) => (cmd === "npm" && args.join(" ") === "run sync:config" ? { code: 1, stdout: "", stderr: "sync broke" } : realRun(cmd, args, opts));
  await assert.rejects(run("apply"), /sync:config failed/);
  assert.equal(readFileSync(join(siteDir, "site.config.ts"), "utf8"), read("site.config.ts"));
});

test("C1: main's config is read with git show, not from the working tree", async () => {
  const { io, run } = setup();
  await run("apply");
  assert.ok(io.calls.some((c) => c.kind === "git" && c.args.join(" ") === "show origin/main:site.config.ts"));
});

test("C2: without known rate-limit ids the site PR is left for you and nothing is written", async () => {
  const { io, report } = await (async () => {
    const s = setup({ fake: { ghFail: { "contents/docs/HOSTING.md": 403 } } });
    return { ...s, report: await s.run("apply") };
  })();
  assert.ok(report.leftForYou.some((l) => /rate-limit ids are not known yet/.test(l.text)));
  assert.deepEqual(gitCalls(io, "clone"), []);
  assert.deepEqual(io.writes, []);
});

test("C2: a register row with no editor id gives no editor rate-limit id, and the editor stays off", async () => {
  const lines = read("docs/HOSTING.md").split("\n");
  const at = lines.findIndex((l) => l.startsWith("|") && l.includes("(next new site)"));
  lines.splice(at, 0, "| Demo Co (`demo-site`) | 2900 | 2901 |  | n |");
  const { io, run, siteDir } = setup();
  io.state.hosting.main = lines.join("\n");
  await run("apply");
  const cfg = readFileSync(join(siteDir, "site.config.ts"), "utf8");
  assert.match(cfg, /rateLimitIds: \{ production: "2900", preview: "2901" \}/);
  assert.match(cfg, /rateLimitId: "1003"/, "the editor id stays the template default (not 0, not another site's)");
  assert.match(cfg, /\n    enabled: false,\n    \/\*\* Who may sign in/);
});

test("C3: a register branch from an interrupted run is built on, not created again, and gets its PR", async () => {
  const branch = "provision/hosting-demo-site";
  const { io, run } = setup({ fake: { refs: [`refs/heads/${branch}`] } });
  io.state.hosting[branch] = read("docs/HOSTING.md");
  await run("apply");
  assert.equal(has(io, "gh", "POST", "site-template/git/refs"), false);
  const put = get(io, "gh", "PUT", "site-template/contents/docs/HOSTING.md");
  assert.equal(put.body.sha, "sha-hosting-branch");
  assert.equal(put.body.branch, branch);
  assert.ok(io.calls.findIndex((c) => c === put) < io.calls.findIndex((c) => c.kind === "gh" && c.method === "POST" && c.path === "repos/huston-logic/site-template/pulls"));
  assert.equal(io.state.pulls["huston-logic/site-template"].length, 1);
});

test("C3: a register branch that already holds the row but has no PR gets one", async () => {
  const branch = "provision/hosting-demo-site";
  const first = setup();
  await first.run("apply");
  const withRow = first.io.state.hosting[branch];
  const { io, run } = setup({ fake: { refs: [`refs/heads/${branch}`] } });
  io.state.hosting[branch] = withRow;
  await run("apply");
  assert.equal(has(io, "gh", "PUT", "site-template/contents/docs/HOSTING.md"), false);
  assert.equal(io.state.pulls["huston-logic/site-template"].length, 1);
});

test("C4: the preview copy of a secret is put before the production copy", async () => {
  const { io, run } = setup({ fake: { cf: { workerSecrets: [] } } });
  await run("apply");
  const order = io.wranglerCalls.map((c) => c.args.join(" "));
  const preview = order.indexOf("preview base-config secret put TURNSTILE_SECRET_KEY");
  const prod = order.indexOf("secret put TURNSTILE_SECRET_KEY");
  assert.ok(preview !== -1 && prod !== -1 && preview < prod, order.join("\n"));
});

test("C5: GitHub App installations are read page by page until a short page", async () => {
  const many = Array.from({ length: 100 }, (_, i) => ({ app_slug: `other-${i}`, id: i + 1 }));
  const { io, run, siteDir } = setup({ fake: { installations: [...many, { app_slug: "acme-app", id: 9191 }] } });
  const r = await run("apply");
  assert.ok(has(io, "gh", "GET", "installations?per_page=100&page=2"));
  assert.equal(r.leftForYou.some((l) => /Could not read the GitHub App/.test(l.text)), false);
  assert.match(readFileSync(join(siteDir, "site.config.ts"), "utf8"), /installationId: "9191"/);
});

test("C6: the bucket is read by name, not listed, and the rule is judged by its id", async () => {
  const { io, run } = setup({ fake: { cf: { buckets: ["demo-site-uploads"], lifecycle: { "demo-site-uploads": [{ id: "other", enabled: true, deleteObjectsTransition: { condition: { type: "Age", maxAge: 2678400 } } }] } } } });
  await run("apply");
  assert.equal(io.calls.some((c) => c.kind === "cf" && c.method === "GET" && /\/r2\/buckets$/.test(c.path)), false);
  assert.ok(has(io, "cf", "GET", "/r2/buckets/demo-site-uploads"));
  assert.equal(io.calls.some((c) => c.kind === "cf" && c.method === "POST" && c.path.endsWith("/r2/buckets")), false);
  assert.deepEqual(get(io, "cf", "PUT", "/lifecycle").body.rules.map((r) => r.id), ["other", "expire-inbox"]);
  const again = setup({ fake: { cf: { buckets: ["demo-site-uploads"], lifecycle: { "demo-site-uploads": [{ id: "expire-inbox", deleteObjectsTransition: { condition: { maxAge: 2678400 } } }] } } } });
  await again.run("apply");
  assert.equal(has(again.io, "cf", "PUT", "/lifecycle"), false);
});

test("C7: the token is also verified as an account token", async () => {
  const ok = setup({ fake: { cf: { tokenOk: false, accountTokenOk: true } } });
  await ok.run("apply");
  assert.ok(has(ok.io, "cf", "GET", "/tokens/verify"));
  const bad = setup({ fake: { cf: { tokenOk: false, accountTokenOk: false } } });
  await assert.rejects(bad.run("apply"), /Cloudflare: the token did not verify/);
});

test("C10: the origin of an existing clone is compared as org/repo, exactly", async () => {
  assert.equal(repoOfRemote("https://github.com/huston-logic/demo-site.git"), "huston-logic/demo-site");
  assert.equal(repoOfRemote("git@github.com:huston-logic/demo-site.git"), "huston-logic/demo-site");
  assert.equal(repoOfRemote("https://github.com/huston-logic/demo-site"), "huston-logic/demo-site");
  assert.equal(repoOfRemote("https://example.com/huston-logic/demo-site.git"), null);
  for (const originFor of ["huston-logic/demo-site-old", "other/demo-site", "huston-logic/old-demo-site"]) {
    const { run, siteDir } = setup({ fake: { originFor } });
    mkdirSync(siteDir, { recursive: true });
    await assert.rejects(run("apply"), /is not a clone of huston-logic\/demo-site/, originFor);
  }
});

const sitePlan = (r) => r.wouldDo.find((t) => t.startsWith("Write the site's values"));

test("the plan says whether Edit mode will be on, and the left list says photos need uploads when they are off", async () => {
  const on = setup({ answers: { uploads: false, ai: false } });
  const r = await on.run("dry");
  const line = sitePlan(r);
  assert.match(line, /Edit mode on/);
  assert.ok(r.leftForYou.some((l) => /photos by tapping need uploads/.test(l.text) && /Set up uploads on one site/.test(l.source ?? l.where ?? JSON.stringify(l))));
  const withUploads = await setup().run("dry");
  assert.ok(!withUploads.leftForYou.some((l) => /photos by tapping need uploads/.test(l.text)));
  const off = await setup({ answers: { editMode: false, ai: false, uploads: false } }).run("dry");
  assert.ok(!off.leftForYou.some((l) => /photos by tapping need uploads/.test(l.text)));
  const offLine = sitePlan(off);
  assert.match(offLine, /Edit mode off/);
});

test("an Edit mode answer of false is written to the config; the default writes true", async () => {
  const off = setup({ answers: { editMode: false, ai: false } });
  await off.run("apply");
  assert.match(readFileSync(join(off.siteDir, "site.config.ts"), "utf8"), /editMode: \{\n\s+enabled: false as boolean/);
  const on = setup({ answers: { ai: false } });
  await on.run("apply");
  assert.match(readFileSync(join(on.siteDir, "site.config.ts"), "utf8"), /editMode: \{\n\s+enabled: true as boolean/);
});

test("an Edit mode no is written even while the editor stays off, so the template's default never wins later", async () => {
  const { buildValues } = await import("./provision/steps.mjs");
  const a = validateAnswers({ repo: "demo-site", domain: "demo.example", businessName: "Demo Co", ownerEmails: ["owner@demo.example"], editor: true, editMode: false }).answers;
  const { values, editorEnabled } = buildValues({ a, kv: {}, org: "huston-logic" });
  assert.equal(editorEnabled, false);
  assert.equal(values.editor.editModeEnabled, false);
  assert.equal(values.editor.enabled, undefined);
  assert.equal(values.editor.aiEnabled, undefined);
});
