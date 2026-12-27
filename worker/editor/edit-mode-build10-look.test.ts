import assert from "node:assert/strict";
import { test } from "node:test";
import { operationsFor, type EditStateData } from "./edit-mode/drafts.ts";
import { seedSite } from "./test-support.ts";
import { makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const page = (value: object) => JSON.stringify(value, null, 2) + "\n";
const about = page({
  path: "/about",
  title: "About",
  description: "About the shop, who works in it and what we make there every week.",
  status: "live",
  menu: { label: "About", order: 5, places: ["header"] },
  blocks: [
    { type: "hero", content: { title: "About us", eyebrow: "Our story" } },
    { type: "photo-text", content: { image: { src: "/images/team.png", alt: "The whole team outside the shop" }, heading: "Who we are", paragraphs: [{ text: "We have been here a while." }], action: { label: "Get in touch", href: "/contact" } } },
    { type: "closing-cta", content: { heading: "Ready?", action: { label: "Start now", href: "/contact", style: "link" } } },
  ],
});
const make = (): UploadsEditor => makeUploadsEditor({ github: seedSite({ "src/content/pages/about.json": about }), config: {} });
const save = (t: UploadsEditor, pointer: string, value: unknown) => t.editor.editSave(owner, { page: "/about", pointer, value });
const state = async (t: UploadsEditor): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, "/about");
  assert.ok(result.data, result.text);
  return result.data;
};

test("a button's look is one of the site's looks, saved with the existing set, and the empty value takes it out again", async () => {
  const t = make();
  const none = await save(t, "/blocks/1/content/action/style", "link");
  assert.equal(none.isError, undefined, none.text);
  const s = await state(t);
  assert.deepEqual(s.draft.edits[0], { page: "/about", pointer: "/blocks/1/content/action/style", value: "link", before: "", label: s.draft.edits[0].label });
  assert.match(s.draft.edits[0].label, /^Button look$/);
  assert.deepEqual(operationsFor({ edits: s.draft.edits, layouts: {}, pages: {} }), [{ op: "set", page: "/about", pointer: "/blocks/1/content/action/style", value: "link" }]);
  // Back to what the block draws by itself: the edit goes away.
  const gone = await save(t, "/blocks/1/content/action/style", "");
  assert.equal(gone.isError, undefined, gone.text + JSON.stringify(gone.data));
  assert.equal((await state(t)).draft.count, 0);
});

test("a look the site does not have, a non-button pointer and a look on text that is not a button are refused", async () => {
  const t = make();
  const bad = await save(t, "/blocks/1/content/action/style", "neon");
  assert.equal(bad.isError, true);
  assert.match(((bad.data as { problems: string[] }).problems)[0], /button looks/);
  for (const pointer of ["/blocks/1/content/heading/style", "/blocks/0/content/title/style", "/blocks/9/content/action/style"]) {
    assert.equal((await save(t, pointer, "link")).isError, true, pointer);
  }
  assert.equal((await save(t, "/blocks/1/content/action/style", 4)).isError, true);
});

test("a look already in the page file is the starting value, so choosing it again is no change", async () => {
  const t = make();
  assert.equal((await save(t, "/blocks/2/content/action/style", "link")).isError, undefined);
  assert.equal((await state(t)).draft.count, 0);
  assert.equal((await save(t, "/blocks/2/content/action/style", "button")).isError, undefined);
  const s = await state(t);
  assert.equal(s.draft.edits[0].before, "link");
  assert.equal(s.draft.edits[0].value, "button");
});

test("a block's text offers its Format marks; a button's label offers none", async () => {
  const t = make();
  const fields = (await state(t)).page?.blocks.flatMap((b) => b.fields) ?? [];
  const heading = fields.find((f) => f.pointer === "/heading" && f.label.includes("Heading"));
  assert.deepEqual((heading as { format?: string[] } | undefined)?.format, ["bold", "accent"]);
  const label = fields.find((f) => f.pointer === "/action/label");
  assert.equal((label as { format?: string[] } | undefined)?.format, undefined);
});

test("Everywhere for a look: only buttons that store the same look match, and the group saves them all", async () => {
  const t = make();
  const at = { page: "/about", pointer: "/blocks/2/content/action/style" };
  const found = await t.editor.editSame(owner, { value: "link", ...at });
  assert.deepEqual((found.data as { places: unknown[] }).places, []);
  await save(t, "/blocks/1/content/action/style", "link");
  const now = await t.editor.editSame(owner, { value: "link", ...at });
  const places = (now.data as { places: { pointer: string }[] }).places;
  assert.deepEqual(places.map((p) => p.pointer), ["/blocks/1/content/action/style"]);
  // A button with no stored look never matches, whatever the block draws by default.
  assert.deepEqual(((await t.editor.editSame(owner, { value: "button", ...at })).data as { places: unknown[] }).places, []);
  const saved = await t.editor.editSaveGroup(owner, { targets: [at, ...places.map((p) => ({ page: "/about", pointer: p.pointer }))], value: "button", was: "link" });
  assert.equal(saved.isError, undefined, saved.text);
  const s = await state(t);
  assert.deepEqual(s.draft.edits.map((e) => [e.pointer, e.value]).sort(), [["/blocks/1/content/action/style", "button"], ["/blocks/2/content/action/style", "button"]]);
});
