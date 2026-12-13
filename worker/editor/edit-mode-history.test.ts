// Edit mode, build 9 (F1 and F2): Undo and Redo for unpublished changes, and the change list. The browser side is tests/a11y.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_UPLOADS } from "../config.ts";
import type { EditReviewData, EditStateData, HistoryData, LayoutSaveData } from "./edit-mode/drafts.ts";
import { HISTORY_CAP } from "./edit-mode/history.ts";
import { ownerKey } from "./owner-id.ts";
import { seedSite } from "./test-support.ts";
import { makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const page = (value: object) => JSON.stringify(value, null, 2) + "\n";
const help = page({
  path: "/help",
  title: "Help",
  description: "Answers to the questions people ask the most, and what happens after you get in touch.",
  status: "live",
  menu: { label: "Help", order: 5, places: ["header"] },
  blocks: [
    { type: "hero", content: { title: "Help", eyebrow: "Answers" } },
    { type: "faq", content: { heading: "Questions", items: [1, 2, 3].map((n) => ({ question: `Question ${n}?`, answer: `Answer ${n}.` })) } },
    { type: "steps", content: { heading: "What happens next", steps: [1, 2, 3].map((n) => ({ lead: `Step ${n}.`, body: `Do the ${n} thing.` })) } },
  ],
});
const make = (): UploadsEditor => makeUploadsEditor({ github: seedSite({ "src/content/pages/help.json": help }), config: { uploads: { ...DEFAULT_UPLOADS, enabled: true } } });
const save = (t: UploadsEditor, pointer: string, value: unknown) => t.editor.editSave(owner, { page: "/help", pointer, value });
const layout = (t: UploadsEditor, body: Record<string, unknown>) => t.editor.layoutSave(owner, { page: "/help", ...body } as Parameters<UploadsEditor["editor"]["layoutSave"]>[1]);
const state = async (t: UploadsEditor, path = "/help"): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, path);
  assert.ok(result.data, result.text);
  return result.data;
};
const ok = (result: { isError?: boolean; text: string }): void => assert.equal(result.isError, undefined, result.text);
const undo = (t: UploadsEditor) => t.editor.editHistory(owner, "undo");
const redo = (t: UploadsEditor) => t.editor.editHistory(owner, "redo");
const TITLE = "/blocks/0/content/title";

test("every draft-changing call pushes one step with a plain label and clears redo", async () => {
  const t = make();
  assert.deepEqual((await state(t)).history, { undo: null, redo: null });
  ok(await save(t, TITLE, "Help, plainly"));
  assert.deepEqual((await state(t)).history, { undo: "headline on Help", redo: null });
  ok(await layout(t, { action: "add", after: "0", type: "prose" }));
  const added = (await state(t)).history.undo ?? "";
  assert.match(added, /^added .+ on Help$/);
  ok(await layout(t, { action: "move", block: "2", direction: "up" }));
  assert.match((await state(t)).history.undo ?? "", /^moved .+ up$/);
  ok(await layout(t, { action: "remove-item", block: 1, list: "/items", index: 0 }));
  assert.match((await state(t)).history.undo ?? "", /^took out .+ from .+ on Help$/);
  ok(await t.editor.pageSave(owner, { name: "Pricing", title: "Pricing", description: "What the work costs and what you get for it, in plain words and numbers.", menu: true }));
  assert.equal((await state(t)).history.undo, "new page Pricing");
  ok(await t.editor.pageDrop(owner, "/pricing"));
  assert.equal((await state(t)).history.undo, "dropped new page Pricing");
  ok(await t.editor.editRevert(owner, { page: "/help", pointer: TITLE }));
  assert.equal((await state(t)).history.undo, "took back headline on Help");
  const key = `editdraft:${await ownerKey(OWNER)}`;
  const draft = JSON.parse(t.kv.store.get(key)?.value ?? "{}") as { history: { undo: unknown[]; redo: unknown[] } };
  assert.equal(draft.history.undo.length, 7);
  assert.equal(draft.history.redo.length, 0);
});

test("a call that changes nothing, or is refused, pushes no step", async () => {
  const t = make();
  ok(await save(t, TITLE, "Help"));
  assert.equal(t.kv.store.size, 0, "the same words as the page: no edit, no draft");
  const refused = await save(t, TITLE, "x".repeat(400));
  assert.equal(refused.isError, true);
  assert.deepEqual((await state(t)).history, { undo: null, redo: null });
  assert.equal((await undo(t)).isError, true);
});

