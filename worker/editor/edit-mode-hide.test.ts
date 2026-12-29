import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_UPLOADS } from "../config.ts";
import type { EditReviewData, EditStateData, LayoutSaveData } from "./edit-mode/drafts.ts";
import { operationsFor } from "./edit-mode/drafts.ts";
import { makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";
import { seedSite } from "./test-support.ts";

const owner = { email: OWNER };
const page = (value: object) => JSON.stringify(value, null, 2) + "\n";
const item = (n: number, extra: object = {}) => ({ question: `Question ${n}?`, answer: `Answer ${n}.`, ...extra });
const step = (n: number, extra: object = {}) => ({ lead: `Step ${n}.`, body: `Do the ${n} thing.`, ...extra });
const helpFile = (blocks?: unknown[]) =>
  page({
    path: "/help",
    title: "Help",
    description: "Answers to the questions people ask the most, and what happens after you get in touch.",
    status: "live",
    menu: { label: "Help", order: 5, places: ["header"] },
    blocks: blocks ?? [
      { type: "hero", content: { title: "Help" } },
      { type: "faq", content: { heading: "Questions", items: [item(1), item(2), item(3)] } },
      { type: "steps", content: { heading: "What happens next", steps: [step(1), step(2), step(3)] } },
    ],
  });
const make = (file = helpFile()): UploadsEditor => makeUploadsEditor({ github: seedSite({ "src/content/pages/help.json": file }), config: { uploads: { ...DEFAULT_UPLOADS, enabled: true } } });
const layout = (t: UploadsEditor, body: Record<string, unknown>) => t.editor.layoutSave(owner, { page: "/help", ...body } as Parameters<UploadsEditor["editor"]["layoutSave"]>[1]);
const save = (t: UploadsEditor, pointer: string, value: unknown) => t.editor.editSave(owner, { page: "/help", pointer, value });
const state = async (t: UploadsEditor): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, "/help");
  assert.ok(result.data, result.text);
  return result.data;
};
const ok = (result: { isError?: boolean; text: string }): void => assert.equal(result.isError, undefined, result.text);
const problems = (result: { data: unknown }): string[] => (result.data as { problems: string[] }).problems;
const faq = (s: EditStateData) => s.lists?.find((entry) => entry.block === 1);
type File = { blocks: { type: string; hidden?: boolean; content: Record<string, unknown> }[] };

async function publish(t: UploadsEditor): Promise<File> {
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, undefined, review.text);
  const published = await t.editor.publish((review.data as EditReviewData).proposal, "test", owner);
  assert.equal(published.isError, undefined, published.text);
  t.github.merge(t.github.pulls.length);
  return JSON.parse(t.github.filesOn("main")["src/content/pages/help.json"]) as File;
}

test("hiding a section is a set on /hidden, and it publishes as hidden: true", async () => {
  const t = make();
  ok(await save(t, "/blocks/2/hidden", true));
  const s = await state(t);
  assert.equal(s.layout?.entries[2].hidden, true);
  assert.equal(s.layout?.entries[2].fileHidden, false);
  assert.equal(s.draft.count, 1);
  assert.equal(s.history.undo, "hid this part of the page: \u201cWhat happens next\u201d on Help");
  const file = await publish(t);
  assert.equal(file.blocks[2].hidden, true);
  assert.equal(file.blocks[1].hidden, undefined);
});

test("showing a hidden section again removes the key, and showing what was never hidden is no change", async () => {
  const t = make(helpFile([
    { type: "hero", content: { title: "Help" } },
    { type: "faq", hidden: true, content: { heading: "Questions", items: [item(1), item(2), item(3)] } },
  ]));
  let s = await state(t);
  assert.equal(s.layout?.entries[1].hidden, true);
  assert.equal(s.layout?.entries[1].fileHidden, true);
  ok(await save(t, "/blocks/1/hidden", null));
  s = await state(t);
  assert.equal(s.layout?.entries[1].hidden, false);
  assert.match(s.history.undo ?? "", /^showed .+ again on Help$/);
  const file = await publish(t);
  assert.equal("hidden" in file.blocks[1], false);

  const u = make();
  ok(await save(u, "/blocks/1/hidden", null));
  assert.equal((await state(u)).draft.count, 0);
});

test("the top section cannot be hidden, with the same reason as taking it out", async () => {
  const t = make();
  const refused = await save(t, "/blocks/0/hidden", true);
  assert.equal(refused.isError, true);
  assert.match(problems(refused)[0], /top of the page/);
  assert.equal((await state(t)).draft.count, 0);
});

