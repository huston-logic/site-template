// One publish makes one GitHub call for each new uploaded file, so a draft holds at most NEW_FILES_PER_PUBLISH of them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_UPLOADS } from "../config.ts";
import { cardKey } from "../uploads/store.ts";
import { scenarios } from "./call-budget-routes.ts";
import { BUDGET, World } from "./call-budget-support.ts";
import type { EditStateData, LayoutInput, LayoutSaveData } from "./edit-mode/drafts.ts";
import { ADD_MORE, filesFull, NEW_FILES_PER_PUBLISH } from "./edit-mode/files-cap.ts";
import { accessToken, makeOwnerRig, RIG_SITE } from "./edit-mode-rig.ts";
import { seedFiles, seedSite } from "./test-support.ts";
import { JPEG, makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const FILES_FULL = filesFull(new Set());
const FILES_FULL_MANY = filesFull(new Set(), ADD_MORE);
const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
const onSite = (n: number) => ({ image: { src: "/images/team.png", alt: `Customers browsing the shelves, view ${n}` } });
const fresh = (id: string) => ({ image: { src: `upload:${id}`, alt: "The shop front in the morning" } });
const gallery = (count: number) => ({ type: "gallery", content: { heading: "Around the shop", photos: Array.from({ length: count }, (_, at) => onSite(at + 1)) } });
/** A page with two galleries of at most 12 photos each: A is block 1, B (8 photos) is block 2. */
const files = (held: number): Record<string, string> => ({
  "src/content/pages/help.json": json({
    path: "/help",
    title: "Help",
    description: "Answers to the questions people ask the most, and what happens after you get in touch.",
    status: "live",
    menu: { label: "Help", order: 5, places: ["header"] },
    blocks: [{ type: "hero", content: { title: "Help" } }, gallery(held), gallery(8)],
  }),
});
const make = (held = 2): UploadsEditor => makeUploadsEditor({ github: seedSite(files(held)), config: { uploads: { ...DEFAULT_UPLOADS, enabled: true } } });

async function upload(t: UploadsEditor, count: number): Promise<string[]> {
  const ids: string[] = [];
  for (let n = 0; n < count; n++) {
    const added = await t.store.add(JPEG, `photo-${n}.jpg`);
    assert.ok(added.ok, added.ok ? "" : added.message);
    ids.push(added.upload.id);
  }
  return ids;
}
const layout = (t: UploadsEditor, more: Partial<LayoutInput>, who = owner) => t.editor.layoutSave(who, { page: "/help", action: "add-item", block: 1, list: "/photos", ...more });
const addAll = (t: UploadsEditor, ids: string[], more: Partial<LayoutInput> = {}, who = owner) => layout(t, { items: ids.map(fresh), ...more }, who);
/** Puts an upload in the place of the nth photo of gallery B. */
const choose = (t: UploadsEditor, at: number, src: string, who = owner) => t.editor.editSave(who, { page: "/help", pointer: `/blocks/2/content/photos/${at}/image`, value: { src, alt: "The shop front in the morning" } });
const ok = (result: { isError?: boolean; text: string }): void => assert.equal(result.isError, undefined, result.text);
const data = (result: { isError?: boolean; text: string; data: unknown }): LayoutSaveData => {
  ok(result);
  return result.data as LayoutSaveData;
};
const refused = (result: { isError?: boolean; data: unknown }): void => {
  assert.equal(result.isError, true, JSON.stringify(result.data));
  assert.deepEqual((result.data as { problems: string[] }).problems, [FILES_FULL]);
};
const state = async (t: UploadsEditor, who = owner): Promise<EditStateData> => {
  const result = await t.editor.editState(who, "/help", []);
  assert.ok(result.data, result.text);
  return result.data;
};
const held = async (t: UploadsEditor, who = owner) => (await state(t, who)).files;

test("the refusal names the number", () => {
  assert.equal(FILES_FULL, "One publish can carry 12 new photos and files. Publish what you have, then add this one.");
  // Why it is full sooner than the photos the owner counts, each reason only where it holds.
  const phones = "A photo at the top of a page takes two places, because a smaller copy is made for phones.";
  const catalog = "A catalog photo takes two places, because a smaller copy is made for the catalog.";
  assert.equal(filesFull(new Set(["aaaaaaaa", "aaaaaaaa-small"])), `One publish can carry 12 new photos and files. ${phones} Publish what you have, then add this one.`);
  assert.equal(filesFull(new Set(["aaaaaaaa", "aaaaaaaa-card"]), ADD_MORE), `One publish can carry 12 new photos and files. ${catalog} Publish what you have, then add more.`);
  assert.equal(filesFull(new Set(["aaaaaaaa", "aaaaaaaa-card", "bbbbbbbb-small"])), `One publish can carry 12 new photos and files. ${phones} ${catalog} Publish what you have, then add this one.`);
});

test("12 new photos go into an empty draft, and a thirteenth is refused with nothing stored", async () => {
  const t = make();
  const ids = await upload(t, 13);
  assert.deepEqual(await held(t), { held: 0, max: 12 });
  const batch = data(await addAll(t, ids.slice(0, 10)));
  assert.deepEqual([batch.added, batch.left, batch.why, batch.files], [10, 0, undefined, { held: 10, max: 12 }]);
  ok(await choose(t, 0, `upload:${ids[10]}`));
  ok(await choose(t, 1, `upload:${ids[11]}`));
  assert.deepEqual(await held(t), { held: 12, max: 12 });
  const before = await state(t);
  refused(await layout(t, { block: 2, content: fresh(ids[12]) }));
  refused(await choose(t, 2, `upload:${ids[12]}`));
  assert.deepEqual((await state(t)).draft, before.draft);
  assert.deepEqual((await state(t)).history, before.history);
  // A full draft still takes every change that adds no file.
  ok(await choose(t, 2, `upload:${ids[11]}`));
  ok(await t.editor.editSave(owner, { page: "/help", pointer: "/blocks/0/content/title", value: "Questions" }));
  const review = await t.editor.editReview(owner);
  ok(review);
});

test("a batch is cut to the files room and says so", async () => {
  const t = make();
  const ids = await upload(t, 15);
  for (let at = 0; at < 5; at++) ok(await choose(t, at, `upload:${ids[at]}`));
  const added = data(await addAll(t, ids.slice(5)));
  assert.deepEqual([added.added, added.left, added.max, added.why, added.files], [7, 3, 12, "files", { held: 12, max: 12 }]);
  assert.equal(added.list?.added.length, 7);
});

test("a batch cut by the list's room says so, also when both limits stop at the same photo", async () => {
  for (const chosen of [3, 8]) {
    const t = make(8);
    const ids = await upload(t, chosen + 6);
    for (let at = 0; at < chosen; at++) ok(await choose(t, at, `upload:${ids[at]}`));
    const added = data(await addAll(t, ids.slice(chosen)));
    assert.deepEqual([added.added, added.left, added.why, added.files], [4, 2, "list", { held: chosen + 4, max: 12 }]);
  }
});

test("a batch with no files room is refused in the owner's words, and nothing is stored", async () => {
  const t = make();
  const ids = await upload(t, 14);
  data(await addAll(t, ids.slice(0, 10)));
  ok(await choose(t, 0, `upload:${ids[10]}`));
  ok(await choose(t, 1, `upload:${ids[11]}`));
  const before = await state(t);
  const none = await addAll(t, ids.slice(12), { block: 2 });
  assert.equal(none.isError, true);
  assert.deepEqual((none.data as unknown as { problems: string[] }).problems, [FILES_FULL_MANY]);
  assert.equal(FILES_FULL_MANY, "One publish can carry 12 new photos and files. Publish what you have, then add more.");
  assert.deepEqual((await state(t)).draft, before.draft);
  assert.deepEqual((await state(t)).history, before.history);
});

test("one upload used twice counts once, and a photo already on the site counts none", async () => {
  const t = make();
  const [id] = await upload(t, 1);
  data(await addAll(t, [id, id]));
  ok(await choose(t, 0, `upload:${id}`));
  data(await layout(t, { content: onSite(20) }));
  ok(await choose(t, 1, "/images/team.png"));
  assert.deepEqual(await held(t), { held: 1, max: 12 });
});

test("a catalog photo counts its card copy too", async () => {
  const t = makeUploadsEditor({
    github: seedSite({
      "src/content/catalog.json": json({ itemWord: { singular: "piece", plural: "pieces" }, filters: [] }),
      "src/content/pricing.json": json({ currency: "USD", rounding: 5, spread: 0, note: "Prices are estimates.", groups: [], perPerson: null, exact: {} }),
      "src/content/pages/catalog.json": json({ path: "/catalog", title: "Catalog", description: "Pieces made to order.", status: "live", blocks: [{ type: "hero", content: { title: "The catalog" } }, { type: "catalog", content: { heading: "Pieces" } }] }),
    }),
    config: { catalog: true },
  });
  const [id] = await upload(t, 1);
  await t.r2.bucket.put(cardKey(id), Uint8Array.from([0x52, 0x49, 0x46, 0x46, 9]));
  ok(await t.editor.catalogNew(owner, { name: "Emerald pendant", description: "An emerald.", photo: { src: `upload:${id}`, alt: "A pendant with a green stone" }, price: { low: 800, high: 1000 } }));
  const result = await t.editor.editState(owner, "/catalog", []);
  assert.deepEqual(result.data?.files, { held: 2, max: 12, why: "A catalog photo takes two places, because a smaller copy is made for the catalog." });
  const review = await t.editor.editReview(owner);
  ok(review);
});

test("Undo, taking a batch back and Discard free the room", async () => {
  const t = make();
  const ids = await upload(t, 10);
  data(await addAll(t, ids));
  ok(await t.editor.editHistory(owner, "undo"));
  assert.deepEqual(await held(t), { held: 0, max: 12 });
  ok(await t.editor.editHistory(owner, "redo"));
  assert.deepEqual(await held(t), { held: 10, max: 12 });
  data(await layout(t, { action: "remove-item", batch: 1 }));
  assert.deepEqual(await held(t), { held: 0, max: 12 });
  data(await addAll(t, ids));
  ok(await t.editor.editDiscard(owner));
  assert.deepEqual(await held(t), { held: 0, max: 12 });
});

test("a publish frees the room", async () => {
  const t = make();
  const ids = await upload(t, 3);
  data(await addAll(t, ids));
  const review = await t.editor.editReview(owner);
  ok(review);
  const proposal = (review.data as { proposal: string }).proposal;
  ok(await t.editor.publish(proposal, "test", owner));
  await t.editor.editPublished(owner, proposal, t.github.pulls.length);
  assert.deepEqual((await t.editor.editState(owner, null)).data?.files, { held: 0, max: 12 });
});

test("photos put back from a closed change on top of new ones can be too many: the review says what to tap, and it works", async () => {
  const t = make();
  const ids = await upload(t, 13);
  data(await addAll(t, ids.slice(0, 10)));
  data(await addAll(t, ids.slice(10, 12), { block: 2 }));
  const review = await t.editor.editReview(owner);
  ok(review);
  const { proposal } = review.data as { proposal: string };
  ok(await t.editor.publish(proposal, "test", owner));
  await t.editor.editPublished(owner, proposal, 1);
  const pointer = "/blocks/2/content/photos/0/image";
  ok(await t.editor.editSave(owner, { page: "/help", pointer, value: fresh(ids[12]).image }));
  t.github.close(1);
  const over = await t.editor.editReview(owner);
  assert.deepEqual((over.data as { problems: string[] }).problems, ["One publish can carry 12 new photos and files. Open Your changes, tap Take back on a few, tap Publish, then make those again."]);
  ok(await t.editor.editRevert(owner, { page: "/help", pointer }));
  ok(await t.editor.editReview(owner));
});

test("two owners do not share a count", async () => {
  const t = make();
  const other = { email: "second@example.com" };
  const ids = await upload(t, 12);
  data(await addAll(t, ids.slice(0, 10)));
  assert.deepEqual(await held(t, other), { held: 0, max: 12 });
  assert.deepEqual(data(await addAll(t, ids.slice(0, 10), {}, other)).files, { held: 10, max: 12 });
  assert.deepEqual(await held(t), { held: 10, max: 12 });
});

test("an accepted add and a refused one each write each KV key at most once", async () => {
  const r = await makeOwnerRig({ ...seedFiles(), ...files(2) }, { strictKv: true });
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), "content-type": "application/json", origin: RIG_SITE };
  const post = async (body: unknown) => {
    const response = await r.handle(new Request(`${RIG_SITE}/owner/edit/layout`, { method: "POST", headers, body: JSON.stringify(body) }));
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };
  const ids = await upload(r.t as UploadsEditor, 13);
  const add = (block: number, list: string[]) => post({ page: "/help", action: "add-item", block, list: "/photos", items: list.map(fresh) });
  const first = await add(1, ids.slice(0, 10));
  assert.deepEqual([first.status, first.body.added, first.body.files], [200, 10, { held: 10, max: 12 }], JSON.stringify(first.body));
  const second = await add(2, ids.slice(10, 12));
  assert.deepEqual([second.status, second.body.added], [200, 2], JSON.stringify(second.body));
  const third = await post({ page: "/help", action: "add-item", block: 2, list: "/photos", content: fresh(ids[12]) });
  assert.deepEqual(third.body.problems, [FILES_FULL], JSON.stringify(third));
});

test("a publish of a full draft fits the call budget", async () => {
  // 12 photos, and 6 that bring a phone copy each: 12 files either way.
  for (const what of ["12 new photos, the most a draft holds", "6 new photos with a phone copy each, the most a draft holds"]) {
    const scenario = scenarios.find((entry) => entry.name === `POST /owner/edit/publish (${what})`);
    assert.ok(scenario);
    const w = new World(scenario.world);
    const prepared = await scenario.prep?.(w);
    assert.ok(scenario.ok(await scenario.run(w, prepared)));
    const blobs = w.counter.external.filter((call) => call.op === "POST create blob").length;
    assert.equal(blobs, 12, what);
    const fixed = w.counter.externalTotal - blobs;
    assert.ok(fixed + NEW_FILES_PER_PUBLISH <= BUDGET, `a publish now makes ${fixed} calls besides its files: lower NEW_FILES_PER_PUBLISH to ${BUDGET - fixed}`);
  }
});
