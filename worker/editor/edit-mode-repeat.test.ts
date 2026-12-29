// A save that is stopped half way (Cloudflare's time limit, a connection that drops) and sent again with the same request id: one
// change, one step of Undo and one answer, wherever it was stopped (docs/EDITING.md, "A save that was stopped").
import assert from "node:assert/strict";
import { test } from "node:test";
import { accessToken, makeOwnerRig, RIG_SITE, type OwnerRig } from "./edit-mode-rig.ts";
import { REQUEST_ID_HEADER } from "./edit-mode/again.ts";
import { ownerKey } from "./owner-id.ts";
import { seedFiles } from "./test-support.ts";
import { JPEG, OWNER } from "./uploads-test-support.ts";

type Json = Record<string, unknown>;
const page = (value: object): string => JSON.stringify(value, null, 2) + "\n";
const PAGES = {
  ...Object.fromEntries(Object.entries(seedFiles()).filter(([path]) => path.startsWith("src/content/pages/"))),
  "src/content/pages/shop.json": page({
    path: "/shop",
    title: "The shop",
    description: "A small shop that bakes bread and cakes, with the days, the hours and how to get in touch with us.",
    status: "live",
    blocks: [
      { type: "hero", content: { title: "Fresh bread every day", eyebrow: "The shop" } },
      { type: "faq", content: { heading: "Questions", items: [1, 2, 3].map((n) => ({ question: `Question ${n}?`, answer: `Answer ${n}.` })) } },
      { type: "steps", content: { heading: "How it works", steps: [1, 2, 3].map((n) => ({ lead: `Step ${n}.`, body: `Do the ${n} thing.` })) } },
    ],
  }),
};
const TITLE = "/blocks/0/content/title";
const rigOf = (options: Parameters<typeof makeOwnerRig>[1] = {}): Promise<OwnerRig> => makeOwnerRig(PAGES, { strictKv: true, site: { catalog: true }, ...options });

async function send(rig: OwnerRig, route: string, body: Json, id?: string): Promise<{ status: number; body: Json }> {
  const response = await rig.handle(
    new Request(`${RIG_SITE}/owner/edit/${route}`, {
      method: "POST",
      headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json", ...(id === undefined ? {} : { [REQUEST_ID_HEADER]: id }) },
      body: JSON.stringify(body),
    }),
  );
  return { status: response.status, body: (await response.json()) as Json };
}
async function get(rig: OwnerRig, path: string): Promise<Json> {
  const response = await rig.handle(new Request(`${RIG_SITE}${path}`, { headers: { "Cf-Access-Jwt-Assertion": await accessToken() } }));
  return (await response.json()) as Json;
}

/** Stops the request where it writes (or removes) a key that starts so: before it lands, or once it has and before anything after it. */
function stopAt(rig: OwnerRig, prefix: string, when: "before" | "after"): () => boolean {
  const kv = rig.t.kv;
  const { put, delete: remove } = kv;
  let stopped = false;
  const around = async (key: string, write: () => Promise<void>): Promise<void> => {
    if (stopped || !key.startsWith(prefix)) return write();
    stopped = true;
    if (when === "after") await write();
    throw new Error("Error 1102: the Worker was stopped");
  };
  kv.put = (key, value, options) => around(key, () => put.call(kv, key, value, options));
  kv.delete = (key) => around(key, () => remove.call(kv, key));
  return () => {
    kv.put = put;
    kv.delete = remove;
    return stopped;
  };
}

const stored = async (rig: OwnerRig, key: "editdraft" | "edithist"): Promise<Json> => JSON.parse(rig.t.kv.store.get(`${key}:${await ownerKey(OWNER)}`)?.value ?? "{}") as Json;
/** The steps Undo would take, oldest first: one kept after the draft's own newest belongs to a change that was never saved. */
async function steps(rig: OwnerRig): Promise<unknown[]> {
  const undo = ((await stored(rig, "edithist")).undo ?? []) as Json[];
  const newest = (((await stored(rig, "editdraft")).top as Json | undefined)?.undo as Json | undefined)?.at;
  return undo.slice(0, undo.findLastIndex((step) => step.at === newest) + 1).map((step) => step.label);
}
/** What Undo and the change list go by, without times and with the ids that are made anew each run left out. */
const plain = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value ?? null, (key, inner: unknown) => (key === "stamps" || key === "at" || key === "undoAt" || key === "redoAt" || key === "sent" || key === "repeat" ? undefined : inner)).replace(/"(@?)[a-z0-9]{6}"/g, '"$1ID"').replace(/@[a-z0-9]{6}\b/g, "@ID"));