test("a section something links to is not hidden, in the words taking it out uses; once the link goes elsewhere it hides", async () => {
  const linked = (href: string) =>
    helpFile([
      { type: "hero", content: { title: "Help", action: { label: "What happens", href } } },
      { type: "faq", content: { heading: "Questions", items: [item(1), item(2)] } },
      { type: "steps", anchor: "next", content: { heading: "What happens next", steps: [step(1), step(2)] } },
    ]);
  const t = make(linked("/help#next"));
  const hidden = await save(t, "/blocks/2/hidden", true);
  assert.equal(hidden.text, "This would leave a link on the page \u201cHelp\u201d leading nowhere. Change that link first.");
  assert.equal(hidden.text, (await layout(t, { action: "remove", block: "2" })).text);
  assert.equal((await state(t)).draft.count, 0);
  ok(await save(t, "/blocks/1/hidden", true));
  ok(await save(t, "/blocks/0/content/action/href", "/help"));
  ok(await save(t, "/blocks/2/hidden", true));
  const file = await publish(t);
  assert.deepEqual(file.blocks.map((block) => block.hidden === true), [false, true, true]);
  // The link cannot go back while the section is hidden.
  assert.equal((await save(t, "/blocks/0/content/action/href", "/help#next")).isError, true);
});

test("only true or nothing can be set on hidden", async () => {
  const t = make();
  assert.equal((await save(t, "/blocks/1/hidden", "yes")).isError, true);
  assert.equal((await save(t, "/blocks/9/hidden", true)).isError, true);
});

test("hiding an item is a set on its /hidden; the list shows it hidden; it publishes with hidden: true", async () => {
  const t = make();
  ok(await save(t, "/blocks/1/content/items/1/hidden", true));
  const s = await state(t);
  assert.deepEqual(faq(s)?.hidden, [1]);
  assert.deepEqual(faq(s)?.fileHidden, []);
  assert.equal(s.draft.count, 1);
  assert.equal(s.history.undo, "hid the question “Question 2?” on Help");
  const file = await publish(t);
  assert.deepEqual(file.blocks[1].content.items, [item(1), item(2, { hidden: true }), item(3)]);
});

test("a list keeps its fewest visible entries: the last one it needs cannot be hidden or taken out", async () => {
  const t = make();
  ok(await save(t, "/blocks/2/content/steps/0/hidden", true));
  const second = await save(t, "/blocks/2/content/steps/1/hidden", true);
  assert.equal(second.isError, true);
  assert.equal(problems(second)[0], "This part needs at least 2 steps, so this one can't be hidden. Change it instead, add another first, or hide the whole part.");
  const gone = await layout(t, { action: "remove-item", block: 2, list: "/steps", index: 1 });
  assert.equal(gone.isError, true);
  ok(await layout(t, { action: "remove-item", block: 2, list: "/steps", index: 0 }));
  assert.equal((await state(t)).draft.count, 1, "the hidden item taken out leaves one change: the removal");
});

test("an item the page file hides is shown again with null, and a draft hide of a taken-out item is refused", async () => {
  const t = make(helpFile([
    { type: "hero", content: { title: "Help" } },
    { type: "faq", content: { heading: "Questions", items: [item(1), item(2, { hidden: true }), item(3)] } },
  ]));
  assert.deepEqual(faq(await state(t))?.fileHidden, [1]);
  assert.deepEqual(faq(await state(t))?.hidden, [1]);
  ok(await save(t, "/blocks/1/content/items/1/hidden", null));
  assert.deepEqual(faq(await state(t))?.hidden, []);
  const file = await publish(t);
  assert.deepEqual(file.blocks[1].content.items, [item(1), item(2), item(3)]);

  const u = make();
  ok(await layout(u, { action: "remove-item", block: 1, list: "/items", index: 0 }));
  assert.equal((await save(u, "/blocks/1/content/items/0/hidden", true)).isError, true);
});

test("an added item never copies the hidden mark of the item it starts from", async () => {
  const t = make(helpFile([
    { type: "hero", content: { title: "Help" } },
    { type: "faq", content: { heading: "Questions", items: [item(1), item(2, { hidden: true })] } },
  ]));
  ok(await layout(t, { action: "add-item", block: 1, list: "/items" }));
  const file = await publish(t);
  assert.deepEqual(file.blocks[1].content.items, [item(1), item(2, { hidden: true }), item(2)]);
});

