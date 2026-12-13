import assert from "node:assert/strict";
import { test } from "node:test";
import { readdirSync, readFileSync } from "node:fs";
import { GitHubError } from "./github.ts";
import { accessToken, makeOwnerRig, RIG_SITE, type OwnerRig } from "./edit-mode-rig.ts";

const SITE = RIG_SITE;
const send = async (rig: OwnerRig, body: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: Record<string, unknown> }> => {
  const response = await rig.handle(
    new Request(`${SITE}/owner/edit/request`, {
      method: "POST",
      headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: SITE, "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
};
const good = { words: "Add a booking page, ask @someone", page: "/about", what: "Headline" };
const rig = (): Promise<OwnerRig> => makeOwnerRig({});

test("a request records one labelled issue with the page and the tap, mentions defused", async () => {
  const r = await rig();
  const done = await send(r, good);
  assert.equal(done.status, 200);
  assert.equal(done.body.ok, true);
  assert.match(String(done.body.message), /Recorded for Huston Logic as request 1/);
  assert.equal(done.body.left, 4);
  assert.equal(r.t.github.issues.length, 1);
  const [issue] = r.t.github.issues;
  assert.deepEqual(issue.labels, ["owner-request"]);
  assert.match(issue.body, /> Add a booking page, ask @​someone/);
  assert.match(issue.body, /> Page: \/about/);
  assert.match(issue.body, /> Tapped: Headline/);
  assert.match(issue.body, /Sent from Edit mode's sheet\./);
  assert.equal(issue.body.includes("owner@example.test"), false);
});

test("an empty `what` is written as nothing named", async () => {
  const r = await rig();
  assert.equal((await send(r, { words: "Help", page: "/" })).status, 200);
  assert.match(r.t.github.issues[0].body, /> Tapped: \(nothing named\)/);
});

test("the sixth send in a day is a 429 and opens no issue", async () => {
  const r = await rig();
  for (let i = 1; i <= 5; i += 1) assert.equal((await send(r, good)).body.left, 5 - i);
  const sixth = await send(r, good);
  assert.equal(sixth.status, 429);
  assert.deepEqual(sixth.body, { ok: false, message: "You've sent 5 requests to Huston Logic today. Send more tomorrow.", left: 0 });
  assert.equal(r.t.github.issues.length, 5);
  const keys = [...r.t.kv.store.keys()].filter((key) => key.startsWith("editrequest:"));
  assert.equal(keys.length, 1);
  assert.match(keys[0], /^editrequest:[^:]+:\d{4}-\d{2}-\d{2}$/);
  assert.equal(r.t.kv.ttlOf(keys[0]), 172_800);
});

test("when GitHub cannot be reached the count is given back and the owner is told", async () => {
  const r = await rig();
  r.t.github.openIssue = async () => {
    throw new GitHubError(503, "open issue");
  };
  const failed = await send(r, good);
  assert.equal(failed.status, 502);
  assert.equal(failed.body.ok, false);
  assert.match(String(failed.body.message), /GitHub could not be reached/);
  const keys = [...r.t.kv.store.keys()].filter((key) => key.startsWith("editrequest:"));
  assert.equal(Number(r.t.kv.store.get(keys[0])?.value), 0);
  for (let i = 0; i < 3; i += 1) await send(r, good);
  assert.equal(Number(r.t.kv.store.get(keys[0])?.value), 0, "a failed send never counts");
});

test("bad input is a 400 and costs nothing", async () => {
  const r = await rig();
  for (const body of [
    { words: "", page: "/" },
    { words: "   ", page: "/" },
    { words: "x".repeat(1001), page: "/" },
    { words: 5, page: "/" },
    { words: "Hi", page: "https://evil.test/" },
    { words: "Hi", page: "//evil.test" },
    { words: "Hi" },
    { words: "Hi", page: "/", what: "x".repeat(121) },
    { words: "Hi", page: "/", what: 4 },
  ]) {
    const done = await send(r, body);
    assert.equal(done.status, 400, JSON.stringify(body).slice(0, 80));
    assert.equal(done.body.ok, false);
  }
  assert.equal(r.t.github.issues.length, 0);
  assert.equal([...r.t.kv.store.keys()].filter((key) => key.startsWith("editrequest:")).length, 0);
  assert.equal((await send(r, { words: "x".repeat(1000), page: "/", what: "y".repeat(120) })).status, 200);
});

test("a request from another site, or sent the wrong way, is refused", async () => {
  const r = await rig();
  assert.equal((await send(r, good, { origin: "https://evil.test" })).status, 403);
  assert.equal((await send(r, good, { "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await send(r, good, { "content-type": "text/plain" })).status, 415);
  assert.equal(r.t.github.issues.length, 0);
});

test("a GET is a 405 and the route is a 404 while Edit mode is off", async () => {
  const r = await rig();
  const get = await r.handle(new Request(`${SITE}/owner/edit/request`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }));
  assert.equal(get.status, 405);
  const off = await makeOwnerRig({});
  (off.ctx.config as { editMode: boolean }).editMode = false;
  assert.equal((await send(off, good)).status, 404);
  assert.equal(off.t.github.issues.length, 0);
});

const sitePages = (): Record<string, string> =>
  Object.fromEntries(readdirSync("src/content/pages").filter((name) => name.endsWith(".json") && name !== "blog.json").map((name) => [`src/content/pages/${name}`, readFileSync(`src/content/pages/${name}`, "utf8")]));

const post = async (rig: OwnerRig, path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> => {
  const response = await rig.handle(
    new Request(`${SITE}/owner/edit/${path}`, {
      method: "POST",
      headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: SITE, "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
};

test("a brand change's review makes its preview, so Publish then passes the editor's preview rule", async () => {
  const r = await makeOwnerRig(sitePages());
  const color = await post(r, "draft", { page: "settings:brand", pointer: "/colors/brand", value: "#1f6b3a" });
  assert.equal(color.status, 200, String(color.body.message));
  const reviewed = await post(r, "review", {});
  assert.equal(reviewed.status, 200);
  assert.equal(reviewed.body.brand, true);
  const preview = reviewed.body.preview as { link: string | null; text: string };
  assert.match(String(preview.link), /^https:\/\/change-owner-.+\.rig-account\.workers\.dev$/);
  const published = await post(r, "publish", { proposal: reviewed.body.proposal });
  assert.equal(published.status, 200, String(published.body.message));
});

test("a review with no brand change makes no preview", async () => {
  const r = await makeOwnerRig(sitePages());
  const saved = await post(r, "draft", { page: "/", pointer: "/blocks/0/content/title", value: "Hello there, a new headline" });
  assert.equal(saved.status, 200, String(saved.body.message));
  const reviewed = await post(r, "review", {});
  assert.equal(reviewed.status, 200, String(reviewed.body.message));
  assert.equal(reviewed.body.brand, false);
  assert.equal(reviewed.body.preview, undefined);
});
