// A section the owner added can be changed in every way one on the site can, before it is published: its lists, its design, whether it and its
// items show, its buttons. It goes on the page whole, as one insert_block (or inside a new page's add_page).
import assert from "node:assert/strict";
import { test } from "node:test";
import type { EditStateData, LayoutSaveData } from "./edit-mode/drafts.ts";
import type { ListView } from "./edit-mode/lists.ts";
import { idOf, OWNER, publishedPage, runCalls } from "./steps-test-support.ts";
import { makeTestEditor, type TestEditor } from "./test-support.ts";

type Answer = { isError?: boolean; text: string; data: unknown };
const ok = <T extends Answer>(result: T): T => (assert.ok(!result.isError, result.text), result);
const layout = (t: TestEditor, body: Record<string, unknown>) => t.editor.layoutSave(OWNER, { page: "/", ...body } as never);
const save = (t: TestEditor, pointer: string, value: unknown, page = "/") => t.editor.editSave(OWNER, { page, pointer, value });
const stateOf = async (t: TestEditor, page = "/"): Promise<EditStateData> => (await t.editor.editState(OWNER, page)).data as EditStateData;
const listOf = async (t: TestEditor, key: string, pointer: string, page = "/"): Promise<ListView> => {
  const found = (await stateOf(t, page)).lists?.find((list) => list.block === key && list.pointer === pointer);
  assert.ok(found, `no list ${pointer} in ${key}`);
  return found;
};
const add = async (t: TestEditor, type: string, page = "/", after: string | null = "0", variant?: string): Promise<string> =>
  (ok(await layout(t, { page, action: "add", after, type, ...(variant ? { variant } : {}) })).data as LayoutSaveData).id ?? assert.fail("no id");
const question = (n: number) => ({ question: `Question ${n}?`, answer: `Answer ${n}.` });

test("a new section's list: add, move, hide and take out, and what is published is the list as it then is", async () => {
  const t = makeTestEditor();
  const key = await add(t, "faq");
  const start = await listOf(t, key, "/items");
  assert.equal(start.canAdd, true);
  ok(await save(t, `/blocks/${key}/content/items/0/question`, "The first one?"));
  const added = ok(await layout(t, { action: "add-item", block: key, list: "/items", content: question(9) })).data as LayoutSaveData;
  assert.equal(added.id, String(start.live), "it is named by its place");
  assert.equal(added.list?.live, start.live + 1);
  assert.deepEqual((await stateOf(t)).draft.edits, [], "the words typed before are in the section now");
  ok(await layout(t, { action: "move-item", block: key, list: "/items", index: start.live, direction: "up" }));
  ok(await layout(t, { action: "remove-item", block: key, list: "/items", index: start.live }));
  ok(await save(t, `/blocks/${key}/content/items/0/hidden`, true));
  const now = await listOf(t, key, "/items");
  assert.deepEqual([now.hidden, now.fileHidden, now.removed, now.added], [[0], [], [], []]);
  ok(await save(t, `/blocks/${key}/content/items/${start.live - 1}/answer`, "Said again."));
  const page = await publishedPage(t, "home.json");
  const items = page.blocks[1].content.items as { question: string; answer: string; hidden?: boolean }[];
  assert.equal(items.length, start.live);
  assert.deepEqual([items[0].question, items[0].hidden], ["The first one?", true]);
  assert.deepEqual(items.at(-1), { question: "Question 9?", answer: "Said again." });
});

test("Undo puts a taken out item of a new section back, with the words typed before", async () => {
  const t = makeTestEditor();
  const key = await add(t, "faq");
  ok(await save(t, `/blocks/${key}/content/heading`, "Asked often"));
  const before = await stateOf(t);
  ok(await layout(t, { action: "remove-item", block: key, list: "/items", index: 0 }));
  assert.match(String((await stateOf(t)).history?.undo), /^took out the question “A question a visitor might ask\?” on /);
  ok(await t.editor.editHistory(OWNER, "undo"));
  const after = await stateOf(t);
  assert.deepEqual([after.lists, after.draft.edits, after.page], [before.lists, before.draft.edits, before.page]);
});