test("move-item swaps with the next item and publishes as remove_item and insert_item with the same content", async () => {
  const t = make();
  const moved = await layout(t, { action: "move-item", block: 1, list: "/items", index: 0, direction: "down" });
  ok(moved);
  assert.equal((moved.data as LayoutSaveData).count, 1);
  assert.deepEqual((moved.data as LayoutSaveData).list?.refs, [1, 0, 2]);
  const s = await state(t);
  assert.deepEqual(faq(s)?.refs, [1, 0, 2]);
  assert.equal(s.history.undo, "moved the question “Question 1?” down on Help");
  const ops = operationsFor({ edits: [], layouts: {}, pages: {}, lists: { "/help": { "1|/items": { removed: [], added: [], base: [item(1), item(2), item(3)], order: [1, 0, 2] } } } });
  assert.deepEqual(ops, [
    { op: "remove_item", page: "/help", pointer: "/blocks/1/content/items", at: 2 },
    { op: "insert_item", page: "/help", pointer: "/blocks/1/content/items", at: 1, value: item(2) },
  ]);
  const file = await publish(t);
  assert.deepEqual(file.blocks[1].content.items, [item(2), item(1), item(3)]);
});

test("a moved item keeps the words edited in it, and a list can be moved together with additions and removals", async () => {
  const t = make();
  ok(await save(t, "/blocks/1/content/items/2/question", "A better third question?"));
  ok(await layout(t, { action: "move-item", block: 1, list: "/items", index: 2, direction: "up" }));
  ok(await layout(t, { action: "move-item", block: 1, list: "/items", index: 2, direction: "up" }));
  ok(await layout(t, { action: "remove-item", block: 1, list: "/items", index: 1 }));
  ok(await layout(t, { action: "add-item", block: 1, list: "/items" }));
  ok(await layout(t, { action: "move-item", block: 1, list: "/items", index: "@1", direction: "up" }));
  const s = await state(t);
  assert.deepEqual(faq(s)?.refs, [2, "@1", 0]);
  const file = await publish(t);
  assert.deepEqual(file.blocks[1].content.items, [item(3, { question: "A better third question?" }), item(1), item(1)]);
});

test("moving skips hidden items; the first cannot go up and the last cannot go down", async () => {
  const t = make(helpFile([
    { type: "hero", content: { title: "Help" } },
    { type: "faq", content: { heading: "Questions", items: [item(1), item(2, { hidden: true }), item(3)] } },
  ]));
  const first = await layout(t, { action: "move-item", block: 1, list: "/items", index: 0, direction: "up" });
  assert.equal(first.isError, true);
  assert.equal(problems(first)[0], "This question is already first.");
  assert.equal(problems(await layout(t, { action: "move-item", block: 1, list: "/items", index: 2, direction: "down" }))[0], "This question is already last.");
  ok(await layout(t, { action: "move-item", block: 1, list: "/items", index: 0, direction: "down" }));
  assert.deepEqual(faq(await state(t))?.refs, [2, 1, 0]);
  const file = await publish(t);
  assert.deepEqual(file.blocks[1].content.items, [item(3), item(2, { hidden: true }), item(1)]);
});

test("moving an item back leaves no change, and reset-order puts the list back", async () => {
  const t = make();
  ok(await layout(t, { action: "move-item", block: 1, list: "/items", index: 0, direction: "down" }));
  ok(await layout(t, { action: "move-item", block: 1, list: "/items", index: 0, direction: "up" }));
  assert.equal((await state(t)).draft.count, 0);
  ok(await layout(t, { action: "move-item", block: 1, list: "/items", index: 0, direction: "down" }));
  ok(await layout(t, { action: "reset-order", block: 1, list: "/items" }));
  assert.equal((await state(t)).draft.count, 0);
  assert.equal(problems(await layout(t, { action: "move-item", block: 1, list: "/items", direction: "down" }))[0], "Say which item to move, and up or down.");
});

test("the change list names a reorder and a hide, each with a way back", async () => {
  const t = make();
  ok(await layout(t, { action: "move-item", block: 1, list: "/items", index: 0, direction: "down" }));
  ok(await save(t, "/blocks/2/hidden", true));
  const rows = (await state(t)).draft.changes ?? [];
  assert.ok(rows.some((row) => /Reordered/.test(row.text)));
  assert.ok(rows.some((row) => row.text === "Hid this part of the page: \u201cWhat happens next\u201d"));
});
