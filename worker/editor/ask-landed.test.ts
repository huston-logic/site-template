// What each step of an ask leaves for the conversation (design 2026-12-29, section 2): one line with the words before and after, and what it touched
// or made by the name it has now, so the next message can say "it".
import assert from "node:assert/strict";
import { test } from "node:test";
import { runCalls } from "./steps-test-support.ts";
import { makeTestEditor, seedSite, type TestEditor } from "./test-support.ts";

const STEPS = { type: "steps", content: { heading: "How it works", steps: [{ lead: "Call", body: "We talk." }, { lead: "Plan", body: "We draw." }] } };
const page = JSON.stringify({ path: "/", title: "The Corner Bakery, fresh bread daily", description: "Fresh bread every morning in Springfield, baked by two people who love it.", status: "live", blocks: [{ type: "hero", content: { title: "Fresh bread" } }, STEPS] });
const site = (): TestEditor => makeTestEditor({ github: seedSite({ "src/content/pages/home.json": page }) });
const idOf = <T>(all: Map<string, T>, is: (entry: T) => boolean): string => [...all].find(([, entry]) => is(entry))?.[0] ?? "";

test("words carry both versions, and a photo or an item its own name", async () => {
  const { run } = await runCalls(site(), (map) => [["change_text", { changes: [{ field: idOf(map.fields, (field) => field.now === "How it works"), text: "Three easy steps" }, { field: idOf(map.fields, (field) => field.now === "Call"), text: "Ring us" }] }]]);
  assert.equal(run.landed.length, 2);
  assert.equal(run.landed[0].line, "Section heading: “How it works” → “Three easy steps”");
  assert.equal(run.changed[0].label, "Section heading");
  assert.deepEqual(run.landed[0].about, [{ kind: "field", page: "/", pointer: "/blocks/1/content/heading", was: { type: "", says: "Three easy steps" } }]);
  assert.match(run.landed[1].line, /“Call” → “Ring us”$/);
});

test("only the heading at the top of a page is its headline, so \"put the headline back\" fits one thing", async () => {
  const { run } = await runCalls(site(), (map) => [["change_text", { changes: [{ field: idOf(map.fields, (field) => field.pointer === "/blocks/0/content/title"), text: "Bread" }] }]]);
  assert.match(run.landed[0].line, /^Headline: “.*” → “Bread”$/);
});

test("Undo and the list of changes call it by the same name as the ask box", async () => {
  const t = site();
  for (const [pointer, value, undo] of [["/blocks/0/content/title", "Bread", "headline on Home"], ["/blocks/1/content/heading", "Three easy steps", "section heading on Home"]]) {
    t.kv.resetRequest();
    assert.ok(!(await t.editor.editSave({ email: "owner@example.test" }, { page: "/", pointer, value })).isError);
    const { data } = await t.editor.editState({ email: "owner@example.test" }, "/");
    assert.equal(data?.history.undo, undo);
    assert.ok(data?.draft.changes?.some((row) => row.text.startsWith(undo.startsWith("section") ? "Section heading: " : "Headline: ")), JSON.stringify(data?.draft.changes));
  }
});

test("a copy of a part is what the next message means, and then the part it came from", async () => {
  const t = site();
  const { run } = await runCalls(t, () => [["section", { section: 2, do: "duplicate" }]]);
  const [{ about }] = run.landed;
  assert.equal(about.length, 2);
  assert.ok(about[0].kind === "section" && about[0].key.startsWith("@") && about[0].was.says === "How it works");
  assert.ok(about[1].kind === "section" && about[1].key === "1");
  // The next message finds it: its words are changed by the name it was kept under.
  const key = about[0].key;
  const next = await runCalls(t, (map) => [["change_text", { changes: [{ field: idOf(map.fields, (field) => field.pointer === `/blocks/${key}/content/heading`), text: "And after that" }] }]]);
  assert.deepEqual(next.run.landed[0].about, [{ kind: "field", page: "/", pointer: `/blocks/${key}/content/heading`, was: { type: "", says: "And after that" } }]);
});

test("a new part, a new item and a copy of one are named by what the draft called them", async () => {
  const t = site();
  const { run, left } = await runCalls(t, (map) => {
    const list = idOf(map.lists, (entry) => entry.pointer === "/steps");
    return [
      ["add_item", { list, words: [{ name: "lead", text: "Enjoy" }, { name: "body", text: "It is yours." }] }],
      ["item", { list, item: 1, do: "duplicate" }],
      ["add_section", { after: 2, design: "prose/default", words: [{ name: "heading", text: "Questions" }, { name: "paragraphs/1/text", text: "We are open on Sunday." }] }],
    ];
  });
  assert.deepEqual(left, []);
  const [item, copy, part] = run.landed.map((step) => step.about[0]);
  assert.ok(item.kind === "item" && item.item.startsWith("@") && item.was.says === "Enjoy", JSON.stringify(item));
  assert.ok(copy.kind === "item" && copy.item.startsWith("@") && copy.item !== item.item, JSON.stringify(copy));
  assert.ok(part.kind === "section" && part.key.startsWith("@") && part.was.type === "prose" && part.was.says === "Questions", JSON.stringify(part));
});

test("a new person and a new page are named, and what was refused leaves nothing", async () => {
  const t = site();
  const { run } = await runCalls(t, () => [
    ["add_doc", { kind: "team", name: "Maria Lopez", role: "Baker" }],
    ["new_page", { name: "Wedding cakes", title: "Wedding cakes in town", description: "Cakes for your day, baked to order, with a tasting before you choose." }],
  ], { plan: true });
  assert.deepEqual(run.landed.map((step) => step.about), [[{ kind: "doc", doc: "item:team/maria-lopez" }], [{ kind: "page", page: "/wedding-cakes" }]]);
  const none = await runCalls(site(), () => [["section", { section: 1, do: "duplicate" }]]);
  assert.equal(none.run.landed.length, 0);
  assert.equal(none.run.left.length, 1);
});