interface Case {
  name: string;
  route: string;
  body: Json;
  /** What is saved first, so there is something to take back, undo or change. */
  first?: { route: string; body: Json }[];
}
const headline = { route: "draft", body: { page: "/shop", pointer: TITLE, value: "Bread, still warm" } };
const CASES: Case[] = [
  { name: "words", ...headline },
  { name: "words that are tidied as they are kept", route: "draft", body: { page: "/shop", pointer: TITLE, value: "  Bread ,  still warm " } },
  { name: "taking words back", route: "revert", body: { page: "/shop", pointer: TITLE }, first: [headline] },
  { name: "a new section", route: "layout", body: { page: "/shop", action: "add", after: "1", type: "prose" } },
  { name: "moving a section", route: "layout", body: { page: "/shop", action: "move", block: "2", direction: "up" } },
  { name: "taking a section out", route: "layout", body: { page: "/shop", action: "remove", block: "1" } },
  { name: "a new item", route: "layout", body: { page: "/shop", action: "add-item", block: 1, list: "/items" } },
  { name: "several new items", route: "layout", body: { page: "/shop", action: "add-item", block: 1, list: "/items", items: [{ question: "One?", answer: "Yes." }, { question: "Two?", answer: "No." }] } },
  { name: "taking an item out", route: "layout", body: { page: "/shop", action: "remove-item", block: 1, list: "/items", index: 0 } },
  { name: "a new event", route: "layout", body: { action: "add-doc", kind: "events", values: { name: "Open evening", start: "2099-03-27T18:30" } } },
  { name: "a new page", route: "page", body: { name: "Prices", title: "Prices", description: "What the bread and the cakes cost, and what you can order ahead for a party or a wedding day.", menu: true } },
  { name: "dropping a new page", route: "page/drop", body: { path: "/prices" }, first: [{ route: "page", body: { name: "Prices", title: "Prices", description: "What the bread and the cakes cost, and what you can order ahead for a party or a wedding day.", menu: true } }] },
  { name: "a day off", route: "closure", body: { entry: { from: "2026-12-25", to: "2026-12-25", label: "Christmas Day", closed: true }, announce: true } },
  { name: "undo", route: "history", body: { action: "undo" }, first: [headline, { route: "layout", body: { page: "/shop", action: "remove", block: "1" } }] },
  { name: "discard", route: "discard", body: {}, first: [headline] },
];

for (const { name, route, body, first = [] } of CASES) {
  test(`${name}: stopped anywhere and sent again, it is made once and answered the same`, async () => {
    const straight = await rigOf();
    for (const step of first) assert.equal((await send(straight, step.route, step.body)).status, 200);
    const wanted = await send(straight, route, body, "req-straight-0001");
    assert.equal(wanted.status, 200, JSON.stringify(wanted.body));

    for (const [key, when] of [["edithist:", "before"], ["edithist:", "after"], ["editdraft:", "before"], ["editdraft:", "after"], ["", "answer lost"]] as const) {
      const at = `stopped ${when} ${key}`;
      const rig = await rigOf();
      for (const step of first) assert.equal((await send(rig, step.route, step.body)).status, 200);
      if (when === "answer lost") assert.equal((await send(rig, route, body, "req-stopped-0001")).status, 200);
      else {
        const settled = stopAt(rig, key, when);
        await assert.rejects(send(rig, route, body, "req-stopped-0001"), /1102/, at);
        assert.equal(settled(), true, at);
      }
      const again = await send(rig, route, body, "req-stopped-0001");
      assert.equal(again.status, 200, `${at}: ${JSON.stringify(again.body)}`);
      assert.deepEqual(plain(again.body), plain(wanted.body), at);
      assert.deepEqual(plain(await stored(rig, "editdraft")), plain(await stored(straight, "editdraft")), at);
      assert.deepEqual(await steps(rig), await steps(straight), at);
    }
  });
}

test("the draft remembers the last eight requests and no answer in full, through a discard", async () => {
  const rig = await rigOf();
  for (let i = 1; i <= 9; i += 1) assert.equal((await send(rig, "draft", { page: "/shop", pointer: TITLE, value: `Bread number ${i}` }, `req-number-000${i}`)).status, 200);
  const sent = (await stored(rig, "editdraft")).sent as { id: string }[];
  assert.deepEqual(sent.map((entry) => entry.id), [2, 3, 4, 5, 6, 7, 8, 9].map((i) => `req-number-000${i}`));
  assert.equal((await send(rig, "discard", {}, "req-discard-0001")).status, 200);
  assert.equal(((await stored(rig, "editdraft")).sent as unknown[]).length, 8);
  // A discard sent again does not throw away what the owner did since.
  assert.equal((await send(rig, "draft", { page: "/shop", pointer: TITLE, value: "After the discard" }, "req-after-00001")).status, 200);
  assert.equal((await send(rig, "discard", {}, "req-discard-0001")).status, 200);
  assert.equal(((await stored(rig, "editdraft")).edits as unknown[]).length, 1);
});

test("a repeat answers from the draft as it is now, and a refused one is judged again", async () => {
  const rig = await rigOf();
  const add = { page: "/shop", action: "add", after: "1", type: "prose" };
  const made = await send(rig, "layout", add, "req-add-0000001");
  await send(rig, "layout", { page: "/shop", action: "remove", block: "2" });
  const again = await send(rig, "layout", add, "req-add-0000001");
  assert.equal(again.body.id, made.body.id);
  assert.notDeepEqual(again.body.layout, made.body.layout);
  assert.equal(again.body.count, 2);

  const long = { page: "/shop", pointer: TITLE, value: "x".repeat(400) };
  for (let i = 0; i < 2; i += 1) assert.equal((await send(rig, "draft", long, "req-refused-001")).status, 400);
});

