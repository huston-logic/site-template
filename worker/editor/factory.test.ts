import assert from "node:assert/strict";
import { test } from "node:test";
import type { WorkerConfig } from "../config.ts";
import type { EditorEnv } from "../env.ts";
import { createFakeR2 } from "../uploads/fake-r2.ts";
import type { PaymentProvider } from "../payments/types.ts";
import { sessionState } from "../payments/session-state.ts";
import { buildEditor } from "./factory.ts";
import { FakeAssets, FakeKv, testEditorConfig } from "./test-support.ts";

const RS256 = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) } as const;
const pair = (await crypto.subtle.generateKey(RS256, true, ["sign", "verify"])) as CryptoKeyPair;
const der = new Uint8Array((await crypto.subtle.exportKey("pkcs8", pair.privateKey)) as ArrayBuffer);
const PEM = `-----BEGIN PRIVATE KEY-----\n${Buffer.from(der).toString("base64")}\n-----END PRIVATE KEY-----\n`;

const config = { workerName: "example-site", editor: testEditorConfig() } as unknown as WorkerConfig;
const env: EditorEnv = {
  EDITOR_KV: new FakeKv().asNamespace(),
  ASSETS: new FakeAssets() as unknown as Fetcher,
  GITHUB_APP_PRIVATE_KEY: PEM,
};

test("buildEditor reads the site through GitHub with the configured app, repo and user agent", async () => {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, headers: Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>)) });
    if (url.endsWith("/access_tokens")) return Response.json({ token: "ghs_x", expires_at: "2026-11-25T13:00:00Z" }, { status: 201 });
    return new Response("{}", { status: 503 });
  };
  const editor = buildEditor(config, env, { fetch: fetcher, now: () => new Date("2026-11-25T12:00:00Z") });
  const result = await editor.overview();
  assert.equal(result.isError, true, "the mocked GitHub is down, so the editor answers with its plain failure");
  assert.equal(calls[0]?.url, "https://api.github.com/app/installations/2/access_tokens");
  assert.equal(calls[0]?.headers["User-Agent"] ?? calls[0]?.headers["user-agent"], "example-site-editor");
  assert.ok(calls.slice(1).every((call) => call.url.startsWith("https://api.github.com/repos/example/site/") || call.url === "https://api.github.com/graphql"));
});

test("buildEditor refuses to build without its bindings", () => {
  assert.throws(() => buildEditor(config, {}), /bindings/);
});

test("uploads are built only when enabled and both bindings exist; missing bindings are logged once and the editor still builds", async () => {
  const on = testEditorConfig({ uploads: { ...testEditorConfig().uploads, enabled: true, bucket: "example-site-uploads" } });
  const withUploads = { workerName: "example-site", editor: on } as unknown as WorkerConfig;
  const lines: string[] = [];
  const original = console.log;
  console.log = (line: string) => void lines.push(String(line));
  try {
    const bare = buildEditor(withUploads, env);
    assert.equal((await bare.uploads()).text, "Uploads aren't set up on this site yet.");
    assert.deepEqual(lines.filter((l) => l.includes("uploads_not_configured")).length, 1);
    const full = buildEditor(withUploads, { ...env, UPLOADS: createFakeR2().bucket, IMAGES: {} as ImagesBinding });
    assert.notEqual((await full.removeUpload("abcd1234")).text, "Uploads aren't set up on this site yet.");
    assert.equal(lines.filter((l) => l.includes("uploads_not_configured")).length, 1, "no log when configured");
    lines.length = 0;
    buildEditor(config, env);
    assert.equal(lines.length, 0, "disabled uploads log nothing");
  } finally {
    console.log = original;
  }
});

const LIVE_KEY = "rk_live_fakefakefake";

function withFetch(handler: (url: string) => Response) {
  const original = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    urls.push(String(input));
    return handler(String(input));
  }) as typeof fetch;
  return { urls, restore: () => void (globalThis.fetch = original) };
}

test("the certificate desk is built only with redemption on, payments set and a Stripe key of the live mode", async () => {
  const on = { workerName: "example-site", editor: testEditorConfig(), giftCardRedemption: true, payments: { provider: "stripe", currency: "usd" }, timeZone: "UTC" } as unknown as WorkerConfig;
  const notAccepted = /not accepted at booking\. Huston Logic sets that up\.$/;
  const stripe = withFetch(() => Response.json({ error: { code: "resource_missing" } }, { status: 404 }));
  try {
    for (const [name, cfg, bindings] of [
      ["no setting", config, { ...env, STRIPE_SECRET_KEY: LIVE_KEY }],
      ["setting off", { ...on, giftCardRedemption: false } as unknown as WorkerConfig, { ...env, STRIPE_SECRET_KEY: LIVE_KEY }],
      ["no payments", { ...on, payments: null } as unknown as WorkerConfig, { ...env, STRIPE_SECRET_KEY: LIVE_KEY }],
      ["no key", on, env],
      ["a test key in production", on, { ...env, STRIPE_SECRET_KEY: "rk_test_fakefakefake" }],
    ] as const) {
      const result = await buildEditor(cfg, bindings).certificate("ABCD-EFGH-JKMN");
      assert.equal(result.isError, true, name);
      assert.match(result.text, notAccepted, name);
    }
    assert.deepEqual(stripe.urls, [], "a site without the desk never calls Stripe");

    const desk = buildEditor(on, { ...env, STRIPE_SECRET_KEY: LIVE_KEY });
    const result = await desk.certificate("abcd-efgh-jkmn");
    assert.equal(result.isError, true);
    assert.match(result.text, /There is no gift certificate with that code/);
    assert.deepEqual(stripe.urls, ["https://api.stripe.com/v1/products/hl-gift-abcdefghjkmn"]);
    assert.equal((await desk.useCertificate({ code: "x", amount: "1", balanceSeen: "1", note: "n", confirmation: "y" }, { email: "owner@example.test" })).isError, true);
  } finally {
    stripe.restore();
  }
});

test("a payment page is read as open, complete, expired or unknown, and an unpaid completion is left open", async () => {
  const session = (status: string, paymentStatus: string) => ({ ok: true as const, value: { id: "cs_1", status, paymentStatus, amountTotal: 1, currency: "usd", created: 1, expiresAt: null, metadata: {}, payment: null } });
  const state = async (read: unknown) => sessionState({ readSession: async () => read } as unknown as PaymentProvider)("cs_1");
  assert.equal(await state(session("open", "unpaid")), "open");
  assert.equal(await state(session("complete", "paid")), "complete");
  assert.equal(await state(session("complete", "unpaid")), "open");
  assert.equal(await state(session("expired", "unpaid")), "expired");
  assert.equal(await state(session("weird", "unpaid")), "unknown");
  assert.equal(await state({ ok: true, value: null }), "unknown");
  assert.equal(await state({ ok: false, status: 500, code: null }), "unknown");
});
