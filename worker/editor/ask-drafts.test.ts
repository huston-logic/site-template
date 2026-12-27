import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditStateData } from "./edit-mode/drafts.ts";
import { makeTestEditor, seedSite } from "./test-support.ts";

const OWNER = { email: "owner@example.test" };
const TITLE = "/blocks/0/content/title";
const INTRO = "/blocks/0/content/intro";
const EYEBROW = "/blocks/0/content/eyebrow";

const stateOf = async (t: ReturnType<typeof makeTestEditor>): Promise<EditStateData> => {
  const state = await t.editor.editState(OWNER, "/");
  assert.ok(state.data);
  return state.data;
};
const valuesOf = (state: EditStateData): Record<string, unknown> => Object.fromEntries(state.draft.edits.map((edit) => [edit.pointer, edit.value]));

test("an ask saves every item together, remembers what it replaced and shows lastAsk in the state", async () => {
  const t = makeTestEditor();
  const applied = await t.editor.editApplyAsk(OWNER, "/", [
    { pointer: TITLE, value: "A shorter headline" },
    { pointer: INTRO, value: "Shorter intro." },
  ]);
  assert.equal(applied.isError, undefined);
  assert.deepEqual(applied.data, { count: 2, changed: [{ pointer: TITLE, label: "Headline" }, { pointer: INTRO, label: "Paragraph" }], where: "Home" });
  const state = await stateOf(t);
  assert.deepEqual(valuesOf(state), { [TITLE]: "A shorter headline", [INTRO]: "Shorter intro." });
  assert.deepEqual(state.draft.lastAsk, { count: 2 });
  assert.equal(state.draft.edits[0].before, "Things done well");
});

test("all or nothing: one bad item leaves the draft exactly as it was", async () => {
  const t = makeTestEditor();
  await t.editor.editSave(OWNER, { page: "/", pointer: EYEBROW, value: "Hello" });
  const before = await stateOf(t);
  for (const bad of [{ pointer: INTRO, value: "<b>html</b>" }, { pointer: INTRO, value: "x".repeat(2000) }, { pointer: INTRO, value: "Fill [[this]] in" }, { pointer: "/blocks/0/content/nope", value: "x" }, { pointer: INTRO, value: 5 }]) {
    const result = await t.editor.editApplyAsk(OWNER, "/", [{ pointer: TITLE, value: "Fine words" }, bad]);
    assert.equal(result.isError, true, JSON.stringify(bad));
    assert.ok(Array.isArray((result.data as { problems: string[] }).problems));
  }
  assert.deepEqual((await stateOf(t)).draft, before.draft);
});

test("drop puts back what the ask replaced, including an earlier tap edit", async () => {
  const t = makeTestEditor();
  await t.editor.editSave(OWNER, { page: "/", pointer: TITLE, value: "My own headline" });
  await t.editor.editApplyAsk(OWNER, "/", [{ pointer: TITLE, value: "The ask's headline" }, { pointer: INTRO, value: "The ask's intro" }]);
  assert.deepEqual(valuesOf(await stateOf(t)), { [TITLE]: "The ask's headline", [INTRO]: "The ask's intro" });
  const dropped = await t.editor.editDropAsk(OWNER);
  assert.deepEqual(dropped.data, { count: 1 });
  const state = await stateOf(t);
  assert.deepEqual(valuesOf(state), { [TITLE]: "My own headline" });
  assert.equal(state.draft.edits[0].before, "Things done well");
  assert.equal(state.draft.lastAsk, null);
  assert.equal((await t.editor.editDropAsk(OWNER)).isError, true, "nothing left to take back");
});

test("a tap edit or a revert on an ask's pointer takes it out of lastAsk; discard and publish clear it", async () => {
  const t = makeTestEditor();
  await t.editor.editApplyAsk(OWNER, "/", [{ pointer: TITLE, value: "One" }, { pointer: INTRO, value: "Two" }]);
  await t.editor.editSave(OWNER, { page: "/", pointer: TITLE, value: "Tapped" });
  assert.deepEqual((await stateOf(t)).draft.lastAsk, { count: 1 });
  await t.editor.editDropAsk(OWNER);
  assert.deepEqual(valuesOf(await stateOf(t)), { [TITLE]: "Tapped" }, "the tapped pointer was not put back");

  await t.editor.editApplyAsk(OWNER, "/", [{ pointer: INTRO, value: "Three" }]);
  await t.editor.editRevert(OWNER, { page: "/", pointer: INTRO });
  assert.equal((await stateOf(t)).draft.lastAsk, null);

  await t.editor.editApplyAsk(OWNER, "/", [{ pointer: INTRO, value: "Four" }]);
  await t.editor.editDiscard(OWNER);
  const discarded = await stateOf(t);
  assert.equal(discarded.draft.count, 0);
  assert.equal(discarded.draft.lastAsk, null);

  await t.editor.editApplyAsk(OWNER, "/", [{ pointer: INTRO, value: "Five" }]);
  const review = await t.editor.editReview(OWNER);
  const proposal = (review.data as { proposal: string }).proposal;
  const published = await t.editor.publish(proposal, "ok", OWNER);
  await t.editor.editPublished(OWNER, proposal, (published.data as { change: number }).change);
  assert.equal((await stateOf(t)).draft.lastAsk, null);
});

test("words already on the page change nothing and leave no lastAsk", async () => {
  const t = makeTestEditor();
  const same = await t.editor.editApplyAsk(OWNER, "/", [{ pointer: TITLE, value: "Things done well" }]);
  assert.deepEqual(same.data, { count: 0, changed: [] });
  assert.equal((await stateOf(t)).draft.lastAsk, null);
});

test("a photo description changes only the alt text, and a photo swap is refused", async () => {
  const about = {
    path: "/about",
    title: "About",
    description: "About the shop.",
    status: "live",
    blocks: [{ type: "hero", content: { title: "About us" } }, { type: "photo-text", content: { image: { src: "/images/team.png", alt: "The whole team outside the shop" }, heading: "Who we are", paragraphs: [{ text: "We have been here a while." }] } }],
  };
  const t = makeTestEditor({ github: seedSite({ "src/content/pages/about.json": JSON.stringify(about, null, 2) + "\n" }) });
  const pointer = "/blocks/1/content/image";
  const swap = await t.editor.editApplyAsk(OWNER, "/about", [{ pointer, value: { src: "/images/other.png", alt: "x" } }]);
  assert.equal(swap.isError, true);
  const done = await t.editor.editApplyAsk(OWNER, "/about", [{ pointer, value: { src: "/images/team.png", alt: "The team on the steps" } }]);
  assert.equal(done.isError, undefined, done.text);
  const state = (await t.editor.editState(OWNER, "/about")).data;
  assert.deepEqual(state?.draft.edits[0].value, { src: "/images/team.png", alt: "The team on the steps" });
});
