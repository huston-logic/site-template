// A build's emails (big-email.ts, src/content/big-build-emails.ts), its way into the timer (watch.ts) and into the Worker (factory.ts).
// Fake fetch, fake KV: no real email, account or secret.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { WorkerConfig } from "../config.ts";
import type { EditorEnv } from "../env.ts";
import { BIG_MAILS, bigNotifier, type BigMail, type BigMailValues } from "./big-email.ts";
import { DEFAULT_ASK_SETTINGS } from "./edit-mode/ask/contract.ts";
import { buildBigDesk, buildBigRunner } from "./factory.ts";
import { ownerKey } from "./owner-id.ts";
import { FakeKv, testEditorConfig } from "./test-support.ts";
import { advanceBigRuns, scheduledTick, WATCH_CRON } from "./watch.ts";

const config = (perMonth = 2, over: Record<string, unknown> = {}): WorkerConfig =>
  ({
    workerName: "example-site",
    timeZone: "UTC",
    fromName: "Example Co website",
    siteEmail: "site@example.test",
    editor: testEditorConfig({ agencyEmail: "hello@agency.example", ownerEmails: ["other@example.test", "owner@example.test"], access: { teamDomain: "team", aud: "aud" }, ask: { ...DEFAULT_ASK_SETTINGS, enabled: true, bigAsks: { perMonth, selfServe: false } }, ...over }),
  }) as unknown as WorkerConfig;
