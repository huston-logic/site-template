// What a conversation needs of the draft: the newest ask's change can be taken back and another made in one step, and the draft remembers which
// ask changed it, whatever becomes of the answer.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CANT } from "../../src/edit-mode/limits.ts";
import type { EditStateData } from "./edit-mode/drafts.ts";
import { idOf, marksOf, OWNER, runCalls } from "./steps-test-support.ts";
import { makeTestEditor, type TestEditor } from "./test-support.ts";

const TITLE = "/blocks/0/content/title";
const INTRO = "/blocks/0/content/intro";
const editsOf = async (t: TestEditor): Promise<Record<string, unknown>> => Object.fromEntries(((await t.editor.editState(OWNER, "/")).data as EditStateData).draft.edits.map((edit) => [edit.pointer, edit.value]));
const words = (pointer: string, text: string) => (map: Parameters<Parameters<typeof runCalls>[1]>[0]): [string, Record<string, unknown>][] => [["change_text", { changes: [{ field: idOf(map.fields, (ref) => ref.pointer === pointer && ref.target === "/"), text }] }]];

test("no, the other one: the last change is taken back and the new one made, as one step that lands at once", async () => {
  const t = makeTestEditor();
  const first = await runCalls(t, words(TITLE, "Wrong place"));
  assert.ok(first.step);
  const second = await runCalls(t, (map) => [...words(INTRO, "The right place.")(map), ["take_back", {}]], { last: { step: first.step, says: "The headline: “Wrong place”" } });
  assert.deepEqual(second.lines[0], "Take back the last change: The headline: “Wrong place”", "it stands first");
  assert.equal(second.back, false, "one change beside it lands at once");
  assert.equal(second.run.count, 2);
  assert.deepEqual(second.left, []);
  assert.deepEqual(await editsOf(t), { [INTRO]: "The right place." });
  await t.editor.editHistory(OWNER, "undo");
  assert.deepEqual(await editsOf(t), { [TITLE]: "Wrong place" }, "one Undo goes back to the change that was taken back");
});

test("words that stood there before the last change can be asked for again", async () => {
  const t = makeTestEditor();
  const first = await runCalls(t, words(TITLE, "New words"));
  const second = await runCalls(t, (map) => [["take_back", {}], ...words(TITLE, "New words")(map)], { last: { step: String(first.step), says: "" } });
  assert.equal(second.run.already, 0);
  assert.deepEqual(await editsOf(t), { [TITLE]: "New words" });
});

test("only taking it back lands at once; with another change since, it is refused with the reason and the rest is made", async () => {
  const t = makeTestEditor();
  const first = await runCalls(t, words(TITLE, "Wrong"));
  const last = { step: String(first.step), says: "" };
  const back = await runCalls(t, () => [["take_back", {}]], { last });
  assert.equal(back.back, false);
  assert.deepEqual(await editsOf(t), {});
  const again = await runCalls(t, words(TITLE, "Once more"));
  await t.editor.editSave(OWNER, { page: "/", pointer: INTRO, value: "By hand." });
  const late = await runCalls(t, (map) => [["take_back", {}], ...words(TITLE, "Third")(map)], { last: { step: String(again.step), says: "" } });
  assert.equal(late.run.count, 1);
  assert.equal(late.left.length, 1);
  assert.deepEqual(late.left[0], { what: CANT.back, button: { label: "See your changes", go: "changes" } });
  assert.deepEqual(await editsOf(t), { [INTRO]: "By hand.", [TITLE]: "Third" });
});

test("a new section that went with the change is gone for the steps after it, and they say so", async () => {
  const t = makeTestEditor();
  const first = await runCalls(t, (map) => {
    const choice = map.choices.find((entry) => entry.type === "prose");
    assert.ok(choice);
    return [["add_section", { design: `${choice.type}/${choice.variant}`, after: 1, words: [{ name: "heading", text: "A new part" }, { name: "paragraphs/1/text", text: "With words." }] }]];
  });
  assert.equal(first.run.count, 1, JSON.stringify(first.left));
  const after = await runCalls(t, () => [["take_back", {}], ["section", { section: 2, do: "hide" }]], { last: { step: String(first.step), says: "" } });
  assert.equal(after.run.count, 1);
  assert.match(after.left[0].what, /^Hide “A new part” \(/);
});

test("the draft remembers the ask that changed it: past Undo and publishing, not past Discard", async () => {
  const t = makeTestEditor();
  assert.deepEqual(await marksOf(t), { last: null, steps: [], published: null });
  const first = await runCalls(t, words(TITLE, "Asked for"));
  const marks = await marksOf(t);
  assert.deepEqual(marks.last, { id: marks.last?.id, said: marks.last?.said, did: marks.last?.did, step: first.step, count: 1 });
  assert.deepEqual(marks.steps, [first.step]);
  await t.editor.editHistory(OWNER, "undo");
  assert.deepEqual(await marksOf(t), { last: marks.last, steps: [], published: null });
  await t.editor.editHistory(OWNER, "redo");
  const review = await t.editor.editReview(OWNER);
  assert.ok(review.data && "proposal" in review.data);
  await t.editor.publish(review.data.proposal, "Yes", OWNER);
  await t.editor.editPublished(OWNER, review.data.proposal, 1);
  const after = await marksOf(t);
  assert.deepEqual(after.last, marks.last);
  assert.ok(String(after.published) >= String(first.step));
  await t.editor.editDiscard(OWNER);
  assert.equal((await marksOf(t)).last, null);
});

test("an ask that lands nothing has no step and leaves the last mark as it is", async () => {
  const t = makeTestEditor();
  await runCalls(t, words(TITLE, "Asked for"));
  const before = await marksOf(t);
  const none = await runCalls(t, () => []);
  assert.equal(none.step, null);
  assert.deepEqual(await marksOf(t), before);
});

test("a part another page can do says which page, in the first call only", async () => {
  const { askTools, inputOf } = await import("./edit-mode/ask/tools.ts");
  const offer = { menu: true, style: true, files: true, catalog: false };
  assert.deepEqual(inputOf(askTools(offer), "leave_out", { what: "Change the team photo." }), { what: "Change the team photo.", name: "", kind: "person", page: "", instead: "" });
  assert.deepEqual(inputOf(askTools(offer), "leave_out", { what: "Change it.", kind: "person", page: "/about", instead: "" }), { what: "Change it.", name: "", kind: "person", page: "/about", instead: "" });
  assert.deepEqual(inputOf(askTools(offer, true), "leave_out", { what: "Change it.", page: "/about" }), { what: "Change it.", name: "", kind: "person" });
  assert.equal(inputOf(askTools(offer, true), "take_back", {}), undefined);
});
