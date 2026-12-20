import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { validateAnswers } from "./provision/answers.mjs";
import { formatCheck, runCheck } from "./provision/check.mjs";
import { FAKE_SECRET, makeFakeIo } from "./provision/fake-io.mjs";
import { readOnly } from "./provision/io.mjs";
import { runProvision } from "./provision/steps.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8");
const BASE = { repo: "demo-site", domain: "demo.example", businessName: "Demo Co", ownerEmails: ["owner@demo.example"], editor: true, uploads: true, appSlug: "acme-app", editMode: true, ai: true, signInLink: true };

/** A site that `--apply` finished, with the register PR merged. */
async function completeSite(extraFake = {}) {
  const { answers } = validateAnswers(BASE);
  const siteDir = join(mkdtempSync(join(tmpdir(), "prov-check-")), "demo-site");
  const io = makeFakeIo({
    root,
    hostingMd: read("docs/HOSTING.md"),
    siteConfigText: read("site.config.ts"),
    overrides: {
      cf: { workerSecrets: [] },
      answers: { ".pem": "~/key.pem" },
      secrets: { RESEND_API_KEY: FAKE_SECRET, SHEET_WEBHOOK_URL: FAKE_SECRET, SHEET_WEBHOOK_SECRET: FAKE_SECRET, ANTHROPIC_API_KEY: FAKE_SECRET },
      secretFiles: { "/home/fake/key.pem": FAKE_SECRET },
      ...extraFake,
    },
  });
  await runProvision({ answers, io, mode: "apply", templateRoot: root, siteDir, today: "2026-12-20", sleep: async () => {} });
  io.state.hosting.main = io.state.hosting["provision/hosting-demo-site"];
  io.calls.length = 0;
  return { io, siteDir };
}

const byName = (items, part) => items.find((i) => i.name.includes(part));

test("on a complete site every item is set, except the preview secrets, which are checked by hand", async () => {
  const { io, siteDir } = await completeSite();
  const { items } = await runCheck({ siteDir, io: readOnly(io), templateRoot: root });
  const notSet = items.filter((i) => i.status !== "set");
  assert.deepEqual(notSet.map((i) => i.name), ["Secrets for previews"]);
  assert.equal(notSet[0].status, "unknown");
  assert.match(notSet[0].next, /wrangler preview base-config/);
  assert.ok(items.length >= 25, `only ${items.length} items`);
  for (const area of ["GitHub", "Register", "Cloudflare", "Editor"]) assert.ok(items.some((i) => i.area === area));
});

test("--check attempts no write: only GET calls reach GitHub and Cloudflare", async () => {
  const { io, siteDir } = await completeSite();
  await runCheck({ siteDir, io: readOnly(io), templateRoot: root });
  assert.deepEqual(io.calls.filter((c) => (c.kind === "gh" || c.kind === "cf") && c.method !== "GET"), []);
  assert.deepEqual(io.calls.filter((c) => c.kind === "wrangler" || c.kind === "run"), []);
  assert.deepEqual(io.calls.filter((c) => c.kind === "git").map((c) => c.args[0]), ["remote"]);
});

test("a missing label, secret, bucket rule and Access email are each reported with a next step", async () => {
  const { io, siteDir } = await completeSite();
  io.state.labels["huston-logic/demo-site"] = [];
  io.state.cf.workerSecrets = io.state.cf.workerSecrets.filter((n) => n !== "RESEND_API_KEY");
  io.state.cf.lifecycle["demo-site-uploads"] = [];
  io.state.cf.accessApps[0].policies = [{ include: [{ email: { email: "someone-else@demo.example" } }] }];
  const { items } = await runCheck({ siteDir, io: readOnly(io), templateRoot: root });
  for (const part of ["Label owner-request", "Secret RESEND_API_KEY", "Bucket 31-day rule", "Access allow list"]) {
    const it = byName(items, part);
    assert.equal(it.status, "missing", part);
    assert.ok(it.next && it.next.length > 10, `${part} needs a next step`);
  }
  assert.match(byName(items, "Access allow list").next, /owner@demo\.example/);
  assert.equal(items.filter((i) => i.status === "missing").length, 4);
  const text = formatCheck(items);
  assert.match(text, /MISSING {2}Label owner-request/);
  assert.match(text, /next: .*provision/);
  assert.match(text, /\d+ set, 4 missing, 1 unknown\./);
});

test("a Cloudflare 500 gives unknown, not a throw", async () => {
  const { io, siteDir } = await completeSite();
  io.state.cf.failPaths["/storage/kv/namespaces"] = { reply: { status: 500, json: null } };
  const { items } = await runCheck({ siteDir, io: readOnly(io), templateRoot: root });
  assert.equal(byName(items, "KV namespace OAUTH_KV").status, "unknown");
  assert.equal(byName(items, "KV namespace EDITOR_KV").status, "unknown");
});