test("undo restores the draft exactly and redo brings it back, in order", async () => {
  const t = make();
  ok(await save(t, TITLE, "First"));
  ok(await save(t, "/blocks/0/content/eyebrow", "Second"));
  ok(await layout(t, { action: "remove", block: "2" }));
  const full = await state(t);
  assert.equal(full.draft.count, 3);

  const first = await undo(t);
  ok(first);
  assert.equal((first.data as HistoryData).count, 2);
  assert.match((first.data as HistoryData).label, /^removed .+ from Help$/);
  let s = await state(t);
  assert.equal(s.draft.count, 2);
  assert.deepEqual(s.history, { undo: "small line above the headline on Help", redo: first.data ? (first.data as HistoryData).label : null });
  assert.equal(s.layout?.entries.some((entry) => entry.removed), false);

  ok(await undo(t));
  ok(await undo(t));
  s = await state(t);
  assert.equal(s.draft.count, 0);
  assert.equal(s.draft.edits.length, 0);
  assert.equal(s.history.undo, null);
  assert.ok(s.history.redo);
  assert.equal((await undo(t)).isError, true);

  ok(await redo(t));
  ok(await redo(t));
  ok(await redo(t));
  s = await state(t);
  assert.deepEqual(s.draft, full.draft);
  assert.equal(s.history.redo, null);
  assert.equal((await redo(t)).isError, true);
});

test("a new change after an undo clears redo", async () => {
  const t = make();
  ok(await save(t, TITLE, "First"));
  ok(await save(t, TITLE, "Second"));
  ok(await undo(t));
  assert.equal((await state(t)).history.redo, "headline on Help");
  ok(await save(t, "/blocks/0/content/eyebrow", "Other"));
  assert.equal((await state(t)).history.redo, null);
  assert.equal((await redo(t)).isError, true);
});

test("a look, a brand change and the business facts are steps too, in their own words", async () => {
  const t = make();
  ok(await t.editor.editSave(owner, { page: "settings:brand", pointer: "/colors/brand", value: "#1f6b3a" }));
  assert.equal((await state(t)).history.undo, "your brand color");
  ok(await t.editor.editSave(owner, { page: "settings:business", pointer: "/phone", value: "555 0100" }));
  assert.equal((await state(t)).history.undo, "your business facts");
  ok(await undo(t));
  ok(await undo(t));
  assert.equal((await state(t)).draft.count, 0);
});

test("an ask is one step, whatever it changes, labelled with its first words", async () => {
  const t = make();
  const result = await t.editor.editApplyAsk(
    owner,
    "/help",
    [
      { pointer: TITLE, value: "Friendly help" },
      { pointer: "/blocks/0/content/eyebrow", value: "Ask us anything" },
    ],
    { label: "your ask: make Help friendlier" },
  );
  ok(result);
  const s = await state(t);
  assert.equal(s.draft.count, 2);
  assert.equal(s.history.undo, "your ask: make Help friendlier");
  ok(await undo(t));
  const after = await state(t);
  assert.equal(after.draft.count, 0, "both changes go in one undo");
  assert.equal(after.draft.lastAsk, null);
  ok(await redo(t));
  const again = await state(t);
  assert.equal(again.draft.count, 2);
  assert.equal(again.draft.lastAsk?.count, 2, "Drop last ask still has its record after a redo");
});

test("Drop last ask and a look's take-back still work, and are steps that can be undone", async () => {
  const t = make();
  ok(await save(t, "/blocks/0/content/eyebrow", "By hand"));
  ok(await t.editor.editApplyAsk(owner, "/help", [{ pointer: TITLE, value: "Asked" }]));
  assert.equal((await state(t)).draft.count, 2);
  ok(await t.editor.editDropAsk(owner));
  assert.equal((await state(t)).draft.count, 1);
  assert.equal((await state(t)).history.undo, "dropped your last ask");
  ok(await undo(t));
  assert.equal((await state(t)).draft.count, 2);
});

test("history keeps at most 40 steps each way; the oldest drops", async () => {
  const t = make();
  for (let i = 1; i <= HISTORY_CAP + 5; i++) ok(await save(t, TITLE, `Headline ${i}`));
  const key = `editdraft:${await ownerKey(OWNER)}`;
  const stored = JSON.parse(t.kv.store.get(key)?.value ?? "{}") as { history: { undo: { snapshot: { edits: { value: string }[] } }[]; redo: unknown[] } };
  assert.equal(stored.history.undo.length, HISTORY_CAP);
  for (let i = 0; i < HISTORY_CAP; i++) ok(await undo(t));
  assert.equal((await undo(t)).isError, true);
  assert.equal((await state(t)).history.redo !== null, true);
  const redone = JSON.parse(t.kv.store.get(key)?.value ?? "{}") as { history: { redo: unknown[] } };
  assert.equal(redone.history.redo.length, HISTORY_CAP);
});

