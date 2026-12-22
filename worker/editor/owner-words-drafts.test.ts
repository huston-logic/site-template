// Owner words through the draft route (Edit mode build 12, section 5.3): what a save refuses, and the names a change goes by.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditStateData } from "./edit-mode/drafts.ts";
import { seedSite } from "./test-support.ts";
import { makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const UNFIT = "Something in this change doesn't fit. Send this to Huston Logic.";
const page = {
  path: "/help",
  title: "Help",
  description: "Answers to the questions people ask most, and the steps we take, in plain words.",
  status: "live",
  blocks: [
    { type: "hero", content: { eyebrow: "Small shop", title: "Help", intro: "A short intro.", action: { label: "Book a visit", href: "/contact" } } },
    { type: "faq", content: { heading: "Questions", items: [{ question: "How much is it?", answer: "Ask us." }, { question: "How long does it take?", answer: "Two weeks." }] } },
  ],
};
const make = (): UploadsEditor => makeUploadsEditor({ github: seedSite({ "src/content/pages/help.json": JSON.stringify(page, null, 2) + "\n" }) });
const save = (t: UploadsEditor, pointer: string, value: unknown) => t.editor.editSave(owner, { page: "/help", pointer, value });
const state = async (t: UploadsEditor): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, "/help");
  assert.ok(result.data, result.text);
  return result.data;
};
const rows = async (t: UploadsEditor): Promise<string[]> => ((await state(t)).draft.changes ?? []).map((row) => row.text);
const refusal = async (t: UploadsEditor, pointer: string, value: unknown): Promise<string> => {
  const result = await save(t, pointer, value);
  assert.equal(result.isError, true, pointer);
  assert.deepEqual((result.data as { problems: string[] }).problems, [result.text]);
  return result.text;
};

test("words that are too long or missing are refused in the owner's words", async () => {
  const t = make();
  assert.equal(await refusal(t, "/blocks/0/content/title", "x".repeat(95)), "This headline is 95 letters. It fits 90.");
  assert.equal(await refusal(t, "/blocks/0/content/action/label", "x".repeat(41)), "This button is 41 letters. It fits 40.");
  assert.equal(await refusal(t, "/blocks/1/content/items/1/question", "x".repeat(141)), "This question is 141 letters. It fits 140.");
  assert.equal(await refusal(t, "/blocks/0/content/title", "  "), "This line can't be empty.");
  assert.equal((await state(t)).draft.count, 0);
});

test("any other refusal by the site's own checks is one plain line, and the log holds no words of the owner's", async () => {
  const t = make();
  const logged: string[] = [];
  const real = console.log;
  console.log = (...parts: unknown[]) => void logged.push(parts.map(String).join(" "));
  try {
    assert.equal(await refusal(t, "/blocks/0/content/title", "Secret <b>words</b>"), UNFIT);
    assert.equal(await refusal(t, "/blocks/0/content/action/href", "/nowhere"), UNFIT);
  } finally {
    console.log = real;
  }
  const refused = logged.filter((line) => line.includes("editor_draft_refused"));
  assert.equal(refused.length, 2);
  assert.doesNotMatch(logged.join("\n"), /Secret|nowhere/);
});

test("a too-long item of an ask is refused in the same words", async () => {
  const result = await make().editor.editApplyAsk(owner, "/help", [{ pointer: "/blocks/0/content/title", value: "x".repeat(95) }]);
  assert.equal(result.text, "This headline is 95 letters. It fits 90.");
});

test("the state gives each field its word beside the definition's label", async () => {
  const fields = (await state(make())).page?.blocks.flatMap((block) => block.fields) ?? [];
  const at = (label: string) => fields.find((field) => field.label === label);
  assert.equal(at("Small line above the headline")?.word, "Small heading");
  assert.equal(at("Button: button text")?.word, "Button");
  assert.deepEqual([at("Questions 2: Question")?.word, at("Questions 2: Question")?.row], ["Question", "Question 2"]);
});

test("change rows, Undo and Take back name a thing by its word", async () => {
  const t = make();
  await save(t, "/blocks/0/content/title", "Fresh bread daily");
  assert.equal((await state(t)).history.undo, "headline on Help");
  await save(t, "/blocks/1/content/items/1/question", "How long?");
  assert.equal((await state(t)).history.undo, "question 2 on Help");
  await save(t, "/blocks/1/content/items/1/answer", "A week.");
  await save(t, "/blocks/0/content/action/href", "/");
  assert.deepEqual(await rows(t), ["Button link: /", "Question 2, answer: A week.", "Question 2: How long?", "Headline: Fresh bread daily"]);
  await t.editor.editRevert(owner, { page: "/help", pointer: "/blocks/0/content/title" });
  assert.equal((await state(t)).history.undo, "took back headline on Help");
});

test("a photo's row says what changed about it: its description, the part it shows, or the photo", async () => {
  const photo = { src: "/images/a.jpg", alt: "The shop front" };
  const withPhoto = { ...page, blocks: [...page.blocks, { type: "gallery", content: { heading: "Work", photos: [{ image: photo, caption: "One" }, { image: { ...photo, alt: "The back room" } }] } }] };
  const t = makeUploadsEditor({ github: seedSite({ "src/content/pages/help.json": JSON.stringify(withPhoto, null, 2) + "\n", "public/images/a.jpg": "x" }) });
  const at = "/blocks/2/content/photos/0/image";
  assert.equal((await save(t, at, { ...photo, alt: "The shop front in the morning" })).isError, undefined);
  assert.deepEqual(await rows(t), ["Photo 1 description: The shop front in the morning"]);
  assert.equal((await save(t, at, { ...photo, focus: "top" })).isError, undefined);
  assert.deepEqual(await rows(t), ["Photo 1: shows another part"]);
  assert.equal(await refusal(t, at, { src: "/images/b.jpg", alt: "Another" }), "This photo can stay as it is, or be one from your uploads.");
});

test("list changes name the item and show its first words", async () => {
  const t = make();
  const list = (more: { action: string; index?: number; direction?: string }) => t.editor.layoutSave(owner, { page: "/help", block: 1, list: "/items", ...more } as Parameters<UploadsEditor["editor"]["layoutSave"]>[1]);
  await list({ action: "add-item" });
  assert.equal((await state(t)).history.undo, "added a question on Help");
  await list({ action: "move-item", index: 1, direction: "up" });
  assert.equal((await state(t)).history.undo, "moved question 2 up on Help");
  await list({ action: "remove-item", index: 0 });
  assert.equal((await state(t)).history.undo, "took out question 1 on Help");
  assert.deepEqual(await rows(t), ["Took out question 1: How much is it?", "Reordered the questions", "Added question: How long does it take?"]);
});

test("the everywhere places are named by their words", async () => {
  const t = make();
  await save(t, "/blocks/1/content/heading", "Two weeks.");
  const same = await t.editor.editSame(owner, { page: "/help", pointer: "/blocks/0/content/title", value: "Two weeks." });
  assert.deepEqual((same.data as { places: { label: string }[] }).places.map((place) => place.label), ["Headline", "Question 2, answer"]);
});
