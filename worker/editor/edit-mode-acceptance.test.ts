import assert from "node:assert/strict";
import { SHARED_SCRIPT } from "./edit-mode/shared.generated.ts";
import { beforeEach, test } from "node:test";
import { DEFAULT_UPLOADS } from "../config.ts";
import { resetAccessKeyCache } from "./access.ts";
import { handleOwner, type OAuthHelpersLike, type OwnerContext } from "./owner-routes.ts";
import type { ThemeColors } from "./owner-page.ts";
import { seedSite } from "./test-support.ts";
import { JPEG, makeUploadsEditor, type UploadsEditor } from "./uploads-test-support.ts";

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

const page = (value: object) => JSON.stringify(value, null, 2) + "\n";
const about = page({
  path: "/about",
  title: "About",
  description: "About the shop.",
  status: "live",
  menu: { label: "About", order: 5, places: ["header"] },
  blocks: [
    { type: "hero", content: { title: "About us" } },
    { type: "photo-text", content: { image: { src: "/images/team.png", alt: "The whole team outside the shop" }, heading: "Who we are", paragraphs: [{ text: "We have been here a while." }] } },
  ],
});

beforeEach(() => resetAccessKeyCache());

interface Rig {
  t: UploadsEditor;
  ctx: OwnerContext;
  get(path: string): Promise<Response>;
  json(path: string, body: unknown, headers?: Record<string, string>): Promise<{ status: number; body: Record<string, unknown> }>;
}

function rig(options: { editMode?: boolean; fixedBrand?: boolean } = {}): Rig {
  const t = makeUploadsEditor({
    github: seedSite({ "src/content/pages/about.json": about }),
    config: { access: { teamDomain: TEAM, aud: AUD }, uploads: { ...DEFAULT_UPLOADS, enabled: true }, editMode: options.editMode ?? true, fixedBrand: options.fixedBrand ?? false },
  });
  const ctx: OwnerContext = { editor: t.editor, config: t.config, oauth: {} as OAuthHelpersLike, theme: THEME, fetch: accessFetch };
  const headers = async (extra: Record<string, string> = {}): Promise<Record<string, string>> => ({ "Cf-Access-Jwt-Assertion": await token("owner@example.test"), ...extra });
  return {
    t,
    ctx,
    get: async (path) => handleOwner(new Request(`${SITE}${path}`, { headers: await headers() }), ctx),
    json: async (path, body, extra = {}) => {
      const response = await handleOwner(
        new Request(`${SITE}${path}`, { method: "POST", headers: await headers({ origin: SITE, "content-type": "application/json", ...extra }), body: typeof body === "string" ? body : JSON.stringify(body) }),
        ctx,
      );
      return { status: response.status, body: (await response.json()) as Record<string, unknown> };
    },
  };
}

interface StateJson {
  ok: boolean;
  page: { path: string; blocks: { index: number; type: string; fields: { pointer: string; value: unknown }[] }[] };
  draft: { count: number; edits: { pointer: string }[]; published: { change: number; edits: unknown[] } | null };
  publishedDone: { change: number; state: string } | null;
  change: { change: number; state: string } | null;
  undoable: boolean;
  uploadsOn: boolean;
}
const stateOf = async (r: Rig, path: string): Promise<StateJson> => (await (await r.get(`/owner/edit/state?path=${encodeURIComponent(path)}`)).json()) as StateJson;

test("GET /owner/edit sets the flag and goes to the site, or to a same-site path", async () => {
  const r = rig();
  const response = await r.get("/owner/edit");
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "/");
  assert.equal(response.headers.get("set-cookie"), "hl_edit=1; Path=/; Secure; SameSite=Lax; Max-Age=28800");
  assert.equal((await r.get("/owner/edit?to=%2Fabout")).headers.get("location"), "/about");
  for (const bad of ["https%3A%2F%2Fevil.test%2F", "%2F%2Fevil.test", "%2Fa%5Cb", "about"]) {
    assert.equal((await r.get(`/owner/edit?to=${bad}`)).headers.get("location"), "/", bad);
  }
});