test("an id that is not one the page makes is not kept", async () => {
  const rig = await rigOf();
  assert.equal((await send(rig, headline.route, headline.body, "no")).status, 200);
  assert.equal("sent" in (await stored(rig, "editdraft")), false);
});

const review = async (rig: OwnerRig): Promise<string> => {
  assert.equal((await send(rig, headline.route, headline.body)).status, 200);
  const reviewed = await send(rig, "review", {});
  assert.equal(reviewed.status, 200, JSON.stringify(reviewed.body));
  return String(reviewed.body.proposal);
};

for (const [key, when] of [["proposal:", "before"], ["proposal:", "after"], ["editpending:", "before"], ["editpending:", "after"], ["edithist:", "before"], ["edithist:", "after"], ["editdraft:", "before"], ["editdraft:", "after"]] as const) {
  test(`publish stopped ${when} it writes ${key} and sent again: one pull request, queued, and the draft is settled`, async () => {
    const rig = await rigOf();
    const proposal = await review(rig);
    const settled = stopAt(rig, key, when);
    await assert.rejects(send(rig, "publish", { proposal }, "req-publish-0001"), /1102/);
    settled();
    const again = await send(rig, "publish", { proposal }, "req-publish-0001");
    assert.equal(again.status, 200, JSON.stringify(again.body));
    const pulls = await rig.t.github.listPulls("all");
    assert.equal(pulls.length, 1);
    assert.equal(again.body.change, pulls[0].number);
    const draft = await stored(rig, "editdraft");
    assert.deepEqual(draft.edits, []);
    assert.equal((draft.published as Json).change, pulls[0].number);
    const state = await get(rig, "/owner/edit/state?path=/shop");
    assert.equal((state.draft as Json).count, 0);
  });
}

test("publish stopped right after its pull request was opened: the second one queues it to go live", async () => {
  const rig = await rigOf();
  const proposal = await review(rig);
  const { github } = rig.t;
  const queue = github.enableAutoMerge.bind(github);
  let queued = 0;
  github.enableAutoMerge = async () => {
    throw new Error("Error 1102: the Worker was stopped");
  };
  const { closePull } = github;
  github.closePull = async () => {
    throw new Error("Error 1102: the Worker was stopped");
  };
  await assert.rejects(send(rig, "publish", { proposal }), /1102/);
  github.closePull = closePull;
  github.enableAutoMerge = async (node) => {
    queued += 1;
    return queue(node);
  };
  const again = await send(rig, "publish", { proposal });
  assert.equal(again.status, 200, JSON.stringify(again.body));
  assert.equal(queued, 1);
  assert.equal((await github.listPulls("all")).length, 1);
});

test("a photo stopped anywhere and sent again is one photo, and counts once", async () => {
  const add = async (rig: OwnerRig, id: string): Promise<Json> => {
    const form = new FormData();
    form.append("file", new File([JPEG], "bread.jpg", { type: "image/jpeg" }));
    const request = new Request(`${RIG_SITE}/owner/uploads`, { method: "POST", headers: { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, accept: "application/json", [REQUEST_ID_HEADER]: id }, body: form });
    return (await (await rig.handle(request)).json()) as Json;
  };
  const rig = await rigOf();
  const first = await add(rig, "req-photo-00001");
  const again = await add(rig, "req-photo-00001");
  assert.equal(first.ok, true, JSON.stringify(first));
  assert.deepEqual(again, first);
  assert.equal((await rig.t.store.list()).length, 1);
  await add(rig, "req-photo-00002");
  assert.equal((await rig.t.store.list()).length, 2);
});

test("a proposal that is gone and was never published still says so", async () => {
  const rig = await rigOf();
  const gone = await send(rig, "publish", { proposal: "abcdefgh" });
  assert.equal(gone.status, 400);
});

test("a request to Huston Logic stopped after its issue was opened is not opened twice", async () => {
  const rig = await rigOf();
  // One clock for the editor and for the fake GitHub, whose issue is looked for by when it was opened.
  rig.ctx.now = () => rig.t.now.value;
  const body = { words: "Add a booking page", page: "/shop", what: "Headline" };
  const settled = stopAt(rig, "editrequest-last:", "before");
  // The request goes on without the write that keeps its answer, so this leaves what a stop would: an issue nobody has a note of.
  const kept = await send(rig, "request", body);
  assert.equal(kept.status, 200);
  assert.equal(settled(), true);
  const again = await send(rig, "request", body);
  assert.equal(again.status, 200, JSON.stringify(again.body));
  assert.equal(rig.t.github.issues.length, 1);
  assert.equal(again.body.request, kept.body.request);
  // Other words are another request.
  assert.equal((await send(rig, "request", { ...body, words: "Add a booking page, please" })).status, 200);
  assert.equal(rig.t.github.issues.length, 2);
});
