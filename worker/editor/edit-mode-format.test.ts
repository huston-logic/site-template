import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditSaveData, EditStateData } from "./edit-mode/drafts.ts";
import { seedSite } from "./test-support.ts";
import { makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const file = (value: object) => JSON.stringify(value, null, 2) + "\n";
const LIST_TEXT = "We make:\n- sourdough on Fridays\n- rye on Saturdays\n\nAsk at the *counter*.";
const notes = file({
  path: "/notes",
  title: "Notes",
  description: "Notes from the shop.",
  status: "live",
  blocks: [
    { type: "hero", content: { title: "Notes" } },
    { type: "prose", content: { heading: "Bread", paragraphs: [{ text: LIST_TEXT }] } },
    { type: "price-list", content: { heading: "Prices", items: [{ name: "Loaf", price: "$6" }] } },
  ],
});
const PARA = "/blocks/1/content/paragraphs/0/text";
const HEADING = "/blocks/1/content/heading";

const site = (extra: Record<string, string> = {}): UploadsEditor => makeUploadsEditor({ github: seedSite({ "src/content/pages/notes.json": notes, ...extra }) });
const save = (t: UploadsEditor, pointer: string, value: unknown, page = "/notes") => t.editor.editSave(owner, { page, pointer, value });
const state = async (t: UploadsEditor): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, "/notes");
  assert.ok(result.data, result.text);
  return result.data;
};
const saved = async (t: UploadsEditor, pointer: string): Promise<unknown> => (await state(t)).draft.edits.find((edit) => edit.pointer === pointer)?.value;
const problems = (result: { data: unknown }): string[] => (result.data as { problems: string[] }).problems;

test("a changed word keeps the list, the new lines and the empty line of a long text", async () => {
  const t = site();
  const changed = LIST_TEXT.replace("rye", "spelt");
  const result = await save(t, PARA, changed);
  assert.equal(result.isError, undefined, result.text);
  assert.equal(await saved(t, PARA), changed);
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, undefined, review.text);
});

test("a long text is tidied line by line, and a line of words never takes a new line", async () => {
  const t = site();
  await save(t, PARA, "  One   line \n-  two  \n\n\n\nthree  ");
  assert.equal(await saved(t, PARA), "One line\n- two\n\nthree");
  await save(t, HEADING, "Good\nbread");
  assert.equal(await saved(t, HEADING), "Good bread");
});

test("a mark a field does not allow is refused in the owner's words", async () => {
  const t = site();
  for (const [pointer, value, says] of [
    [HEADING, "*Bread*", "This line can't hold italic words. Use plain words here."],
    [HEADING, "[Bread](/about)", "This line can't hold a link. Use plain words here."],
    ["/blocks/2/content/items/0/name", "**Loaf**", "This line can't hold bold words. Use plain words here."],
  ] as const) {
    const result = await save(t, pointer, value);
    assert.equal(result.isError, true, value);
    assert.deepEqual(problems(result), [says]);
  }
});

test("a link's address in words is judged: a script, data or protocol-relative address never gets in", async () => {
  const t = site();
  for (const href of ["javascript:alert(1)", "data:text/html,x", "//evil.example", "http://plain.example"]) {
    const result = await save(t, PARA, `See [this](${href}).`);
    assert.equal(result.isError, true, href);
    assert.match(problems(result)[0] ?? "", /^That link can't be used/);
  }
  assert.equal(await saved(t, PARA), undefined);
  const good = await save(t, PARA, "See [our hours](/notes) or [the map](https://maps.example/a).");
  assert.equal(good.isError, undefined, good.text);
});

test("a limit counts the words a visitor reads, not the marks or a link's address", async () => {
  const t = site();
  const words = "a".repeat(880);
  const result = await save(t, PARA, `**${words}** [the whole menu](https://example.com/${"b".repeat(200)})`);
  assert.equal(result.isError, undefined, result.text);
  const long = await save(t, PARA, `**${"a".repeat(901)}**`);
  assert.equal(long.isError, true);
  assert.match(problems(long)[0] ?? "", /901/);
});

test("a long text's words that are saved again unchanged are not judged or changed", async () => {
  const t = site();
  const result = await save(t, PARA, LIST_TEXT);
  assert.equal((result.data as EditSaveData).count, 0);
});

test("the state answer names the marks each field allows", async () => {
  const s = await state(site());
  const block = s.page?.blocks.find((b) => b.type === "prose");
  const field = (pointer: string) => block?.fields.find((f) => f.pointer === pointer);
  assert.deepEqual((field("/paragraphs/0/text") as { format?: string[] }).format, ["bold", "italic", "link", "list", "newline"]);
  assert.deepEqual((field("/heading") as { format?: string[] }).format, ["bold", "accent"]);
});

test("a quote and a bio take bold and italic; a name and a title take no row", async () => {
  const quote = file({ quote: "Good bread.", name: "Sam Lee", status: "live", order: 1 });
  const t = site({ "src/content/collections/testimonials/sam.json": quote, "src/content/pages/quotes.json": file({ path: "/quotes", title: "Quotes", description: "What people say about us here.", status: "live", blocks: [{ type: "hero", content: { title: "Quotes" } }, { type: "testimonials", content: { heading: "Said" } }] }) });
  const result = await t.editor.editState(owner, "/quotes", ["item:testimonials/sam"]);
  const docs = (result.data as EditStateData).docs ?? [];
  const fields: { pointer: string; format?: readonly string[] }[] = docs.find((doc) => doc.key === "item:testimonials/sam")?.fields ?? [];
  assert.deepEqual(fields.find((f) => f.pointer === "/quote")?.format, ["bold", "italic"]);
  assert.equal("format" in (fields.find((f) => f.pointer === "/name") as object), false);
});

test("a link in words to a part being taken out names the page that links to it", async () => {
  const linking = file({ path: "/links", title: "Links", description: "A page that links to a part.", status: "live", blocks: [{ type: "hero", content: { title: "Links" } }, { type: "prose", content: { heading: "See", paragraphs: [{ text: "See [prices](/notes#prices) today." }] } }] });
  const anchored = file({ ...JSON.parse(notes), blocks: JSON.parse(notes).blocks.map((b: { type: string }) => (b.type === "price-list" ? { ...b, anchor: "prices" } : b)) });
  const t = makeUploadsEditor({ github: seedSite({ "src/content/pages/notes.json": anchored, "src/content/pages/links.json": linking }) });
  const result = await t.editor.layoutSave(owner, { page: "/notes", action: "remove", block: "2" });
  assert.equal(result.isError, true, result.text);
  assert.match(problems(result)[0] ?? "", /\u201cLinks\u201d leading nowhere/);
});

test("a link whose words do not say where it goes is refused in the owner's words", async () => {
  const result = await save(site(), PARA, "[click here](/notes)");
  assert.equal(result.isError, true);
  assert.match(problems(result)[0] ?? "", /^The link "click here" does not say where the link goes\./);
});
