import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { resetAccessKeyCache } from "./access.ts";
import { ownerKey } from "./owner-id.ts";
import { handleOwner, sameOriginPost, type OAuthHelpersLike, type OwnerContext } from "./owner-routes.ts";
import type { ChangeView, ProposalView, ThemeColors } from "./owner-page.ts";
import { makeTestEditor, testEditorConfig } from "./test-support.ts";
import type { Editor, ToolResult } from "./types.ts";

const TEAM = "example-team.cloudflareaccess.com";
const AUD = "aud-tag-0123456789abcdef";
const SITE = "https://example.test";
const THEME: ThemeColors = { white: "#ffffff", ink: "#1c1917", ink2: "#44403c", silver: "#f5f5f4", silver2: "#e7e5e4", green: "#1e4fa3", greenDeep: "#173b7a", rust: "#9a3412", line: "#d6d3d1", tint: "#e8eefa" };
const RS256 = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) } as const;
const b64json = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

const pair = (await crypto.subtle.generateKey(RS256, true, ["sign", "verify"])) as CryptoKeyPair;
const jwk = { ...((await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey), kid: "k1", use: "sig", alg: "RS256" };
const accessFetch = (async () => Response.json({ keys: [jwk] })) as typeof fetch;

async function token(email: string): Promise<string> {
  const head = b64json({ alg: "RS256", typ: "JWT", kid: "k1" });
  const now = Date.now() / 1000;
  const body = b64json({ iss: `https://${TEAM}`, aud: [AUD], email, nbf: now - 10, exp: now + 600 });
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${Buffer.from(sig).toString("base64url")}`;
}

const result = <T>(text: string, data: T, isError?: boolean): ToolResult<T> => ({ text, data, ...(isError ? { isError } : {}) });

interface Fake {
  editor: Editor;
  calls: string[];
  waiting: ToolResult<ProposalView[]>;
  recent: ToolResult<ChangeView[]>;
  undo: ToolResult;
}

function fakeEditor(): Fake {
  const state: Fake = {
    calls: [],
    waiting: result("", [{ id: "p1", summary: "Update the hours", createdAt: "2026-01-01T12:00:00.000Z", changeList: "Page /about: hours change", previewLink: "https://preview.example.test", uploads: [] }]),
    recent: result("", [{ change: 12, title: "Update hours", state: "live", publishedAt: "2026-01-01T10:00:00.000Z", liveAt: "2026-01-01T10:05:00.000Z" }]),
    undo: result("Proposal p9: Withdraw", { proposal_id: "p9" }),
    editor: undefined as unknown as Editor,
  };
  const note = (name: string) => state.calls.push(name);
  state.editor = {
    waiting: async () => (note("waiting"), state.waiting),
    recent: async () => (note("recent"), state.recent),
    uploads: async () => (note("uploads"), result("Uploads aren't set up on this site yet.", [], true)),
    quickJobs: async () => result("Quick changes.", { list: [], doable: [] }),
    publish: async (id: string, words: string) => (note(`publish:${id}:${words}`), result("Change 13 was opened.", {})),
    discard: async (id: string) => (note(`discard:${id}`), result("Proposal discarded.", {})),
    undo: async (n: number) => (note(`undo:${n}`), state.undo),
    renameUpload: async (id: string, name: string) => (note(`rename:${id}:${name}`), result("Renamed.", {})),
  } as unknown as Editor;
  return state;
}

interface OAuthFake {
  oauth: OAuthHelpersLike;
  calls: string[];
  fail: { value: boolean };
}

function fakeOAuth(overrides: { redirectUri?: string; loopback?: boolean; clientName?: string } = {}): OAuthFake {
  const calls: string[] = [];
  const fail = { value: false };
  const authRequest = { scope: ["editor"], clientId: "c1" };
  const oauth: OAuthHelpersLike = {
    parseAuthRequest: async () => (fail.value ? Promise.reject(new Error("bad")) : authRequest),
    describeConsent: async () => ({
      clientName: overrides.clientName ?? "Claude",
      redirectUri: overrides.redirectUri ?? "https://claude.ai/api/mcp/auth_callback",
      redirectHost: new URL(overrides.redirectUri ?? "https://claude.ai/api/mcp/auth_callback").hostname,
      redirectIsLoopback: overrides.loopback ?? false,
    }),
    beginConsent: async () => ({ handle: "h-123", headers: new Headers({ "set-cookie": "__Host-consent=abc; Secure" }) }),
    approveConsent: async (_r, handle) => {
      calls.push(`approve:${handle}`);
      if (fail.value) throw new Error("used");
      return { request: authRequest, headers: new Headers({ "set-cookie": "cleared=1" }) };
    },
    denyConsent: async (_r, handle) => {
      calls.push(`deny:${handle}`);
      if (fail.value) throw new Error("used");
      return { request: authRequest, redirectTo: "https://claude.ai/cb?error=access_denied", headers: new Headers({ "set-cookie": "denied=1" }) };
    },
    completeAuthorization: async (options) => {
      calls.push(`complete:${options.userId}:${JSON.stringify(options.metadata)}:${JSON.stringify(options.props)}`);
      return { redirectTo: "https://claude.ai/cb?code=xyz" };
    },
  };
  return { oauth, calls, fail };
}

function context(editor: Editor, oauth: OAuthHelpersLike, extra: Partial<OwnerContext> = {}): OwnerContext {
  return { editor, config: testEditorConfig({ access: { teamDomain: TEAM, aud: AUD } }), oauth, theme: THEME, fetch: accessFetch, ...extra };
}

async function call(ctx: OwnerContext, path: string, init: { method?: string; form?: Record<string, string>; headers?: Record<string, string>; email?: string | null } = {}): Promise<Response> {
  const headers: Record<string, string> = { ...(init.headers ?? {}) };
  if (init.email !== null) headers["Cf-Access-Jwt-Assertion"] = await token(init.email ?? "owner@example.test");
  let body: string | undefined;
  if (init.form) {
    body = new URLSearchParams(init.form).toString();
    headers["content-type"] ??= "application/x-www-form-urlencoded";
    headers.origin ??= SITE;
  }
  return handleOwner(new Request(`${SITE}${path}`, { method: init.method ?? (init.form ? "POST" : "GET"), headers, ...(body !== undefined ? { body } : {}) }), ctx);
}

beforeEach(() => resetAccessKeyCache());

test("every route needs the signed-in owner", async () => {
  const fake = fakeEditor();
  const ctx = context(fake.editor, fakeOAuth().oauth);
  for (const [path, method] of [["/owner", "GET"], ["/owner/publish?proposal=p1", "GET"], ["/owner/connect", "GET"], ["/owner/undo", "POST"], ["/owner/publish", "POST"], ["/owner/discard", "POST"], ["/owner/connect", "POST"]] as const) {
    assert.equal((await call(ctx, path, { method, email: null })).status, 401, `${method} ${path} without a token`);
    assert.equal((await call(ctx, path, { method, email: "stranger@example.test" })).status, 403, `${method} ${path} for a stranger`);
  }
  assert.deepEqual(fake.calls, []);
});

test("the home page renders from data, with the exact security headers, and a GET changes nothing", async () => {
  const fake = fakeEditor();
  const response = await call(context(fake.editor, fakeOAuth().oauth), "/owner");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(
    response.headers.get("content-security-policy"),
    "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  );
  const page = await response.text();
  assert.doesNotMatch(page, /<script/, "no script tag while uploads are not set up");
  assert.match(page, /Uploads aren't set up on this site yet\./);
  assert.match(page, /Update the hours/);
  assert.match(page, /Change 12: Update hours/);
  assert.match(page, /owner@example\.test/);
  assert.deepEqual(fake.calls.sort(), ["recent", "uploads", "waiting"]);
});

test("a chunked POST body over 8 KB with no Content-Length is refused without being read whole", async () => {
  const ctx = context(fakeEditor().editor, fakeOAuth().oauth);
  let pulled = 0;
  const chunk = new TextEncoder().encode(`proposal=${"x".repeat(1023)}`);
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulled += 1;
      if (pulled > 1000) return controller.close();
      controller.enqueue(chunk);
    },
  });
  const request = new Request(`${SITE}/owner/publish`, {
    method: "POST",
    headers: { "Cf-Access-Jwt-Assertion": await token("owner@example.test"), "content-type": "application/x-www-form-urlencoded", origin: SITE },
    body,
    duplex: "half",
  } as RequestInit);
  assert.equal(request.headers.get("content-length"), null);
  const response = await handleOwner(request, ctx);
  assert.equal(response.status, 403);
  assert.ok(pulled < 20, `read ${pulled} chunks`);
});

test("home page with nothing shows the empty states (real editor)", async () => {
  const { editor } = makeTestEditor();
  const page = await (await call(context(editor, fakeOAuth().oauth), "/owner")).text();
  assert.match(page, /Nothing is waiting\./);
  assert.match(page, /No changes yet\./);
});

test("home: a closed change is said to be in the owner's changes only when their own draft has it (real editor)", async () => {
  const again = "It is in your changes again: publish when you like.";
  const t = makeTestEditor({ config: { editMode: true, access: { teamDomain: TEAM, aud: AUD } }, deps: { notify: async () => true } });
  const home = async () => (await call(context(t.editor, fakeOAuth().oauth, { config: t.config }), "/owner")).text();
  const op = (value: string) => ({ op: "set", page: "/", pointer: "/blocks/0/content/title", value });
  const owner = { email: "owner@example.test" };
  // From chat: nothing was kept for it.
  const chat = (await t.editor.propose({ summary: "From chat", operations: [op("From chat")] }, owner)).data as { proposal_id: string };
  await t.editor.publish(chat.proposal_id, "Yes", owner);
  t.github.close(1);
  const first = await home();
  assert.match(first, /<p>Huston Logic took your last change back before it went live\.<\/p>/);
  assert.ok(!first.includes(again));
  // From Edit mode: it is kept.
  await t.editor.editSave(owner, { page: "/", pointer: "/blocks/0/content/title", value: "Typed here" });
  const { proposal } = (await t.editor.editReview(owner)).data as { proposal: string };
  await t.editor.publish(proposal, "Yes", owner);
  await t.editor.editPublished(owner, proposal, 2);
  t.github.close(2);
  assert.equal((await home()).split(again).length, 2, "the row of change 2 alone");
});

test("past the limit, a request from the editor's script gets JSON saying how long to wait; a page keeps its page", async () => {
  const limited = (at: string) => context(fakeEditor().editor, fakeOAuth().oauth, { now: () => new Date(at), rateLimit: { limit: async () => ({ success: false }) } });
  for (const [at, wait] of [["2026-01-01T12:00:00.000Z", 60], ["2026-01-01T12:00:18.200Z", 42], ["2026-01-01T12:00:59.999Z", 1]] as const) {
    for (const path of ["/owner/edit/status", "/owner/uploads"]) {
      const response = await call(limited(at), path, { headers: { accept: "application/json" } });
      assert.equal(response.status, 429);
      assert.match(response.headers.get("content-type") ?? "", /^application\/json/);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.equal(response.headers.get("retry-after"), String(wait));
      assert.deepEqual(await response.json(), { ok: false, wait, message: "Slow down for a minute, then try again." });
    }
  }
  const page = await call(limited("2026-01-01T12:00:00.000Z"), "/owner", { headers: { accept: "text/html,*/*" } });
  assert.equal(page.status, 429);
  assert.match(page.headers.get("content-type") ?? "", /^text\/html/);
  assert.equal(page.headers.get("retry-after"), null);
  assert.equal((await call(limited("2026-01-01T12:00:00.000Z"), "/owner/edit/status", { headers: { accept: "application/json" }, email: null })).status, 401, "the sign-in comes first");
});

test("rate limit: keyed by the owner hash, and a refusal is 429", async () => {
  const keys: string[] = [];
  const ok = context(fakeEditor().editor, fakeOAuth().oauth, { rateLimit: { limit: async ({ key }) => (keys.push(key), { success: true }) } });
  assert.equal((await call(ok, "/owner")).status, 200);
  assert.deepEqual(keys, [`user:${await ownerKey("owner@example.test")}`]);
  const limited = context(fakeEditor().editor, fakeOAuth().oauth, { rateLimit: { limit: async () => ({ success: false }) } });
  assert.equal((await call(limited, "/owner")).status, 429);
});

test("unknown path is 404 and a wrong method is 405", async () => {
  const ctx = context(fakeEditor().editor, fakeOAuth().oauth);
  assert.equal((await call(ctx, "/owner/nothing")).status, 404);
  assert.equal((await call(ctx, "/owner", { method: "POST", form: { a: "b" } })).status, 405);
  assert.equal((await call(ctx, "/owner/undo")).status, 405);
  assert.equal((await call(ctx, "/owner/discard", { method: "DELETE" })).status, 405);
});

test("a POST needs the site's own Origin, or null with the browser's same-origin mark, a form body and at most 8 KB", async () => {
  const fake = fakeEditor();
  const ctx = context(fake.editor, fakeOAuth().oauth);
  const form = { proposal: "p1" };
  const forbidden = async (init: Parameters<typeof call>[2]) => {
    const response = await call(ctx, "/owner/publish", init);
    assert.equal(response.status, 403);
    assert.match(await response.text(), /That form didn&#39;t come from this page\./);
  };
  await forbidden({ form, headers: { origin: "https://evil.test" } });
  await forbidden({ form, headers: { "sec-fetch-site": "cross-site" } });
  await forbidden({ form, headers: { "content-type": "application/json" } });
  await forbidden({ form: { proposal: "x".repeat(9000) } });
  const noOrigin = await handleOwner(
    new Request(`${SITE}/owner/publish`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await token("owner@example.test"), "content-type": "application/x-www-form-urlencoded" }, body: "proposal=p1" }),
    ctx,
  );
  assert.equal(noOrigin.status, 403);
  assert.deepEqual(fake.calls, []);
  assert.equal((await call(ctx, "/owner/publish", { form, headers: { "sec-fetch-site": "same-origin" } })).status, 200);
});

test("sameOriginPost: the site's own Origin, or the null a no-referrer form post sends with the browser's same-origin mark", () => {
  const cases: [origin: string | null, site: string | null, accepted: boolean][] = [
    [SITE, "same-origin", true],
    [SITE, null, true],
    [SITE, "cross-site", false],
    [SITE, "same-site", false],
    [SITE, "none", false],
    ["null", "same-origin", true],
    ["null", null, false],
    ["null", "cross-site", false],
    ["null", "same-site", false],
    ["null", "none", false],
    ["null", "", false],
    ["null", "Same-Origin", false],
    [null, "same-origin", false],
    [null, null, false],
    ["", "same-origin", false],
    ["NULL", "same-origin", false],
    ["https://evil.test", "same-origin", false],
    ["https://evil.test", null, false],
    [`${SITE}.evil.test`, "same-origin", false],
    ["http://example.test", "same-origin", false],
  ];
  for (const [origin, site, accepted] of cases) assert.equal(sameOriginPost({ origin, site }, SITE), accepted, `origin ${origin}, site ${site}`);
});

test("a plain form post from the owner page (Origin null, same-origin) is accepted", async () => {
  const fake = fakeEditor();
  const ctx = context(fake.editor, fakeOAuth().oauth);
  const headers = { origin: "null", "sec-fetch-site": "same-origin" };
  assert.equal((await call(ctx, "/owner/publish", { form: { proposal: "p1" }, headers })).status, 200);
  assert.equal((await call(ctx, "/owner/uploads/rename", { form: { id: "up000001", name: "Front" }, headers })).status, 200);
  assert.deepEqual(fake.calls.map((c) => c.split(":").slice(0, 2).join(":")), ["publish:p1", "rename:up000001"]);
});

test("Origin null is refused without the browser's same-origin mark", async () => {
  const fake = fakeEditor();
  const ctx = context(fake.editor, fakeOAuth().oauth);
  for (const site of [undefined, "cross-site", "same-site", "none"]) {
    const headers = { origin: "null", ...(site ? { "sec-fetch-site": site } : {}) };
    for (const [path, form] of [["/owner/publish", { proposal: "p1" }], ["/owner/uploads/rename", { id: "up000001", name: "Front" }]] as const) {
      assert.equal((await call(ctx, path, { form, headers })).status, 403, `${path}, ${site ?? "no Sec-Fetch-Site"}`);
    }
  }
  assert.deepEqual(fake.calls, []);
});

test("Publish and Undo go through a confirm page: GETs never act, the confirm page shows the list and two forms", async () => {
  const fake = fakeEditor();
  const ctx = context(fake.editor, fakeOAuth().oauth);
  const page = await (await call(ctx, "/owner/publish?proposal=p1")).text();
  assert.match(page, /<h1>Publish this change\?<\/h1>/);
  assert.match(page, /Page \/about: hours change/);
  assert.match(page, /action="\/owner\/publish"/);
  assert.match(page, /action="\/owner\/discard"/);
  assert.equal((await call(ctx, "/owner/publish?proposal=missing")).status, 404);
  assert.deepEqual(fake.calls, ["waiting", "waiting"]);

  const undo = await call(ctx, "/owner/undo", { form: { change: "12" } });
  assert.equal(undo.status, 303);
  assert.equal(undo.headers.get("location"), "/owner/publish?proposal=p9");
  assert.ok(!fake.calls.some((c) => c.startsWith("publish")), "undo only prepares the proposal");

  fake.undo = result("Change 12 can't be undone.", {}, true);
  const failed = await call(ctx, "/owner/undo", { form: { change: "12" } });
  assert.equal(failed.status, 400);
  assert.match(await failed.text(), /Change 12 can&#39;t be undone\./);
});

test("Publish passes the owner's approval wording; Discard discards", async () => {
  const fake = fakeEditor();
  const ctx = context(fake.editor, fakeOAuth().oauth);
  const published = await call(ctx, "/owner/publish", { form: { proposal: "p1" } });
  assert.equal(published.status, 200);
  assert.match(await published.text(), /Change 13 was opened\./);
  await call(ctx, "/owner/discard", { form: { proposal: "p1" } });
  assert.deepEqual(fake.calls, ["publish:p1:Approved on the owner page by the signed-in owner.", "discard:p1"]);
});

test("text from the owner's own proposals is escaped", async () => {
  const fake = fakeEditor();
  fake.waiting = result("", [{ id: "p1", summary: "<img src=x onerror=alert(1)>", createdAt: "2026-01-01T12:00:00.000Z", changeList: "<script>alert(2)</script>", previewLink: null, uploads: [] }]);
  const ctx = context(fake.editor, fakeOAuth().oauth);
  for (const path of ["/owner", "/owner/publish?proposal=p1"]) {
    const page = await (await call(ctx, path)).text();
    assert.ok(!page.includes("<img src=x"), path);
    assert.ok(!page.includes("<script>alert"), path);
    assert.match(page, /&lt;img src=x onerror=alert\(1\)&gt;/);
  }
});

test("consent page shows the client name and redirect host, and sends the library's headers", async () => {
  const fake = fakeOAuth({ clientName: "Evil <b>App</b>" });
  const response = await call(context(fakeEditor().editor, fake.oauth), "/owner/connect?client_id=c1");
  assert.equal(response.status, 200);
  const page = await response.text();
  assert.match(page, /Allow Evil &lt;b&gt;App&lt;\/b&gt; to edit Example Co\?/);
  assert.match(page, /It will send its sign-in to claude\.ai\./);
  assert.match(page, /name="handle" value="h-123"/);
  assert.equal(response.headers.get("set-cookie"), "__Host-consent=abc; Secure");
  assert.match(response.headers.get("content-security-policy") ?? "", /form-action 'self' https:\/\/claude\.ai;/);
  assert.match(response.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
});

test("consent page warns about a loopback redirect and allows exactly that origin", async () => {
  const fake = fakeOAuth({ redirectUri: "http://127.0.0.1:33418/callback", loopback: true });
  const response = await call(context(fakeEditor().editor, fake.oauth), "/owner/connect");
  assert.match(await response.text(), /running on this computer/);
  assert.match(response.headers.get("content-security-policy") ?? "", /form-action 'self' http:\/\/127\.0\.0\.1:33418;/);
  const plain = fakeOAuth({ redirectUri: "http://example.org/cb" });
  const other = await call(context(fakeEditor().editor, plain.oauth), "/owner/connect");
  assert.doesNotMatch(other.headers.get("content-security-policy") ?? "", /example\.org/);
});

test("consent GET with a bad request is a 400 page", async () => {
  const fake = fakeOAuth();
  fake.fail.value = true;
  assert.equal((await call(context(fakeEditor().editor, fake.oauth), "/owner/connect")).status, 400);
});

test("Allow completes the authorization for the hashed owner and redirects with the library's headers", async () => {
  const fake = fakeOAuth();
  const response = await call(context(fakeEditor().editor, fake.oauth), "/owner/connect", { form: { handle: "h-123", decision: "allow" } });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), "https://claude.ai/cb?code=xyz");
  assert.equal(response.headers.get("set-cookie"), "cleared=1");
  assert.deepEqual(fake.calls, ["approve:h-123", `complete:${await ownerKey("owner@example.test")}:{"label":"Claude"}:{"email":"owner@example.test"}`]);
});

test("Don't allow redirects to the client's error URL with the library's headers", async () => {
  const fake = fakeOAuth();
  const response = await call(context(fakeEditor().editor, fake.oauth), "/owner/connect", { form: { handle: "h-123", decision: "deny" } });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), "https://claude.ai/cb?error=access_denied");
  assert.equal(response.headers.get("set-cookie"), "denied=1");
  assert.deepEqual(fake.calls, ["deny:h-123"]);
});

test("an expired or reused handle is the 400 page, and a cross-origin consent POST is refused before the library", async () => {
  const fake = fakeOAuth();
  const ctx = context(fakeEditor().editor, fake.oauth);
  fake.fail.value = true;
  const expired = await call(ctx, "/owner/connect", { form: { handle: "h-123", decision: "allow" } });
  assert.equal(expired.status, 400);
  assert.match(await expired.text(), /This sign-in link has expired or was already used\. Start again from your AI app\./);
  fake.calls.length = 0;
  const cross = await call(ctx, "/owner/connect", { form: { handle: "h", decision: "allow" }, headers: { origin: "https://evil.test" } });
  assert.equal(cross.status, 403);
  assert.deepEqual(fake.calls, []);
});

const MISSING_ASSETS = { fetch: async () => new Response("missing", { status: 404 }) };

function assetsOf(files: Record<string, { body: string; type?: string }>, seen: string[] = []): NonNullable<OwnerContext["assets"]> {
  return {
    fetch: async (request) => {
      const { pathname } = new URL(request.url);
      seen.push(pathname);
      const file = files[pathname];
      return file ? new Response(file.body, { headers: { "content-type": file.type ?? "application/octet-stream" } }) : new Response("missing", { status: 404 });
    },
  };
}

const NEW_PATHS = ["/owner/guide", "/owner/guide/shot-1.png", "/owner/notes", "/owner/notes/2026-11", "/owner/connections"];

test("the guide, notes and Connections need the signed-in owner, and take only GET and HEAD", async () => {
  const fake = fakeEditor();
  const ctx = context(fake.editor, fakeOAuth().oauth, { assets: assetsOf({}) });
  for (const path of NEW_PATHS) {
    assert.equal((await call(ctx, path, { email: null })).status, 401, `${path} without a token`);
    assert.equal((await call(ctx, path, { email: "stranger@example.test" })).status, 403, `${path} for a stranger`);
    const post = await call(ctx, path, { method: "POST", form: { a: "b" } });
    assert.equal(post.status, 405, `POST ${path}`);
    assert.equal(post.headers.get("allow"), "GET");
    assert.equal((await call(ctx, path, { method: "HEAD" })).status, path.endsWith(".png") ? 404 : 200, `HEAD ${path}`);
  }
});

test("a guide or notes file that is not built yet is a friendly page, not an error", async () => {
  const ctx = context(fakeEditor().editor, fakeOAuth().oauth, { assets: MISSING_ASSETS });
  const guide = await call(ctx, "/owner/guide");
  assert.equal(guide.status, 200);
  assert.match(await guide.text(), /Your guide isn(&#39;|')t ready yet/);
  const notes = await call(ctx, "/owner/notes");
  assert.equal(notes.status, 200);
  assert.match(await notes.text(), /No notes yet/);
  assert.match(await (await call(context(fakeEditor().editor, fakeOAuth().oauth), "/owner/notes/2026-11")).text(), /No notes yet/, "no ASSETS binding");
  assert.equal((await call(ctx, "/owner/guide/shot-1.png")).status, 404, "a missing picture is a plain 404");
});

test("owner files are read through ASSETS and served with their type, no-store and the owner CSP", async () => {
  const seen: string[] = [];
  const assets = assetsOf(
    {
      "/_owner/guide/index.html": { body: "<h1>Guide</h1>" },
      "/_owner/guide/print.js": { body: "window.print" },
      "/_owner/guide/shot-1.png": { body: "PNG" },
      "/_owner/notes/index.html": { body: "<h1>Notes</h1>" },
      "/_owner/notes/2026-11.html": { body: "<h1>November</h1>" },
    },
    seen,
  );
  const ctx = context(fakeEditor().editor, fakeOAuth().oauth, { assets });
  const guide = await call(ctx, "/owner/guide");
  assert.equal(await guide.text(), "<h1>Guide</h1>");
  assert.equal(guide.headers.get("content-type"), "text/html; charset=utf-8");
  assert.equal(guide.headers.get("cache-control"), "no-store");
  assert.match(guide.headers.get("content-security-policy") ?? "", /script-src 'self'/);
  const notes = await call(ctx, "/owner/notes/2026-11");
  assert.equal(await notes.text(), "<h1>November</h1>");
  assert.doesNotMatch(notes.headers.get("content-security-policy") ?? "", /script-src/);
  assert.equal((await call(ctx, "/owner/notes")).status, 200);
  for (const [path, type] of [["/owner/guide/print.js", "text/javascript; charset=utf-8"], ["/owner/guide/shot-1.png", "image/png"]] as const) {
    const file = await call(ctx, path);
    assert.equal(file.status, 200, path);
    assert.equal(file.headers.get("content-type"), type, path);
    assert.equal(file.headers.get("cache-control"), "no-store", path);
    assert.equal(file.headers.get("x-content-type-options"), "nosniff", path);
  }
  assert.ok(seen.includes("/_owner/guide/index.html") && seen.includes("/_owner/notes/2026-11.html"));
});

test("an assets redirect for a file name is followed only inside /_owner/", async () => {
  const hop: NonNullable<OwnerContext["assets"]> = {
    fetch: async (request) => {
      const { pathname } = new URL(request.url);
      if (pathname === "/_owner/guide/index.html") return new Response(null, { status: 307, headers: { location: "/_owner/guide/" } });
      if (pathname === "/_owner/guide/") return new Response("<h1>Guide</h1>");
      if (pathname === "/_owner/notes/index.html") return new Response(null, { status: 307, headers: { location: "https://other.test/x" } });
      return new Response("missing", { status: 404 });
    },
  };
  const ctx = context(fakeEditor().editor, fakeOAuth().oauth, { assets: hop });
  assert.equal(await (await call(ctx, "/owner/guide")).text(), "<h1>Guide</h1>");
  assert.match(await (await call(ctx, "/owner/notes")).text(), /No notes yet/);
});

test("names outside the fixed shapes never reach ASSETS", async () => {
  const seen: string[] = [];
  const ctx = context(fakeEditor().editor, fakeOAuth().oauth, { assets: assetsOf({}, seen) });
  for (const path of ["/owner/guide/../x", "/owner/guide/a.b.png", "/owner/guide/Shot.png", "/owner/guide/shot.svg", "/owner/guide/guide.css", "/owner/guide/shot.html", "/owner/guide/a/b.png", "/owner/guide/%2e%2e%2fsecret.png", "/owner/notes/2026-13", "/owner/notes/2026-00", "/owner/notes/26-11", "/owner/notes/2026-11.html", "/owner/notes/index", "/owner/connections/x"]) {
    assert.equal((await call(ctx, path)).status, 404, path);
  }
  assert.deepEqual(seen, []);
});

test("Connections shows tags from settings and secret names, with no value anywhere", async () => {
  const connections = { destination: "pipeline" as const, sheetWriter: "apps-script" as const, payments: null, booking: null, editor: { ask: { enabled: true } } };
  const secrets = new Set(["RESEND_API_KEY", "TURNSTILE_SECRET_KEY", "INTAKE_SECRET"]);
  const page = await (await call(context(fakeEditor().editor, fakeOAuth().oauth, { connections, secrets }), "/owner/connections")).text();
  assert.match(page, /<h2>Form messages<\/h2><p><span class="tag">Connected<\/span>/);
  assert.match(page, /<h2>Ask box<\/h2><p><span class="tag">Not connected<\/span>/);
  assert.match(page, /<h2>Google Analytics<\/h2><p><span class="tag">Not connected<\/span><\/p><p>Gives the monthly note your visits and where they came from\. Huston Logic can connect it for you\./);
});