test("the script is served with its boot line and never assigns HTML", async () => {
  const r = rig();
  const response = await r.get("/owner/edit/editor.js");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/javascript; charset=utf-8");
  assert.equal(response.headers.get("cache-control"), "no-store");
  const text = await response.text();
  const [first] = text.split("\n");
  assert.match(first, /^var HL_EDIT_BOOT = \{.*\};$/);
  const boot = JSON.parse(first.slice("var HL_EDIT_BOOT = ".length, -1));
  assert.equal(boot.uploadsOn, true);
  assert.equal(boot.colors.green, "#1e4fa3");
  assert.equal(typeof boot.photoBytes, "number");
  assert.doesNotMatch(text, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\son[a-z]+=/);
  // The hand-written script lives in a raw template string, so it has neither; the generated rules (shared.generated.ts) are a JSON string and may.
  assert.ok(text.includes(SHARED_SCRIPT));
  assert.doesNotMatch(text.replace(SHARED_SCRIPT, ""), /[`]|\$\{/);
});

test("a headline and a photo: save, reload the draft, review, publish, go live, undo", async () => {
  const r = rig();
  const start = await stateOf(r, "/");
  assert.equal(start.ok, true);
  assert.equal(start.page.blocks[0].type, "hero");
  assert.ok(start.page.blocks[0].fields.some((f) => f.pointer === "/title"));

  const headline = await r.json("/owner/edit/draft", { page: "/", pointer: "/blocks/0/content/title", value: "A headline I typed" });
  assert.deepEqual({ ...headline.body, history: words(headline.body.history) }, { ok: true, count: 1, history: { undo: "headline on Home", redo: null } });

  const form = new FormData();
  form.append("file", new File([JPEG], "team.jpg", { type: "image/jpeg" }));
  const uploaded = await handleOwner(
    new Request(`${SITE}/owner/uploads`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await token("owner@example.test"), origin: SITE, accept: "application/json" }, body: form }),
    r.ctx,
  );
  const upload = ((await uploaded.json()) as { ok: boolean; upload: { id: string } }).upload;
  assert.match(upload.id, /^[a-z0-9]{8}$/);
  assert.equal((await r.get(`/owner/uploads/${upload.id}/preview`)).status, 200);

  const photo = await r.json("/owner/edit/draft", { page: "/about", pointer: "/blocks/1/content/image", value: { src: `upload:${upload.id}`, alt: "The team on the steps", focus: "top" } });
  assert.equal((photo.body as { count: number }).count, 2);

  const again = await stateOf(r, "/about");
  assert.equal(again.draft.count, 2, "the draft survives a new request");
  assert.deepEqual(again.draft.edits.map((e) => e.pointer), ["/blocks/0/content/title", "/blocks/1/content/image"]);
  assert.equal(again.uploadsOn, true);

  const review = await r.json("/owner/edit/review", {});
  assert.equal(review.body.ok, true);
  assert.match(String(review.body.changeList), /A headline I typed/);
  assert.match(String(review.body.changeList), /The team on the steps/);
  assert.equal(review.body.summary, "Edit mode: 2 changes on 2 pages");

  const published = await r.json("/owner/edit/publish", { proposal: review.body.proposal });
  assert.equal(published.status, 200);
  assert.equal(published.body.change, 1);
  assert.equal(r.t.github.pulls.length, 1);
  assert.match(r.t.github.pulls[0].body, /Published from Edit mode by the signed-in owner\./);

  let s = await stateOf(r, "/about");
  assert.equal(s.draft.count, 0);
  assert.equal(s.draft.published?.change, 1);
  assert.equal(s.draft.published?.edits.length, 2);
  assert.equal(s.change?.state, "checking");
  assert.equal(s.undoable, true);

  r.t.github.merge(1);
  s = await stateOf(r, "/about");
  assert.equal(s.change?.state, "going live");
  assert.equal(s.draft.published?.change, 1, "still shown as publishing");
  r.t.assets.commit = r.t.github.pulls[0].mergeCommitSha;
  s = await stateOf(r, "/about");
  assert.equal(s.change?.state, "live");
  assert.deepEqual(s.publishedDone, { change: 1, state: "live" });
  assert.equal(s.draft.published, null);
  assert.equal(s.page.blocks[0].fields.find((f) => f.pointer === "/title")?.value, "About us");
  assert.equal((await stateOf(r, "/about")).publishedDone, null, "reported once");
  assert.match(r.t.github.filesOn("main")["src/content/pages/home.json"], /A headline I typed/);
  assert.match(r.t.github.filesOn("main")["src/content/pages/about.json"], /upload|images\/uploads/);

  const undo = await r.json("/owner/edit/undo", {});
  assert.equal(undo.body.ok, true, JSON.stringify(undo.body));
  assert.match(String(undo.body.changeList), /Things done well/);
  const second = await r.json("/owner/edit/publish", { proposal: undo.body.proposal });
  assert.equal(second.body.change, 2);

  await r.json("/owner/edit/draft", { page: "/", pointer: "/blocks/0/content/intro", value: "More words" });
  const review2 = await r.json("/owner/edit/review", {});
  const blocked = await r.json("/owner/edit/publish", { proposal: review2.body.proposal });
  assert.equal(blocked.status, 400);
  assert.equal(blocked.body.ok, false);
  assert.match(String(blocked.body.message), /Change 2 is still going live/);
});

test("a withdrawal while the change is still checking", async () => {
  const r = rig();
  await r.json("/owner/edit/draft", { page: "/", pointer: "/blocks/0/content/title", value: "Checking now" });
  const review = await r.json("/owner/edit/review", {});
  await r.json("/owner/edit/publish", { proposal: review.body.proposal });
  const undo = await r.json("/owner/edit/undo", {});
  assert.equal(undo.body.ok, true);
  assert.match(String(undo.body.changeList), /Withdraws change 1/);
});

test("a POST from another origin, a non-JSON POST, a big or broken body are refused", async () => {
  const r = rig();
  const body = { page: "/", pointer: "/blocks/0/content/title", value: "x" };
  assert.equal((await r.json("/owner/edit/draft", body, { origin: "https://evil.test" })).status, 403);
  assert.equal((await r.json("/owner/edit/draft", body, { "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await r.json("/owner/edit/draft", body, { "content-type": "text/plain" })).status, 415);
  assert.equal((await r.json("/owner/edit/draft", "not json")).status, 400);
  assert.equal((await r.json("/owner/edit/draft", "[1,2]")).status, 400);
  assert.equal((await r.json("/owner/edit/draft", { ...body, value: "x".repeat(20_000) })).status, 413);
  assert.equal((await stateOf(r, "/")).draft.count, 0);
  const get = await r.get("/owner/edit/draft");
  assert.equal(get.status, 405);
});

test("discard deletes the draft; a refused save says why in the editor's words", async () => {
  const r = rig();
  await r.json("/owner/edit/draft", { page: "/", pointer: "/blocks/0/content/title", value: "Gone soon" });
  const bad = await r.json("/owner/edit/draft", { page: "/", pointer: "/blocks/0/content/title", value: "<b>no</b>" });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.ok, false);
  assert.ok(Array.isArray(bad.body.problems));
  assert.equal((await r.json("/owner/edit/discard", {})).body.ok, true);
  assert.equal((await stateOf(r, "/")).draft.count, 0);
});

test("a fixed-brand site still saves text edits", async () => {
  const r = rig({ fixedBrand: true });
  assert.equal((await r.json("/owner/edit/draft", { page: "/", pointer: "/blocks/0/content/title", value: "Fixed" })).body.ok, true);
  assert.equal((await r.json("/owner/edit/review", {})).body.ok, true);
});

test("every Edit mode route is a 404 while Edit mode is off, and the owner page has no link", async () => {
  const r = rig({ editMode: false });
  assert.equal((await r.get("/owner/edit")).status, 404);
  assert.equal((await r.get("/owner/edit/editor.js")).status, 404);
  assert.equal((await r.get("/owner/edit/state?path=%2F")).status, 404);
  for (const name of ["draft", "revert", "discard", "review", "publish", "undo"]) {
    assert.equal((await r.json(`/owner/edit/${name}`, {})).status, 404, name);
  }
  const off = await (await r.get("/owner")).text();
  assert.doesNotMatch(off, /href="\/owner\/edit"/);
  assert.match(off, /Edit mode isn(&#39;|')t on for this site yet\./);
});

test("with Edit mode on the owner page offers Edit this site; the routes still need the signed-in owner", async () => {
  const r = rig();
  const home = await (await r.get("/owner")).text();
  assert.match(home, /<a href="\/owner\/edit">Edit this site<\/a>/);
  assert.match(home, /Change words and photos right on your pages, then publish with one button\./);
  for (const path of ["/owner/edit", "/owner/edit/editor.js", "/owner/edit/state"]) {
    assert.equal((await handleOwner(new Request(`${SITE}${path}`), r.ctx)).status, 401, path);
  }
});

test("a cross-site GET of /owner/edit sets no cookie and offers a link; a non-ASCII ?to= goes home", async () => {
  const r = rig();
  const cross = await handleOwner(
    new Request(`${SITE}/owner/edit`, { headers: { "Cf-Access-Jwt-Assertion": await token("owner@example.test"), "sec-fetch-site": "cross-site" } }),
    r.ctx,
  );
  assert.equal(cross.status, 403);
  assert.equal(cross.headers.get("set-cookie"), null);
  const page = await cross.text();
  assert.match(page, /Open Edit mode from your owner page\./);
  assert.match(page, /href="\/owner\/edit"/);
  const back = await handleOwner(
    new Request(`${SITE}/owner/edit?to=%2Fabout%3Fa%3D1`, { headers: { "Cf-Access-Jwt-Assertion": await token("owner@example.test"), "sec-fetch-site": "cross-site" } }),
    r.ctx,
  );
  assert.equal(back.status, 403);
  assert.match(await back.text(), /href="\/owner\/edit\?to=%2Fabout%3Fa%3D1"/);
  const evil = await handleOwner(
    new Request(`${SITE}/owner/edit?to=%2F%2Fevil.test`, { headers: { "Cf-Access-Jwt-Assertion": await token("owner@example.test"), "sec-fetch-site": "cross-site" } }),
    r.ctx,
  );
  assert.match(await evil.text(), /href="\/owner\/edit"/);
  const same = await handleOwner(
    new Request(`${SITE}/owner/edit?to=%2Fabout`, { headers: { "Cf-Access-Jwt-Assertion": await token("owner@example.test"), "sec-fetch-site": "same-origin" } }),
    r.ctx,
  );
  assert.equal(same.status, 303);
  assert.ok(same.headers.get("set-cookie"));
  for (const bad of ["%2Fcaf%C3%A9", "%2Fa%20b", "%2Fa%09b"]) assert.equal((await r.get(`/owner/edit?to=${bad}`)).headers.get("location"), "/", bad);
});

test("an edit made while a change is publishing starts from that change's text and survives the stale check", async () => {
  const r = rig();
  await r.json("/owner/edit/draft", { page: "/", pointer: "/blocks/0/content/title", value: "Published text" });
  const review = await r.json("/owner/edit/review", {});
  await r.json("/owner/edit/publish", { proposal: review.body.proposal });
  const second = await r.json("/owner/edit/draft", { page: "/", pointer: "/blocks/0/content/title", value: "Text typed while publishing" });
  assert.equal(second.body.ok, true, JSON.stringify(second.body));
  const s = await stateOf(r, "/");
  assert.equal((s.draft.edits[0] as unknown as { before: string }).before, "Published text");
  assert.equal((await r.json("/owner/edit/draft", { page: "/", pointer: "/blocks/0/content/intro", value: "More words" })).body.ok, true);
});

const words = (h: unknown): { undo: unknown; redo: unknown } => ({ undo: (h as { undo: unknown }).undo, redo: (h as { redo: unknown }).redo });
