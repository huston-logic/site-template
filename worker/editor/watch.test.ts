// The stopped-change email (stopped-email.ts) and the timer's way in (watch.ts, worker/index.ts). Fake fetch, fake KV: no real
// email, account or secret.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { WorkerConfig } from "../config.ts";
import type { EditorEnv } from "../env.ts";
import { stoppedNotifier } from "./stopped-email.ts";
import { createStoppedWatch, FLIGHT_KEY, OWED_A_LOOK, OWED_KEY, OWED_MAX, type StoppedChange } from "./stopped-watch.ts";
import { FakeKv, testEditorConfig } from "./test-support.ts";
import { scheduledTick, WATCH_CRON, watchChanges } from "./watch.ts";

const config = (over: { agencyEmail?: string | null; siteEmail?: string | null } = {}): WorkerConfig =>
  ({
    workerName: "example-site",
    fromName: "Example Co website",
    siteEmail: "siteEmail" in over ? over.siteEmail : "owner@example.test",
    editor: testEditorConfig({ agencyEmail: over.agencyEmail ?? null }),
  }) as unknown as WorkerConfig;

const STOPPED = {
  change: 12,
  title: 'Edit mode: 1 change "quoted"\nBcc: someone@example.test',
  reasons: ["a check failed: a11y", "a check never finished: lighthouse"],
  url: "https://github.com/fake/fake/pull/12",
  checkUrl: "https://github.com/fake/fake/runs/7",
};

interface Sent {
  key: string | null;
  body: { from: string; to: string[]; reply_to: string; subject: string; text: string; html?: string };
}

async function send(made: WorkerConfig, env: EditorEnv, status = 200): Promise<{ ok: boolean; sent: Sent[] }> {
  const sent: Sent[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    sent.push({ key: new Headers(init.headers).get("idempotency-key"), body: JSON.parse(String(init.body)) as Sent["body"] });
    return new Response("{}", { status });
  }) as typeof fetch;
  try {
    return { ok: await stoppedNotifier(made, env)(STOPPED), sent };
  } finally {
    globalThis.fetch = real;
  }
}

test("the email is plain text, to the agency's address, with the reasons and both links, and the title on a line of its own", async () => {
  const { ok, sent } = await send(config({ agencyEmail: "hello@agency.example" }), { RESEND_API_KEY: "re_test" });
  assert.equal(ok, true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].key, "example-site-change-12-stopped");
  assert.equal(sent[0].body.from, "Example Co website <owner@example.test>");
  assert.deepEqual(sent[0].body.to, ["hello@agency.example"]);
  assert.equal(sent[0].body.html, undefined);
  assert.equal(sent[0].body.subject, "A change on Example Co was stopped");
  assert.equal(
    sent[0].body.text,
    [
      "A change on Example Co was stopped before it went live.",
      "",
      "Site: https://example.test",
      "Change 12:",
      '"Edit mode: 1 change "quoted" Bcc: someone@example.test"',
      "",
      "Why:",
      "- a check failed: a11y",
      "- a check never finished: lighthouse",
      "",
      "Pull request: https://github.com/fake/fake/pull/12",
      "First stopped check: https://github.com/fake/fake/runs/7",
    ].join("\n"),
  );
});

test("with no agency address it goes to the site's own, and it says false when nothing was sent", async () => {
  assert.deepEqual((await send(config(), { RESEND_API_KEY: "re_test" })).sent[0].body.to, ["owner@example.test"]);
  assert.deepEqual(await send(config(), {}), { ok: false, sent: [] });
  assert.deepEqual(await send(config({ siteEmail: null, agencyEmail: "hello@agency.example" }), { RESEND_API_KEY: "re_test" }), { ok: false, sent: [] });
  assert.equal((await send(config(), { RESEND_API_KEY: "re_test" }, 422)).ok, false);
});

test("the watch does nothing off the live site, with the editor off, or with no change in flight", async () => {
  const kv = new FakeKv();
  let reads = 0;
  const get = kv.get.bind(kv);
  kv.get = async (key, type) => (reads++, get(key, type));
  const bound = { EDITOR_KV: kv.asNamespace(), OAUTH_KV: kv.asNamespace(), ASSETS: {} as Fetcher, GITHUB_APP_PRIVATE_KEY: "key" };
  const made = config();
  made.editor.access = { teamDomain: "team", aud: "aud" };
  await watchChanges({ ...bound, SITE_ENV: "preview" }, made);
  await watchChanges({ ...bound, SITE_ENV: "production" }, { ...made, editor: { ...made.editor, enabled: false } });
  await watchChanges({ SITE_ENV: "production" }, made);
  assert.equal(reads, 0);
  await watchChanges({ ...bound, SITE_ENV: "production" }, made);
  assert.equal(reads, 1);
});

test("the two timers are told apart by their own expression: the 5-minute one never runs the 15-minute jobs", async () => {
  const ran: string[] = [];
  for (const cron of [WATCH_CRON, "*/15 * * * *"]) {
    await scheduledTick({ cron, scheduledTime: 0, noRetry() {} } as ScheduledController, { SITE_ENV: "production" }, config(), async () => void ran.push(cron));
  }
  assert.deepEqual(ran, ["*/15 * * * *"]);
});

test("the owed list holds at most 20 (the oldest drops), is tried a few at a time in turn, and is written once a look", async () => {
  const kv = new FakeKv();
  const sent: number[] = [];
  let up = false;
  const watch = createStoppedWatch({ kv: kv.asNamespace(), notify: async ({ change }) => (sent.push(change), up), now: () => new Date("2026-01-01T12:00:00.000Z") });
  const owed = Array.from({ length: OWED_MAX }, (_, i) => ({ change: 1 + i, title: "Old", reasons: ["closed by someone"], url: "https://github.com/fake/fake/pull/1" }));
  await kv.put(OWED_KEY, JSON.stringify(owed));
  await kv.put(FLIGHT_KEY, "50");
  kv.strict = true;
  const list = (): number[] => (JSON.parse(kv.store.get(OWED_KEY)?.value ?? "[]") as StoppedChange[]).map((entry) => entry.change);
  const look = async (): Promise<void> => {
    kv.resetRequest();
    // The change in flight joins the list in the same look.
    await watch.sweep(async () => void (await watch.look({ change: 50, title: "New", state: "stopped", closedByOther: true, reasons: ["closed by someone"], publishedAt: "2026-01-01T10:00:00.000Z" }, "https://github.com/fake/fake/pull/50")));
  };
  await look();
  assert.deepEqual(sent, [...owed.slice(0, OWED_A_LOOK).map((entry) => entry.change), 50]);
  assert.equal(list().length, OWED_MAX);
  assert.ok(!list().includes(1) && list().includes(50));
  assert.equal(list()[0], OWED_A_LOOK + 1, "the ones just tried wait behind the rest");
  up = true;
  sent.length = 0;
  for (let looks = 0; looks < 3; looks++) await look();
  assert.deepEqual([...sent].sort((a, b) => a - b), [...owed.slice(1).map((entry) => entry.change), 50], "each is told, once");
  assert.equal(kv.store.has(OWED_KEY), false);
});