test("publishing and Discard (all) clear the history", async () => {
  const t = make();
  ok(await save(t, TITLE, "One"));
  ok(await save(t, "/blocks/0/content/eyebrow", "Two"));
  ok(await undo(t));
  assert.ok((await state(t)).history.redo);
  ok(await t.editor.editDiscard(owner));
  assert.deepEqual((await state(t)).history, { undo: null, redo: null });
  assert.equal(t.kv.store.size, 0);

  ok(await save(t, TITLE, "Three"));
  const review = await t.editor.editReview(owner);
  ok(review);
  const data = review.data as EditReviewData;
  const published = await t.editor.publish(data.proposal, "test", owner);
  ok(published);
  await t.editor.editPublished(owner, data.proposal, 1);
  assert.deepEqual((await state(t)).history, { undo: null, redo: null });
});

test("a step is refused, and the history cleared, when the page moved on under it", async () => {
  const t = make();
  ok(await save(t, TITLE, "Mine"));
  ok(await save(t, "/blocks/0/content/eyebrow", "Mine too"));
  // The page changes on main (another device, or a chat change) while the draft waits.
  t.github.commitToMain({ "src/content/pages/help.json": help.replace('"title": "Help",\n        "eyebrow"', '"title": "Changed elsewhere",\n        "eyebrow"') });
  const refused = await undo(t);
  assert.equal(refused.isError, true);
  assert.equal(refused.text, "That step can't be undone now: the page changed since.");
  assert.deepEqual((await state(t)).history, { undo: null, redo: null });
});

test("the change list: newest first, plain words, the page, and a take-back request per row that works", async () => {
  const t = make();
  ok(await save(t, TITLE, "Fresh help"));
  ok(await layout(t, { action: "add", after: "0", type: "prose" }));
  ok(await layout(t, { action: "remove", block: "2" }));
  ok(await layout(t, { action: "add-item", block: 1, list: "/items" }));
  ok(await t.editor.pageSave(owner, { name: "Pricing", title: "Pricing", description: "What the work costs and what you get for it, in plain words and numbers.", menu: false }));
  const s = await state(t);
  const rows = s.draft.changes ?? [];
  assert.equal(rows.length, s.draft.count);
  assert.equal(rows[0].text, "New page: Pricing", "the newest first");
  assert.equal(rows.at(-1)?.text, "Headline: Fresh help");
  assert.equal(rows.at(-1)?.where, "Help");
  assert.equal(rows.at(-1)?.href, "/help");
  assert.equal(rows.at(-1)?.target, TITLE);
  assert.ok(rows.every((row) => row.back !== null), "every row can be taken back");
  assert.match(rows.map((row) => row.text).join("|"), /Removed section: /);

  // Take back each row through the route it names; each is one step and the count goes down one at a time.
  let left = s.draft.count;
  for (const row of rows) {
    const back = row.back;
    assert.ok(back);
    const result =
      back.route === "revert"
        ? await t.editor.editRevert(owner, back.body as { page: string; pointer: string })
        : back.route === "page/drop"
          ? await t.editor.pageDrop(owner, back.body.path)
          : await t.editor.layoutSave(owner, back.body as Parameters<UploadsEditor["editor"]["layoutSave"]>[1]);
    ok(result);
    left -= 1;
    assert.equal((await state(t)).draft.count, left, row.text);
  }
  assert.equal(left, 0);
  assert.equal((await state(t)).draft.changes?.length, 0);
  // Each take-back was a step; undoing them all restores the first state.
  for (let i = 0; i < rows.length; i++) ok(await undo(t));
  assert.equal((await state(t)).draft.count, s.draft.count);
});

test("a moved section's row puts it back where it was", async () => {
  const t = make();
  ok(await layout(t, { action: "move", block: "2", direction: "up" }));
  const rows = (await state(t)).draft.changes ?? [];
  const moved = rows.find((row) => row.text.startsWith("Moved section"));
  assert.ok(moved?.back);
  ok(await layout(t, moved.back.body));
  assert.equal((await state(t)).draft.count, 0);
});

test("the history route's answer carries the new labels, and layoutSave data is unchanged for the browser", async () => {
  const t = make();
  const saved = await layout(t, { action: "add", after: "0", type: "prose" });
  ok(saved);
  assert.ok((saved.data as LayoutSaveData).layout);
  const done = await undo(t);
  assert.deepEqual((done.data as HistoryData).history, { undo: null, redo: (done.data as HistoryData).label });
});
