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