const PRODUCTION: EditorEnv = { SITE_ENV: "production", RESEND_API_KEY: "re_test" };
const values = async (over: Partial<BigMailValues> = {}): Promise<BigMailValues> => ({
  build: "7", owner: await ownerKey("owner@example.test"), title: "prices as cards\nBcc: x@example.test", issueUrl: "https://github.com/fake/fake/issues/7", pullUrl: "https://github.com/fake/fake/pull/8",
  previewUrl: "https://build-ask-7-example-site.acct.workers.dev/", reasons: ["a check failed: a11y"], counted: false, next: "review", ...over,
});
interface Sent {
  key: string | null;
  to: string[];
  reply_to: string;
  subject: string;
  text: string;
  html?: string;
}
async function sent(kind: BigMail, given: BigMailValues, env = PRODUCTION, made = config()): Promise<{ ok: boolean; sent: Sent[] }> {
  const out: Sent[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    out.push({ key: new Headers(init.headers).get("idempotency-key"), ...(JSON.parse(String(init.body)) as Omit<Sent, "key">) });
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  try {
    return { ok: await bigNotifier(made, env)(kind, given), sent: out };
  } finally {
    globalThis.fetch = real;
  }
}

test("each moment is one plain-text email with a key of its own that starts with the Worker's name", async () => {
  const keys = new Set<string | null>();
  for (const kind of BIG_MAILS) {
    const { ok, sent: out } = await sent(kind, await values());
    assert.equal(ok, true);
    assert.equal(out.length, 1);
    assert.equal(out[0].key, `example-site-build-7-${kind}`);
    assert.equal(out[0].html, undefined);
    assert.deepEqual(out[0].to, [kind === "ready-owner" ? "owner@example.test" : "hello@agency.example"]);
    keys.add(out[0].key);
  }
  assert.equal(keys.size, BIG_MAILS.length);
});

test("the owner's email says the preview is ready and holds no GitHub link and none of their words; a reply reaches Huston Logic", async () => {
  const [mail] = (await sent("ready-owner", await values())).sent;
  assert.equal(mail.subject, "Your preview is ready");
  assert.match(mail.text, /^Your preview is ready\. Open your site's editor to see it\.\n/);
  assert.match(mail.text, /https:\/\/example\.test\/owner/);
  assert.doesNotMatch(mail.text, /github|cards/i);
  assert.equal(mail.reply_to, "hello@agency.example");
  // Taken off the owners' list since: nobody is written to.
  assert.deepEqual(await sent("ready-owner", await values({ owner: "0000000000000000" })), { ok: true, sent: [] });
});

test("Huston Logic's emails say what happened, why, and whether it was counted, with the words on one line", async () => {
  const failed = (await sent("failed", await values())).sent[0].text;
  assert.match(failed, /Nothing changed on the site, and it wasn't counted against the owner's month\./);
  assert.match(failed, /"prices as cards Bcc: x@example\.test"\n/);
  assert.match(failed, /Why:\n- a check failed: a11y\n/);
  assert.match((await sent("failed", await values({ counted: true }))).sent[0].text, /Nothing changed on the site\.\n/);
  assert.match((await sent("accepted", await values())).sent[0].text, /waiting for your final look\. Merge it to put it live\./);
  assert.match((await sent("accepted", await values({ next: "merged" }))).sent[0].text, /was merged and is going live/);
});

test("nothing is sent from a preview or a laptop, or with no sender set, and a refusal is said so it can be tried again", async () => {
  for (const SITE_ENV of ["preview", undefined]) assert.deepEqual(await sent("ready", await values(), { ...PRODUCTION, SITE_ENV }), { ok: true, sent: [] });
  assert.deepEqual(await sent("ready", await values(), PRODUCTION, { ...config(), siteEmail: null }), { ok: true, sent: [] });
  assert.deepEqual(await sent("ready", await values(), { SITE_ENV: "production" }), { ok: false, sent: [] });
});

const bound = (kv: FakeKv): EditorEnv => ({ ...PRODUCTION, EDITOR_KV: kv.asNamespace(), OAUTH_KV: kv.asNamespace(), ASSETS: {} as Fetcher, GITHUB_APP_PRIVATE_KEY: "key" });

test("the timer: where no build could run not even a key is read, and with none in flight one is read and nothing is asked", async () => {
  const kv = new FakeKv();
  const read: string[] = [];
  const get = kv.get.bind(kv);
  kv.get = async (key, type) => (read.push(String(key)), get(key, type));
  const never = (async () => assert.fail("nothing is asked")) as unknown as typeof fetch;
  await advanceBigRuns(bound(kv), config(0), { fetch: never });
  // As the template ships: 2 a month, and the ask box off.
  assert.equal(DEFAULT_ASK_SETTINGS.bigAsks.perMonth, 2);
  await advanceBigRuns(bound(kv), config(2, { ask: DEFAULT_ASK_SETTINGS }), { fetch: never });
  await advanceBigRuns({ ...bound(kv), SITE_ENV: "preview" }, config(), { fetch: never });
  assert.deepEqual(read, []);
  await advanceBigRuns(bound(kv), config(), { fetch: never });
  assert.deepEqual(read, ["bigruns"]);
  read.length = 0;
  await scheduledTick({ cron: WATCH_CRON, scheduledTime: 0, noRetry() {} } as ScheduledController, bound(kv), config(), async () => assert.fail("not the 5-minute timer's"));
  // The change in flight and the emails owed are one read (watch.ts).
  assert.deepEqual(read, ["flight,owed", "bigruns"], "one tick does both jobs");
  read.length = 0;
  await scheduledTick({ cron: WATCH_CRON, scheduledTime: 0, noRetry() {} } as ScheduledController, bound(kv), config(0), async () => assert.fail("not the 5-minute timer's"));
  assert.deepEqual(read, ["flight,owed"]);
});

test("the real runner is wired only while perMonth is above 0 and everything it needs is set", () => {
  const env = bound(new FakeKv());
  assert.ok(buildBigRunner(config(), env));
  assert.ok(buildBigDesk(config(), env));
  assert.equal(buildBigRunner(config(0), env), undefined);
  assert.equal(buildBigDesk(config(0), env), undefined);
  for (const over of [{ workersSubdomain: null }, { editMode: false }, { ask: { ...DEFAULT_ASK_SETTINGS, bigAsks: { perMonth: 2, selfServe: false } } }, { github: { owner: "o", repo: "r", appId: "1", installationId: "2", botLogin: null } }, { github: { owner: "o", repo: "r", appId: null, installationId: "2", botLogin: "b[bot]" } }]) assert.equal(buildBigRunner(config(2, over), env), undefined, JSON.stringify(over));
  assert.equal(buildBigRunner(config(), { ...env, GITHUB_APP_PRIVATE_KEY: undefined }), undefined);
});
