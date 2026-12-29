// Limits bend before they refuse: a design may hold fewer entries than its section's list allows (`holds`), and when one is full, or has too
// few, the editor changes to the design that takes them and says so, as one step. The section is a fixture: the library has none with `holds`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { registry } from "../../src/blocks/definitions.ts";
import type { AnyBlockDefinition } from "../../src/blocks/schema.ts";
import { validateRegistry } from "../../src/blocks/validate.ts";
import type { EditStateData, LayoutSaveData } from "./edit-mode/drafts.ts";
import type { ListView } from "./edit-mode/lists.ts";
import { idOf, OWNER, publishedPage, runCalls } from "./steps-test-support.ts";
import { makeTestEditor, seedFiles, seedSite, type TestEditor } from "./test-support.ts";

type Answer = { isError?: boolean; text: string; data: unknown };
const ok = <T extends Answer>(result: T): T => (assert.ok(!result.isError, result.text), result);

/** The questions section with three designs: two questions, up to four, and three or more. */
const bending: readonly AnyBlockDefinition[] = registry.map((def) =>
  def.type !== "faq" ? def : ({
    ...def,
    placement: { ...def.placement, maxPerPage: 2 },
    variants: [
      { name: "pair", description: "Two side by side.", holds: { items: { max: 2 } } },
      { name: "four", description: "Up to four.", holds: { items: { max: 4 } } },
      { name: "long", description: "A long list.", holds: { items: { min: 3 } } },
    ],
  } as AnyBlockDefinition));

const question = (n: number) => ({ question: `Question ${n}?`, answer: `Answer ${n}.` });
/** Home with a FAQ of `count` questions in this design, second on the page. */
function site(count: number, variant?: string): TestEditor {
  const file = "src/content/pages/home.json";
  const home = JSON.parse(seedFiles()[file]) as { blocks: unknown[] };
  home.blocks.splice(1, 0, { type: "faq", ...(variant ? { variant } : {}), content: { heading: "Asked often", items: Array.from({ length: count }, (_, at) => question(at + 1)) } });
  return makeTestEditor({ github: seedSite({ [file]: JSON.stringify(home, null, 2) }), deps: { registry: bending } });
}
const layout = (t: TestEditor, body: Record<string, unknown>) => t.editor.layoutSave(OWNER, { page: "/", block: 1, list: "/items", ...body } as never);
const stateOf = async (t: TestEditor): Promise<EditStateData> => (await t.editor.editState(OWNER, "/")).data as EditStateData;
const listOf = async (t: TestEditor, key: number | string = 1): Promise<ListView> => (await stateOf(t)).lists?.find((list) => list.block === key && list.pointer === "/items") ?? assert.fail("no list");

test("the registry check knows what a design may say it holds", () => {
  const wrong = (holds: unknown): string[] => validateRegistry([{ ...registry.find((def) => def.type === "faq"), variants: [{ name: "a", description: "a", holds }] } as unknown as AnyBlockDefinition]).filter((line) => /holds|needs at least/.test(line));
  assert.deepEqual(wrong({ items: { max: 2 } }), []);
  assert.match(wrong({ photos: { max: 2 } }).join(), /no list of that name/);
  assert.match(wrong({ items: { max: 99 } }).join(), /inside the list's own/);
  assert.match(wrong({ items: { min: 3, max: 2 } }).join(), /inside the list's own/);
});

test("a full design changes to the one that holds one more, and adds, as one step", async () => {
  const t = site(2);
  const before = await listOf(t);
  assert.deepEqual([before.max, before.canAdd, before.design], [2, true, "pair"]);
  assert.deepEqual(before.designs?.map((entry) => [entry.name, entry.max]).slice(0, 1), [["four", 4]]);
  const added = ok(await layout(t, { action: "add-item", content: question(3) })).data as LayoutSaveData;
  assert.equal(added.bent, "That design holds 2 questions, so I changed it to the one that holds 4.");
  assert.deepEqual([added.list?.max, added.list?.design, added.list?.refs.length], [4, "four", 3]);
  const page = await publishedPage(t, "home.json");
  assert.equal(page.blocks[1].variant, "four");
  assert.equal((page.blocks[1].content.items as unknown[]).length, 3);
});

test("one Undo puts the design and the list back", async () => {
  const t = site(2);
  ok(await layout(t, { action: "add-item", content: question(3) }));
  ok(await t.editor.editHistory(OWNER, "undo"));
  const list = await listOf(t);
  assert.deepEqual([list.design, list.refs.length, (await stateOf(t)).draft.count], ["pair", 2, 0]);
});

test("too few for a design changes to one that needs fewer, by taking out and by hiding", async () => {
  for (const how of ["remove", "hide"] as const) {
    const t = site(3, "long");
    assert.equal((await listOf(t)).canRemove, true);
    const done = how === "remove" ? ok(await layout(t, { action: "remove-item", index: 0 })) : ok(await t.editor.editSave(OWNER, { page: "/", pointer: "/blocks/1/content/items/0/hidden", value: true }));
    assert.equal((done.data as { bent?: string }).bent, "That design needs 3 questions, so I changed it to the one that can show 1.", how);
    // Hidden ones still take a place, so three of them need the design for four.
    assert.equal((await listOf(t)).design, how === "remove" ? "pair" : "four");
  }
});

test("a design the part has too many for is refused with the number and what to do, and so is taking the change of design back", async () => {
  const t = site(3, "four");
  const says = "That design holds 2 questions, and this part has 3. Take one out first, or keep the design it has.";
  assert.deepEqual((await t.editor.editSave(OWNER, { page: "/", pointer: "/blocks/1/variant", value: "pair" })).data, { problems: [says], limit: "design" });
  const b = site(2);
  ok(await layout(b, { action: "add-item", content: question(3) }));
  const back = await b.editor.editRevert(OWNER, { page: "/", pointer: "/blocks/1/variant" });
  assert.equal(back.isError, true);
  assert.equal(back.text, says);
});

test("a new section bends too, and several added at once go to the design that takes the most of them", async () => {
  const t = site(2);
  const key = (ok(await t.editor.layoutSave(OWNER, { page: "/", action: "add", after: "1", type: "faq", variant: "pair" } as never)).data as LayoutSaveData).id ?? "";
  assert.equal((await listOf(t, key)).refs.length, 2, "its example is cut to what the design holds");
  const one = ok(await t.editor.layoutSave(OWNER, { page: "/", action: "add-item", block: key, list: "/items", content: question(8) } as never)).data as LayoutSaveData;
  assert.match(String(one.bent), /holds 2 questions/);
  assert.equal(one.list?.design, "four");
  const many = ok(await layout(t, { action: "add-item", items: [3, 4, 5].map(question) })).data as LayoutSaveData;
  assert.deepEqual([many.added, many.left, many.list?.design], [3, 0, "long"]);
});

test("by ask it is the same: the AI is told the room of the roomiest design, and the reply says what was changed", async () => {
  const t = site(2);
  const ran = await runCalls(t, (map) => [["add_item", { list: idOf(map.lists, (list) => list.word === "Question"), words: [{ name: "question", text: "Do you deliver?" }, { name: "answer", text: "Yes, on Fridays." }] }]]);
  assert.deepEqual(ran.left, []);
  assert.match(JSON.stringify(ran.run), /That design holds 2 questions, so I changed it to the one that holds 4\./);
});