test("a site with the register row missing says so", async () => {
  const { io, siteDir } = await completeSite();
  io.state.hosting.main = read("docs/HOSTING.md");
  const { items } = await runCheck({ siteDir, io: readOnly(io), templateRoot: root });
  assert.equal(byName(items, "docs/HOSTING.md row").status, "missing");
});

test("with no Cloudflare sign-in the Cloudflare items are one unknown line", async () => {
  const { io, siteDir } = await completeSite();
  io.env.CLOUDFLARE_API_TOKEN = "";
  const { items } = await runCheck({ siteDir, io: readOnly(io), templateRoot: root });
  assert.equal(items.filter((i) => i.area === "Cloudflare").length, 1);
  assert.equal(byName(items, "Sign-in").status, "unknown");
});

test("C9: a config with no editor.uploads and no editor.kv gives unknown items, never a TypeError", async () => {
  const { io, siteDir } = await completeSite();
  io.state.configTransform = (c) => {
    delete c.editor.uploads;
    delete c.editor.kv;
    delete c.editor.access;
    delete c.contact.rateLimitIds;
  };
  const { items } = await runCheck({ siteDir, io: readOnly(io), templateRoot: root });
  assert.equal(byName(items, "KV namespace OAUTH_KV").status, "unknown");
  assert.equal(byName(items, "KV namespace EDITOR_KV").status, "unknown");
  assert.equal(byName(items, "docs/HOSTING.md row").status, "unknown");
  assert.equal(items.some((i) => i.name.includes("R2 bucket")), false);
  assert.ok(items.some((i) => i.status === "set"));
});

test("C9: a config with no editor or domain section is unknown, not a crash", async () => {
  const { io, siteDir } = await completeSite();
  io.state.configTransform = (c) => {
    delete c.editor;
  };
  await runCheck({ siteDir, io: readOnly(io), templateRoot: root });
  io.state.configTransform = (c) => {
    delete c.domain;
  };
  const { items } = await runCheck({ siteDir, io: readOnly(io), templateRoot: root });
  assert.equal(items[0].status, "unknown");
});

test("S11: a config that will not load, or a Worker or bucket name that is not a plain name, is unknown and reads no Cloudflare", async () => {
  const { io, siteDir } = await completeSite();
  for (const transform of [(c) => { c.domain.workerName = "../../evil"; }, (c) => { c.domain.workerName = "a/b?x=1"; }]) {
    io.state.configTransform = transform;
    io.calls.length = 0;
    const { items } = await runCheck({ siteDir, io: readOnly(io), templateRoot: root });
    assert.equal(items.at(-1).status, "unknown");
    assert.equal(io.calls.some((c) => c.kind === "cf"), false);
  }
  io.state.configTransform = (c) => { c.editor.uploads.bucket = "../x"; };
  const { items } = await runCheck({ siteDir, io: readOnly(io), templateRoot: root });
  assert.equal(byName(items, "R2 bucket").status, "unknown");
  io.state.configTransform = null;
  io.loadConfig = async () => { throw new Error("nope"); };
  assert.equal((await runCheck({ siteDir, io: readOnly(io), templateRoot: root })).items[0].status, "unknown");
});

test("S10: an account id that is not 32 hex characters reads no Cloudflare", async () => {
  const { io, siteDir } = await completeSite();
  io.env.CLOUDFLARE_ACCOUNT_ID = "acct1";
  const { items } = await runCheck({ siteDir, io: readOnly(io), templateRoot: root });
  assert.equal(byName(items, "Sign-in").status, "unknown");
});

test("C6: the bucket rule is judged by its id and its 31 days", async () => {
  const { io, siteDir } = await completeSite();
  const rule = (extra) => [{ id: "expire-inbox", deleteObjectsTransition: { condition: { type: "Age", maxAge: 2678400 } }, ...extra }];
  io.state.cf.lifecycle["demo-site-uploads"] = [{ id: "something-else", deleteObjectsTransition: { condition: { maxAge: 2678400 } } }];
  assert.equal(byName((await runCheck({ siteDir, io: readOnly(io), templateRoot: root })).items, "Bucket 31-day rule").status, "missing");
  io.state.cf.lifecycle["demo-site-uploads"] = [{ id: "expire-inbox", deleteObjectsTransition: { condition: { maxAge: 100 } } }];
  assert.equal(byName((await runCheck({ siteDir, io: readOnly(io), templateRoot: root })).items, "Bucket 31-day rule").status, "missing");
  io.state.cf.lifecycle["demo-site-uploads"] = rule({});
  assert.equal(byName((await runCheck({ siteDir, io: readOnly(io), templateRoot: root })).items, "Bucket 31-day rule").status, "set");
  io.calls.length = 0;
  await runCheck({ siteDir, io: readOnly(io), templateRoot: root });
  assert.equal(io.calls.some((c) => c.kind === "cf" && /\/r2\/buckets$/.test(c.path)), false, "no bucket listing");
});

