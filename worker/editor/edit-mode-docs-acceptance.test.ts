// Edit mode's documents through the real routes (design E15): a post's title and the business phone, saved, reviewed and published.
import assert from "node:assert/strict";
import { test } from "node:test";
import { accessToken, makeOwnerRig, RIG_SITE, type OwnerRig } from "./edit-mode-rig.ts";
import { blogFiles, seedFiles } from "./test-support.ts";

const BUSINESS = JSON.stringify({ name: "Acme Pottery", phone: "555 0142", email: "hello@example.com", address: ["1 Main Street"], hours: null, hoursNote: "Closed on holidays.", social: [], listings: [], staffedLocation: false }, null, 2) + "\n";

async function rig(): Promise<OwnerRig> {
  const pages = Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => path.startsWith("src/content/pages/")));
  return makeOwnerRig({ ...pages, ...blogFiles(), "src/content/business.json": BUSINESS });
}
interface Body {
  ok: boolean;
  page: unknown;
  docs: { key: string; fields: { pointer: string; value: unknown; max: number; required: boolean }[] }[];
  draft: { count: number; edits: { page: string; pointer: string }[]; published: { edits: unknown[] } | null };
  publishedDone: unknown;
  proposal: string;
  changeList: string;
  summary: string;
}
const headers = async (extra: Record<string, string> = {}) => ({ "Cf-Access-Jwt-Assertion": await accessToken(), ...extra });
const get = async (r: OwnerRig, path: string): Promise<Body> => (await r.handle(new Request(`${RIG_SITE}${path}`, { headers: await headers() }))).json() as Promise<Body>;
async function post(r: OwnerRig, path: string, body: unknown): Promise<{ status: number; body: Body }> {
  const response = await r.handle(new Request(`${RIG_SITE}${path}`, { method: "POST", headers: await headers({ origin: RIG_SITE, "content-type": "application/json" }), body: JSON.stringify(body) }));
  return { status: response.status, body: (await response.json()) as Body };
}

test("a post title and the business phone: state with docs, save, review lists both, publish, go live", async () => {
  const r = await rig();
  const docs = encodeURIComponent("item:posts/example,settings:business,item:posts/missing");
  const start = await get(r, `/owner/edit/state?path=${encodeURIComponent("/blog/example")}&docs=${docs}`);
  assert.equal(start.ok, true);
  assert.equal(start.page, null);
  assert.deepEqual(start.docs.map((d) => d.key), ["item:posts/example", "settings:business", "settings:notice"]);
  const phone = start.docs[1].fields.find((f) => f.pointer === "/phone");
  assert.equal(phone?.value, "555 0142");
  assert.equal(phone?.max, 20);
  assert.equal(phone?.required, true);
  assert.equal(start.docs[1].fields.find((f) => f.pointer === "/hoursNote")?.required, false);

  assert.deepEqual(withWords((await post(r, "/owner/edit/draft", { page: "item:posts/example", pointer: "/title", value: "A title I typed" })).body), { ok: true, count: 1, history: { undo: "title of your post “[[Post title]]”", redo: null } });
  assert.deepEqual(withWords((await post(r, "/owner/edit/draft", { page: "settings:business", pointer: "/phone", value: "555 0199" })).body), { ok: true, count: 2, history: { undo: "your business details", redo: null } });

  const again = await get(r, `/owner/edit/state?path=${encodeURIComponent("/")}&docs=${encodeURIComponent("settings:business")}`);
  assert.equal(again.draft.count, 2, "the draft is the same on another page");
  assert.deepEqual(again.draft.edits.map((e) => `${e.page} ${e.pointer}`), ["item:posts/example /title", "settings:business /phone"]);
  assert.equal("docs" in (await get(r, "/owner/edit/status")), false, "the status answer is unchanged");

  const review = await post(r, "/owner/edit/review", {});
  assert.equal(review.body.ok, true, JSON.stringify(review.body));
  assert.match(String(review.body.changeList), /A title I typed/);
  assert.match(String(review.body.changeList), /555 0199/);
  assert.equal(review.body.summary, "Edit mode: 2 changes on 2 other details");

  const published = await post(r, "/owner/edit/publish", { proposal: review.body.proposal });
  assert.equal(published.status, 200, JSON.stringify(published.body));
  let s = await get(r, `/owner/edit/state?path=${encodeURIComponent("/")}&docs=${encodeURIComponent("settings:business")}`);
  assert.equal(s.draft.published?.edits.length, 2);
  r.t.github.merge(1);
  r.t.assets.commit = r.t.github.pulls[0].mergeCommitSha;
  s = await get(r, `/owner/edit/state?path=${encodeURIComponent("/")}&docs=${encodeURIComponent("settings:business")}`);
  assert.deepEqual(s.publishedDone, { change: 1, state: "live" });
  assert.equal(s.docs[0]?.fields.find((f) => f.pointer === "/phone")?.value, "555 0199");
  const main = r.t.github.filesOn("main");
  assert.match(main["src/content/business.json"], /555 0199/);
  assert.match(main["src/content/collections/posts/example.json"], /A title I typed/);
});

test("a refused document save answers in plain words, and the docs list is capped", async () => {
  const r = await rig();
  const bad = await post(r, "/owner/edit/draft", { page: "settings:business", pointer: "/phone", value: "not a phone" });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.ok, false);
  const empty = await post(r, "/owner/edit/draft", { page: "settings:business", pointer: "/email", value: "" });
  assert.equal(empty.status, 400);
  const none = await post(r, "/owner/edit/draft", { page: "settings:brand", pointer: "/logo", value: "x" });
  assert.equal(none.status, 400);
  const many = Array.from({ length: 40 }, (_, i) => `item:posts/p${i}`).concat("settings:business").join(",");
  const capped = await get(r, `/owner/edit/state?path=%2F&docs=${encodeURIComponent(many)}`);
  assert.equal(capped.ok, true);
  assert.deepEqual(capped.docs.map((d) => d.key), ["settings:notice"], "keys past the 20th are not read, and unknown keys are left out");
});

const withWords = (body: object): object => ({ ...body, history: { undo: (body as { history: { undo: unknown } }).history.undo, redo: (body as { history: { redo: unknown } }).history.redo } });
