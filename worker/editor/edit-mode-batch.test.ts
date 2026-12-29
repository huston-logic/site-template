// Edit mode build 12, PR 6: several new list items in one request, as one change.
import assert from "node:assert/strict";
import { test } from "node:test";
import { changedItem, formValuesOf, newItemFor } from "../../src/edit-mode/item-forms.ts";
import { DEFAULT_UPLOADS } from "../config.ts";
import type { EditReviewData, EditStateData, LayoutInput, LayoutSaveData } from "./edit-mode/drafts.ts";
import { accessToken, makeOwnerRig, RIG_SITE } from "./edit-mode-rig.ts";
import { seedFiles, seedSite } from "./test-support.ts";
import { makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const photo = (n: number, extra: Record<string, unknown> = {}) => ({ image: { src: "/images/team.png", alt: `Customers browsing the shelves, view ${n}` }, ...extra });
const photos = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, at) => photo(from + at));
const files = (held: number): Record<string, string> => ({
  "src/content/pages/help.json":
    JSON.stringify(
      {
        path: "/help",
        title: "Help",
        description: "Answers to the questions people ask the most, and what happens after you get in touch.",
        status: "live",
        menu: { label: "Help", order: 5, places: ["header"] },
        blocks: [
          { type: "hero", content: { title: "Help" } },
          { type: "gallery", content: { heading: "Around the shop", photos: photos(1, held) } },
        ],
      },
      null,
      2,
    ) + "\n",
});
/** The gallery holds at most 12 photos. */
const make = (held = 2): UploadsEditor => makeUploadsEditor({ github: seedSite(files(held)), config: { uploads: { ...DEFAULT_UPLOADS, enabled: true } } });
const layout = (t: UploadsEditor, more: Partial<LayoutInput>, who = owner) => t.editor.layoutSave(who, { page: "/help", action: "add-item", block: 1, list: "/photos", ...more });
const addAll = (t: UploadsEditor, items: unknown, who = owner) => layout(t, { items }, who);
const state = async (t: UploadsEditor, who = owner): Promise<EditStateData> => {
  const result = await t.editor.editState(who, "/help", []);
  assert.ok(result.data, result.text);
  return result.data;
};
const data = (result: { isError?: boolean; text: string; data: unknown }): LayoutSaveData => {
  assert.equal(result.isError, undefined, result.text);
  return result.data as LayoutSaveData;
};
const problem = (result: { isError?: boolean; data: unknown }): string => {
  assert.equal(result.isError, true, JSON.stringify(result.data));
  return (result.data as { problems: string[] }).problems[0];
};
async function published(t: UploadsEditor): Promise<unknown[]> {
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, undefined, review.text);
  assert.equal((await t.editor.publish((review.data as EditReviewData).proposal, "test", owner)).isError, undefined);
  t.github.merge(t.github.pulls.length);
  return (JSON.parse(t.github.filesOn("main")["src/content/pages/help.json"]) as { blocks: { content: { photos: unknown[] } }[] }).blocks[1].content.photos;
}

test("items adds several as one change, one row and one step, and publishes them in order", async () => {
  const t = make();
  const added = data(await addAll(t, photos(3, 7)));
  assert.deepEqual([added.count, added.added, added.left, added.max, added.id], [1, 5, 0, 12, "@1"]);
  assert.equal(added.list?.added.length, 5);
  let s = await state(t);
  assert.deepEqual(s.draft.changes?.map((row) => row.text), ["Added 5 photos to this part of the page: \u201cAround the shop\u201d"]);
  assert.equal(s.history.undo, "added 5 photos on Help");
  await t.editor.editHistory(owner, "undo");
  assert.equal((await state(t)).draft.count, 0);
  assert.equal((await state(t)).history.undo, null);
  await t.editor.editHistory(owner, "redo");
  s = await state(t);
  assert.equal(s.lists?.find((entry) => entry.pointer === "/photos")?.added.length, 5);
  assert.deepEqual(await published(t), photos(1, 7));
});

test("the row's Take back takes the whole batch out, as one step", async () => {
  const t = make();
  await addAll(t, photos(3, 5));
  const row = (await state(t)).draft.changes?.[0];
  assert.deepEqual(row?.back?.body, { page: "/help", action: "remove-item", block: 1, list: "/photos", batch: 1 });
  const taken = data(await t.editor.layoutSave(owner, row!.back!.body as unknown as LayoutInput));
  assert.deepEqual([taken.count, taken.removed], [0, 3]);
  assert.equal((await state(t)).history.undo, "took out 3 photos on Help");
  await t.editor.editHistory(owner, "undo");
  assert.deepEqual((await state(t)).draft.changes?.map((entry) => entry.text), ["Added 3 photos to this part of the page: \u201cAround the shop\u201d"]);
});

test("one item of a batch can still be taken out, and one left reads as a single add", async () => {
  const t = make();
  await addAll(t, photos(3, 4));
  assert.equal(data(await layout(t, { action: "remove-item", index: "@1" })).count, 1);
  assert.deepEqual((await state(t)).draft.changes?.map((row) => [row.text, row.back?.body.index]), [["Added photo: Customers browsing the shelves, view 4", "@2"]]);
});

test("a batch of one reads as the single add does", async () => {
  const t = make();
  data(await addAll(t, [photo(3)]));
  const s = await state(t);
  assert.deepEqual(s.draft.changes?.map((row) => row.text), ["Added photo: Customers browsing the shelves, view 3"]);
  assert.equal(s.history.undo, "added a photo on Help");
});