test("a new section's design and hiding it are its own, and its words stay the owner's changes", async () => {
  const t = makeTestEditor();
  const key = await add(t, "steps");
  ok(await save(t, `/blocks/${key}/content/heading`, "How it goes"));
  const { designs } = (await stateOf(t)).layout?.entries.find((entry) => entry.key === key) as unknown as { designs?: string[] };
  assert.equal(designs, undefined);
  ok(await save(t, `/blocks/${key}/hidden`, true));
  assert.match(String((await stateOf(t)).history?.undo), /^hid .*How it goes.* on /);
  const entry = (await stateOf(t)).layout?.entries.find((item) => item.key === key);
  assert.deepEqual([entry?.hidden, entry?.fileHidden], [true, false]);
  assert.equal((await stateOf(t)).draft.edits.length, 1);
  assert.equal((await save(t, `/blocks/${key}/variant`, "no-such-design")).isError, true);
  const page = await publishedPage(t, "home.json");
  assert.deepEqual([page.blocks[1].hidden, page.blocks[1].content.heading], [true, "How it goes"]);
});

test("a new section takes a button, and gives it up again", async () => {
  const t = makeTestEditor();
  const key = await add(t, "steps");
  for (const _ of (await listOf(t, key, "/buttons")).refs) ok(await layout(t, { action: "remove-item", block: key, list: "/buttons", index: 0 }));
  ok(await layout(t, { action: "add-item", block: key, list: "/buttons", content: { action: { label: "Call the shop", href: "/contact" } } }));
  const row = await listOf(t, key, "/buttons");
  assert.deepEqual(row.added.map(({ at, href }) => ({ at, href })), [{ at: 0, href: "/contact" }]);
  assert.equal(row.added[0].fields[0].pointer, `/blocks/${key}/content/buttons/0/action/label`);
  ok(await save(t, `/blocks/${key}/content/buttons/0/action/label`, "Ring the shop"));
  assert.equal((await listOf(t, key, "/buttons")).added[0].fields[0].value, "Ring the shop");
  ok(await layout(t, { action: "remove-item", block: key, list: "/buttons", index: 0 }));
  assert.deepEqual((await listOf(t, key, "/buttons")).refs, []);
  ok(await layout(t, { action: "add-item", block: key, list: "/buttons", content: { action: { label: "Visit us", href: "/contact" } } }));
  const page = await publishedPage(t, "home.json");
  assert.deepEqual(page.blocks[1].content.buttons, [{ action: { label: "Visit us", href: "/contact" } }]);
});

test("an ask adds, moves and takes out the buttons of a new section", async () => {
  const t = makeTestEditor();
  const key = await add(t, "steps");
  for (const _ of (await listOf(t, key, "/buttons")).refs) ok(await layout(t, { action: "remove-item", block: key, list: "/buttons", index: 0 }));
  const number = (map: Parameters<Parameters<typeof runCalls>[1]>[0]) => map.pages.get("/")?.sections.find((section) => section.key === key)?.number ?? 0;
  const first = await runCalls(t, (map) => ["Call us", "Visit us"].map((words): [string, Record<string, unknown>] => ["button", { do: "add", section: number(map), words, goes_to: "/contact" }]));
  assert.equal(first.run.count, 2, JSON.stringify(first.left));
  const then = await runCalls(t, (map) => [
    ["button", { do: "move", button: idOf(map.buttons, (ref) => ref.words === "Visit us") }],
    ["button", { do: "remove", button: idOf(map.buttons, (ref) => ref.words === "Call us") }],
    ["change_text", { changes: [{ field: idOf(map.buttons, (ref) => ref.words === "Visit us"), text: "Come by" }] }],
  ]);
  assert.equal(then.run.count, 3, JSON.stringify(then.left));
  const page = await publishedPage(t, "home.json");
  assert.deepEqual(page.blocks[1].content.buttons, [{ action: { label: "Come by", href: "/contact" } }]);
});

test("the lists of a new page's sections change before the page is published", async () => {
  const t = makeTestEditor();
  const made = ok(await t.editor.pageSave(OWNER, { name: "Catering", title: "Catering for parties", description: "Bread, cakes and savory trays for parties and offices, made the same morning.", menu: false })).data as unknown as { path: string; first: string };
  const key = await add(t, "faq", made.path, made.first);
  const live = (await listOf(t, key, "/items", made.path)).live;
  ok(await layout(t, { page: made.path, action: "add-item", block: key, list: "/items", content: question(7) }));
  assert.equal((await listOf(t, key, "/items", made.path)).live, live + 1);
  const page = await publishedPage(t, "catering.json");
  assert.deepEqual((page.blocks[1].content.items as unknown[]).at(-1), question(7));
});

