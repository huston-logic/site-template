import assert from "node:assert/strict";
import { test } from "node:test";
import { createWorker } from "./contact.ts";
import type { WorkerConfig } from "./config.ts";
import type { ContactEnv } from "./env.ts";
import { comesDownOnItsOwn, isRebuildHook, runTimed, TIMED_PATH, type TimedDeps } from "./timed.ts";

const HOOK = "https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/0123abcd-0000-4000-8000-0123456789ab";
const MOMENT = Date.parse("2026-12-27T06:00:00Z");
const MINUTE = 60_000;

interface Run {
  events: [string, unknown][];
  posts: { url: string; init: RequestInit | undefined }[];
  reads: string[];
}
type Given = Partial<{ rebuild: boolean; siteEnv: string; hook: string | undefined; file: unknown; status: number; throws: boolean; after: number }>;

async function run(given: Given = {}): Promise<Run> {
  const out: Run = { events: [], posts: [], reads: [] };
  const file = "file" in given ? given.file : { v: 1, zone: "America/Chicago", next: [MOMENT, MOMENT + 86_400_000] };
  const deps: TimedDeps = {
    config: { timed: { rebuild: given.rebuild ?? true }, editor: { siteUrl: "https://acme.test" } as WorkerConfig["editor"], workerName: "acme", previewHostSuffix: ".workers.dev" },
    env: { SITE_ENV: given.siteEnv ?? "production", ...("hook" in given ? (given.hook === undefined ? {} : { REBUILD_HOOK_URL: given.hook }) : { REBUILD_HOOK_URL: HOOK }) },
    assets: { fetch: (async (request: Request) => {
      out.reads.push(new URL(request.url).pathname);
      return file === undefined ? new Response("no", { status: 404 }) : new Response(typeof file === "string" ? file : JSON.stringify(file));
    }) as Fetcher["fetch"] },
    fetch: (async function (this: unknown, url: string, init?: RequestInit) {
      assert.equal(this, undefined, "the runtime's own fetch refuses to be called as a method");
      out.posts.push({ url, init });
      if (given.throws) throw new Error(`no route to ${HOOK}`);
      return new Response("", { status: given.status ?? 200 });
    }) as typeof fetch,
    log: (event, detail) => void out.events.push([event, detail]),
    scheduledTime: MOMENT + (given.after ?? 5) * MINUTE,
  };
  await runTimed(deps);
  assert.ok(!JSON.stringify(out.events).includes("deploy_hooks"), "the address is never logged");
  return out;
}

test("posts once to the hook at the tick after a moment, and again six hours later, and at no other tick", async () => {
  const first = await run();
  assert.deepEqual(first.reads, [TIMED_PATH]);
  assert.deepEqual(first.posts.map((post) => post.url), [HOOK]);
  assert.equal(first.posts[0].init?.method, "POST");
  assert.equal(first.posts[0].init?.redirect, "manual");
  assert.deepEqual(first.events, [["rebuild_started", undefined]]);
  assert.equal((await run({ after: 365 })).posts.length, 1);
  for (const after of [-10, 20, 380, 1000]) assert.equal((await run({ after })).posts.length, 0, String(after));
});

test("does nothing on a preview, with the setting off, or without the secret, and says nothing", async () => {
  for (const given of [{ siteEnv: "preview" }, { siteEnv: "" }, { rebuild: false }, { hook: undefined }, { hook: "" }]) {
    assert.deepEqual(await run(given), { events: [], posts: [], reads: [] }, JSON.stringify(given));
  }
});

test("a missing or malformed list means nothing to do", async () => {
  for (const file of [undefined, "not json", null, [], { v: 2, next: [MOMENT] }, { v: 1 }, { v: 1, next: "soon" }, { v: 1, next: [String(MOMENT), null] }]) {
    const done = await run({ file });
    assert.deepEqual([done.posts, done.events], [[], []], JSON.stringify(file));
  }
});

test("an address that is not a Cloudflare deploy hook is never posted to", async () => {
  for (const hook of ["https://evil.test/hook", HOOK.replace("https", "http"), `${HOOK}/x`, `${HOOK}?to=evil`, HOOK.replace(".com", ".com.evil.test"), HOOK.replace("api.", "user@api."), "https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/short"]) {
    assert.equal(isRebuildHook(hook), false, hook);
    const done = await run({ hook });
    assert.deepEqual([done.posts, done.events], [[], [["rebuild_bad_hook", undefined]]]);
  }
});

test("a failed post is logged by its status alone", async () => {
  assert.deepEqual((await run({ status: 500 })).events, [["rebuild_failed", { status: 500 }]]);
  assert.deepEqual((await run({ status: 302 })).events, [["rebuild_failed", { status: 302 }]]);
  assert.deepEqual((await run({ throws: true })).events, [["rebuild_failed", { status: 0 }]]);
});

test("comesDownOnItsOwn needs the setting and a usable hook", () => {
  assert.equal(comesDownOnItsOwn({ timed: { rebuild: true } }, { REBUILD_HOOK_URL: HOOK }), true);
  assert.equal(comesDownOnItsOwn({ timed: { rebuild: false } }, { REBUILD_HOOK_URL: HOOK }), false);
  assert.equal(comesDownOnItsOwn({}, { REBUILD_HOOK_URL: HOOK }), false);
  assert.equal(comesDownOnItsOwn({ timed: { rebuild: true } }, {}), false);
  assert.equal(comesDownOnItsOwn({ timed: { rebuild: true } }, { REBUILD_HOOK_URL: "https://evil.test" }), false);
});

test("the Worker's timer runs it on a site with no payments and no booking", async () => {
  const { workerConfig } = await import("./config.ts");
  const posts: string[] = [];
  const config: WorkerConfig = { ...workerConfig, payments: null, booking: null, timed: { rebuild: true }, workerName: "acme", editor: { ...workerConfig.editor, siteUrl: "https://acme.test" } };
  const worker = createWorker(config, undefined, undefined, { timedFetch: (async (url: string) => (posts.push(url), new Response(""))) as unknown as typeof fetch });
  const env: ContactEnv = { SITE_ENV: "production", REBUILD_HOOK_URL: HOOK, ASSETS: { fetch: async () => Response.json({ v: 1, zone: "UTC", next: [MOMENT] }) } as unknown as Fetcher };
  await worker.scheduled({ scheduledTime: MOMENT + MINUTE, cron: "*/15 * * * *", noRetry() {} } as ScheduledController, env);
  assert.deepEqual(posts, [HOOK]);
  await worker.scheduled({ scheduledTime: MOMENT + 20 * MINUTE, cron: "*/15 * * * *", noRetry() {} } as ScheduledController, env);
  assert.equal(posts.length, 1);
});