const PLAN_NAME = "Workers plan";
const sub = (extra) => ({ id: "s1", rate_plan: { id: "x", public_name: "Other" }, ...extra });

test("the Workers plan: a Workers Paid subscription is set", async () => {
  const { io, siteDir } = await completeSite();
  io.state.cf.subscriptions = [sub({ rate_plan: { id: "workers_paid", public_name: "Workers Paid" } })];
  const item = byName((await runCheck({ siteDir, io: readOnly(io), templateRoot: root })).items, PLAN_NAME);
  assert.equal(item.status, "set");
  assert.equal(item.name, "Workers plan: Workers Paid");
});

test("the Workers plan: matches on product name or plan id, case-insensitively", async () => {
  const { io, siteDir } = await completeSite();
  io.state.cf.subscriptions = [sub({ product: { name: "WORKERS PAID" } })];
  assert.equal(byName((await runCheck({ siteDir, io: readOnly(io), templateRoot: root })).items, PLAN_NAME).status, "set");
  io.state.cf.subscriptions = [sub({ rate_plan: { id: "Workers_Paid_Bundled" } })];
  assert.equal(byName((await runCheck({ siteDir, io: readOnly(io), templateRoot: root })).items, PLAN_NAME).status, "set");
});

test("the Workers plan: an empty list or other subscriptions only is Free, a warning that points to HOSTING.md", async () => {
  const { io, siteDir } = await completeSite();
  for (const list of [[], [sub({ product: { name: "Pro Zone" } })]]) {
    io.state.cf.subscriptions = list;
    const item = byName((await runCheck({ siteDir, io: readOnly(io), templateRoot: root })).items, PLAN_NAME);
    assert.equal(item.status, "missing");
    assert.equal(item.name, "Workers plan: Workers Free: no Workers Paid subscription on this account");
    assert.match(item.next, /Workers Paid/);
    assert.match(item.next, /docs\/HOSTING\.md/);
  }
});

test("the Workers plan: a refused token is unknown and names the permission, without the error text", async () => {
  const { io, siteDir } = await completeSite();
  for (const reply of [{ status: 403, json: { success: false, errors: [{ code: 9109, message: "SECRET-DETAIL account abc" }] } }, { status: 200, json: { success: false, errors: [{ code: 10000, message: "Authentication error" }] } }]) {
    io.state.cf.failPaths["/subscriptions"] = { reply };
    const item = byName((await runCheck({ siteDir, io: readOnly(io), templateRoot: root })).items, PLAN_NAME);
    assert.equal(item.status, "unknown");
    assert.equal(item.name, "Workers plan: unknown: this token cannot read the account's subscriptions");
    assert.match(item.next, /Account > Billing > Read/);
    assert.doesNotMatch(JSON.stringify(item), /SECRET-DETAIL/);
  }
});

test("the Workers plan: an odd shape or another failure is unknown with no error text", async () => {
  const { io, siteDir } = await completeSite();
  io.state.cf.failPaths["/subscriptions"] = { reply: { status: 200, json: { success: true, result: { not: "a list" } } } };
  let item = byName((await runCheck({ siteDir, io: readOnly(io), templateRoot: root })).items, PLAN_NAME);
  assert.equal(item.status, "unknown");
  assert.equal(item.name, "Workers plan: unknown");
  io.state.cf.failPaths["/subscriptions"] = { reply: { status: 500, json: { success: false, errors: [{ code: 1, message: "SECRET-DETAIL" }] } } };
  item = byName((await runCheck({ siteDir, io: readOnly(io), templateRoot: root })).items, PLAN_NAME);
  assert.equal(item.name, "Workers plan: unknown");
  assert.doesNotMatch(JSON.stringify(item), /SECRET-DETAIL|HTTP|500/);
});

test("the Workers plan: a list holding junk entries does not throw", async () => {
  const { io, siteDir } = await completeSite();
  io.state.cf.subscriptions = [null, 5, "x", {}, sub({ rate_plan: null })];
  assert.equal(byName((await runCheck({ siteDir, io: readOnly(io), templateRoot: root })).items, PLAN_NAME).status, "missing");
});
