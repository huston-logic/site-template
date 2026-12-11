// Try-it mode never writes (design T7, T12). A try-it visitor has no Access sign-in, so every owner route that writes
// refuses them, with the editor and Edit mode on; and with the editor off the owner paths are not even the Worker's. The
// only route a try-it visitor can reach is the demo ask, and it writes nothing but its meter.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildWorkerConfig, type WorkerSiteConfig } from "../config.ts";
import { createWorker } from "../contact.ts";
import type { EditorEnv } from "../env.ts";
import { editorActive, isEditorPath } from "./gate.ts";
import { makeOwnerRig, RIG_SITE } from "./edit-mode-rig.ts";

const page = JSON.stringify(
  { path: "/about", title: "About", description: "About the shop.", status: "live", blocks: [{ type: "hero", content: { title: "About us" } }] },
  null,
  2,
);

/** What a try-it visitor's browser sends: the site's own origin and a JSON body, but no Access JWT (and, at most, a cookie of their own making). */
const visitor = (path: string, extra: Record<string, string> = {}, body: BodyInit | null = JSON.stringify({ path: "/about", pointer: "/blocks/0/content/title", value: "Hacked", ask: "Change the title", mode: "test" })): Request =>
  new Request(`${RIG_SITE}${path}`, {
    method: "POST",
    headers: { origin: RIG_SITE, "content-type": "application/json", "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "user-agent": "Mozilla/5.0", ...extra },
    body,
  });

const WRITE_ROUTES = ["/owner/edit/draft", "/owner/edit/publish", "/owner/edit/review", "/owner/edit/discard", "/owner/edit/undo", "/owner/edit/ask", "/owner/edit/ask/drop", "/owner/edit/ask/send", "/owner/uploads", "/owner/uploads/rename", "/owner/uploads/remove"];

test("a try-it visitor's request to every owner write route is refused and nothing is written", async () => {
  const rig = await makeOwnerRig({ "src/content/pages/about.json": page }, { ai: {} });
  const before = { puts: rig.t.kv.puts.length, keys: [...rig.t.kv.store.keys()].join(), pulls: rig.t.github.pulls.length, branches: (await rig.t.github.listBranches("")).length, issues: rig.t.github.issues.length, objects: 0 };
  const forms: Record<string, string>[] = [{}, { cookie: "hl_edit=1; hl_try=1" }, { "cf-access-jwt-assertion": "not.a.jwt" }, { "cf-access-jwt-assertion": "" }];
  for (const route of WRITE_ROUTES) {
    for (const extra of forms) {
      const response = await rig.handle(visitor(route, extra));
      assert.ok([401, 403].includes(response.status), `${route} ${JSON.stringify(extra)} gave ${response.status}`);
      await response.text();
    }
  }
  assert.equal(rig.requests.length, 0, "no ask reached the AI");
  assert.equal(rig.t.kv.puts.length, before.puts);
  assert.equal([...rig.t.kv.store.keys()].join(), before.keys);
  assert.equal(rig.t.github.pulls.length, before.pulls);
  assert.equal((await rig.t.github.listBranches("")).length, before.branches);
  assert.equal(rig.t.github.issues.length, before.issues);
  assert.equal(rig.t.r2.objects.size, before.objects);
  // The same routes work with the owner's sign-in: the refusal is the Access check, not a broken route.
  const signedIn = await rig.handle(visitor("/owner/edit/discard", { "cf-access-jwt-assertion": await (await import("./edit-mode-rig.ts")).accessToken() }));
  assert.equal(signedIn.status, 200);
});

test("a try-it visitor cannot read the owner's editor either", async () => {
  const rig = await makeOwnerRig({ "src/content/pages/about.json": page }, { ai: {} });
  for (const route of ["/owner/edit/state?path=%2Fabout", "/owner/edit/status", "/owner/edit/editor.js", "/owner/edit"]) {
    const response = await rig.handle(new Request(`${RIG_SITE}${route}`, { headers: { cookie: "hl_edit=1" } }));
    assert.ok([401, 403].includes(response.status), `${route} gave ${response.status}`);
  }
});

const SITE: WorkerSiteConfig = {
  business: { name: "Example Co", tagline: "Plain words for plain work", timeZone: "America/Chicago" },
  owner: { name: "Pat Example", role: "Founder" },
  domain: { url: RIG_SITE, workerName: "example-site", previewHostSuffix: ".workers.dev" },
  contact: {
    siteEmail: "hello@example.test",
    fromName: "Example Co",
    replyFromName: "Pat Example",
    schedulerUrl: "https://example.test/book",
    sheetWriter: "apps-script",
    sheetTabs: { production: "Submissions", preview: "Preview" },
    emailColors: { green: "#112233", ink: "#223344", ink2: "#334455", rust: "#445566", line: "#556677" },
  },
};

test("with the editor off, every owner path is a plain 404 for the entry and the contact Worker has no such route", async () => {
  const config = buildWorkerConfig({
    ...SITE,
    editor: {
      enabled: false,
      ownerEmails: [],
      access: { teamDomain: null, aud: null },
      github: { owner: null, repo: null, appId: null, installationId: null, botLogin: null },
      workersSubdomain: null,
      dailyChangeLimit: 10,
      ignoredChecks: [],
      editMode: { enabled: false, tryIt: { enabled: true, ai: { enabled: true } } },
    },
  });
  const env: EditorEnv = { SITE_ENV: "production" };
  for (const route of WRITE_ROUTES) {
    // worker/index.ts sends a path to the editor only when the gate says so; it never does while the editor is off.
    assert.equal(isEditorPath(route), true, route);
    assert.equal(editorActive(config, env, new URL(`${RIG_SITE}${route}`)), false, route);
    const response = await createWorker(config).fetch(visitor(route), env);
    assert.equal(response.status, 404, route);
  }
});

test("the demo ask writes nothing but its meter", async () => {
  const config = buildWorkerConfig({ ...SITE, editor: { enabled: false, ownerEmails: [], access: { teamDomain: null, aud: null }, github: { owner: null, repo: null, appId: null, installationId: null, botLogin: null }, workersSubdomain: null, dailyChangeLimit: 10, ignoredChecks: [], editMode: { enabled: false, tryIt: { enabled: true, ai: { enabled: true } } } } });
  const stored = new Map<string, unknown>();
  const outgoing: string[] = [];
  const { createMeterCore } = await import("../try-it/meter-core.ts");
  const core = createMeterCore({ storage: { get: async (key) => stored.get(key), put: async (key, value) => void stored.set(key, value) }, now: () => Date.UTC(2026, 11, 11, 18), timeZone: "America/Chicago", randomSalt: () => "salt", hash: async (text) => text });
  const worker = createWorker(config, undefined, false, {
    tryIt: {
      fetch: (async (url: string) => (outgoing.push(url), Response.json({ content: [{ type: "tool_use", id: "t", name: "cannot_do_here", input: { reason: "No." } }], stop_reason: "tool_use", usage: {} }))) as unknown as typeof fetch,
      verifyTurnstile: async () => ({ success: true, hostname: "example.test", action: "try-it-ask", errorCodes: [], unavailable: false }),
      meter: core,
    },
  });
  const pageJson = { path: "/about", blocks: [{ index: 0, type: "hero", fields: [{ pointer: "/title", kind: "text", label: "Title", max: 40, min: 1, required: true, value: "About us" }] }] };
  const writes: string[] = [];
  const assets = { fetch: async (request: Request) => (writes.push(`${request.method} ${new URL(request.url).pathname}`), Response.json(pageJson)) } as unknown as Fetcher;
  const response = await worker.fetch(visitor("/api/try-it/ask", { "cf-connecting-ip": "203.0.113.5" }, JSON.stringify({ page: "/about", block: null, ask: "Add a new page", earlier: null, edits: [], token: "t" })), { SITE_ENV: "production", TURNSTILE_SECRET_KEY: "s", TRY_IT_ANTHROPIC_API_KEY: "k", ASSETS: assets });
  assert.equal(response.status, 200);
  assert.deepEqual(outgoing, ["https://api.anthropic.com/v1/messages"]);
  assert.deepEqual(writes, ["GET /_try-it/pages/about.json"]);
  assert.deepEqual([...stored.keys()], ["state"]);
});