test("a section that was never published leaves nothing behind when it is taken out, by a tap or an ask, and Undo brings it back as it was", async () => {
  for (const by of ["tap", "ask"]) {
    const t = makeTestEditor();
    const clean = (await stateOf(t)).layout?.entries.length;
    const key = await add(t, "faq");
    ok(await save(t, `/blocks/${key}/content/heading`, "What people ask"));
    ok(await save(t, `/blocks/${key}/hidden`, true));
    if (by === "tap") ok(await layout(t, { action: "remove", block: key }));
    else assert.equal((await runCalls(t, (map) => [["section", { section: map.pages.get("/")?.sections.find((section) => section.key === key)?.number ?? 0, do: "remove" }]])).run.count, 1);
    const gone = await stateOf(t);
    assert.equal(gone.layout?.entries.length, clean, "no place is kept for it, so no box says it was removed");
    assert.deepEqual([gone.draft.count, gone.draft.edits.length], [0, 0]);
    assert.equal((await layout(t, { action: "restore", block: key })).isError, true);
    assert.match(gone.history.undo ?? "", by === "tap" ? /^removed this part of the page: “What people ask” from Home$/ : /./);
    t.kv.resetRequest();
    ok(await t.editor.editHistory(OWNER, "undo"));
    const back = (await stateOf(t)).layout?.entries.find((item) => item.key === key);
    assert.deepEqual([back?.heading, back?.hidden, back?.removed], ["What people ask", true, false]);
  }
});

test("a published section that is taken out keeps its place, with Take back", async () => {
  const t = makeTestEditor();
  ok(await layout(t, { action: "remove", block: "1" }));
  const entry = (await stateOf(t)).layout?.entries.find((item) => item.key === "1");
  assert.deepEqual([entry?.removed, entry?.replaced], [true, undefined]);
  ok(await layout(t, { action: "restore", block: "1" }));
  assert.equal((await stateOf(t)).draft.count, 0);
});

test("an ask changes a new section's list and names its items as they were when it was asked", async () => {
  const t = makeTestEditor();
  const key = await add(t, "faq");
  for (let live = (await listOf(t, key, "/items")).live; live < 4; live += 1) ok(await layout(t, { action: "add-item", block: key, list: "/items", content: question(live + 1) }));
  for (const at of [0, 1, 2, 3]) ok(await save(t, `/blocks/${key}/content/items/${at}/question`, `Question ${"ABCD"[at]}?`));
  const { run } = await runCalls(t, (map) => {
    const list = idOf(map.lists, (ref) => ref.section === key && ref.pointer === "/items");
    return [
      ["item", { list, item: 1, do: "remove" }],
      ["change_text", { changes: [{ field: idOf(map.fields, (ref) => ref.pointer === `/blocks/${key}/content/items/2/question`), text: "Question see?" }] }],
      ["item", { list, item: 4, do: "move", to: 2, side: "before" }],
      ["item", { list, item: 2, do: "hide" }],
      ["change_text", { changes: [{ field: idOf(map.fields, (ref) => ref.pointer === `/blocks/${key}/content/items/0/question`), text: "Gone" }] }],
    ];
  });
  assert.equal(run.count, 4, JSON.stringify(run.left));
  assert.match(run.left[0].what, /taken out/);
  const page = await publishedPage(t, "home.json");
  assert.deepEqual((page.blocks[1].content.items as { question: string; hidden?: boolean }[]).map((item) => [item.question, item.hidden === true]), [["Question D?", false], ["Question B?", true], ["Question see?", false]]);
});

test("a new section with everything changed in it is still one change", async () => {
  const t = makeTestEditor();
  const key = await add(t, "faq");
  for (let n = 0; n < 5; n += 1) ok(await layout(t, { action: "add-item", block: key, list: "/items", content: question(n + 20) }));
  assert.equal((await stateOf(t)).draft.count, 1);
});