test("more than fit: the first that fit are added, and the answer says how many", async () => {
  const t = make(8);
  const added = data(await addAll(t, photos(9, 20)));
  assert.deepEqual([added.added, added.left, added.max], [4, 8, 12]);
  assert.deepEqual(await published(t), photos(1, 12));
});

test("a full list refuses the batch as it refuses one item, and nothing is added", async () => {
  const t = make(12);
  const full = "This part holds 12 photos, and it is full.";
  assert.equal(problem(await addAll(t, photos(13, 14))), full);
  assert.equal(problem(await layout(t, { content: photo(13) })), full);
  assert.equal((await state(t)).draft.count, 0);
});

test("one bad item refuses them all and is named by its place, even one that would not fit", async () => {
  const t = make();
  const bad = { image: { src: "/images/team.png", alt: "" } };
  const alone = problem(await layout(t, { content: bad }));
  assert.equal(problem(await addAll(t, [photo(3), photo(4), bad])), `Photo 3: ${alone}`);
  assert.equal(problem(await addAll(t, [...photos(3, 14), bad])), `Photo 13: ${alone}`);
  const s = await state(t);
  assert.equal(s.draft.count, 0);
  assert.equal(s.history.undo, null);
});

test("content with items, too many, none and a wrong shape are refused", async () => {
  const t = make();
  assert.equal(problem(await layout(t, { content: photo(3), items: [photo(4)] })), "Send one new item or a list of them, not both.");
  assert.equal(problem(await addAll(t, photos(1, 25))), "You can add at most 24 photos at once.");
  const unfit = "Your site's own rules didn't take that change, so nothing was changed. Try it another way, or send to a person.";
  for (const items of [[], null, "photo", { 0: photo(3) }]) assert.equal(problem(await addAll(t, items)), unfit, JSON.stringify(items));
  for (const batch of [0, "1", 1.5]) assert.equal(problem(await layout(t, { action: "remove-item", batch })), "Say which item to take out.");
  assert.equal(problem(await layout(t, { action: "remove-item", batch: 7 })), "That item isn't on this page any more. Reload the page and try again.");
  assert.equal((await state(t)).draft.count, 0);
});

test("one owner's batch is not in another's draft", async () => {
  const t = make();
  const other = { email: "second@example.com" };
  await addAll(t, photos(3, 5));
  assert.equal((await state(t, other)).draft.count, 0);
  data(await addAll(t, photos(6, 7), other));
  assert.deepEqual((await state(t, other)).draft.changes?.map((row) => row.text), ["Added 2 photos to this part of the page: \u201cAround the shop\u201d"]);
  assert.deepEqual((await state(t)).draft.changes?.map((row) => row.text), ["Added 3 photos to this part of the page: \u201cAround the shop\u201d"]);
});

test("the route takes 24 full-length items past 16 KB, writes each key once, and stays at 16 KB for anything else", async () => {
  const r = await makeOwnerRig({ ...seedFiles(), ...files(2) }, { strictKv: true });
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), "content-type": "application/json", origin: RIG_SITE };
  const post = async (body: unknown) => {
    const response = await r.handle(new Request(`${RIG_SITE}/owner/edit/layout`, { method: "POST", headers, body: JSON.stringify(body) }));
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };
  // Signs of three bytes each: far past 16 KB, well inside 64 KB.
  const long = Array.from({ length: 24 }, () => ({ image: { src: "/images/team.png", alt: "Customers browsing the shelves ".padEnd(200, "\u20ac") }, caption: "\u20ac".repeat(140) }));
  const body = { page: "/help", action: "add-item", block: 1, list: "/photos", items: long };
  assert.ok(Buffer.byteLength(JSON.stringify(body)) > 16 * 1024);
  const answer = await post(body);
  assert.equal(answer.status, 200, JSON.stringify(answer.body));
  assert.deepEqual([answer.body.added, answer.body.left, answer.body.max, answer.body.count], [10, 14, 12, 1]);
  assert.equal((await post({ page: "/help", action: "remove-item", block: 1, list: "/photos", batch: 1 })).status, 200);
  assert.equal((await post({ ...body, padding: "x".repeat(64 * 1024) })).status, 413);
  assert.equal((await post({ page: "/help", action: "add-item", block: 1, list: "/photos", content: photo(1), padding: "x".repeat(17 * 1024) })).status, 413);
});

// The merge of PR 5 (change-doc, the short form) and PR 6 (a new post with its whole body).
test("changing an added post's title keeps the rest of its body, and its words replace only the paragraph the form showed", () => {
  const body = [{ type: "heading", text: "This week" }, { type: "paragraph", text: "New hours." }, { type: "list", items: ["Monday", "Friday"] }];
  const made = newItemFor("posts", { title: "News", description: "What changed.", body }, "2026-12-22", 0, new Set());
  assert.ok(made.ok);
  const values = formValuesOf("posts", made.item);
  assert.equal(values.body, "New hours.");
  const renamed = changedItem("posts", made.item, { ...values, title: "Winter news" });
  assert.ok(renamed.ok);
  assert.deepEqual(renamed.item.body, body);
  const reworded = changedItem("posts", made.item, { ...values, body: "Shorter hours." });
  assert.ok(reworded.ok);
  assert.deepEqual(reworded.item.body, [body[0], { type: "paragraph", text: "Shorter hours." }, body[2]]);
  assert.equal(changedItem("posts", made.item, { ...values, body: "" }).ok, false);
});

test("photos added with only their descriptions leave no example words behind for the check before publishing", async () => {
  const t = make();
  data(await addAll(t, photos(3, 5)));
  assert.deepEqual(await t.editor.editWords(owner), []);
});
