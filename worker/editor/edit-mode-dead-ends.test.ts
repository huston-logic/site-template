// Two dead ends the busy owner found (build 13): an eleventh item changed in one draft, and a closing section the editor offered to put
// where the page's own check refuses it. Each now says what to do, before the build is asked.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { resetAccessKeyCache } from "./access.ts";
import type { EditStateData } from "./edit-mode/drafts.ts";
import { seedSite } from "./test-support.ts";
import { makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
beforeEach(() => resetAccessKeyCache());

const file = (value: object) => `${JSON.stringify(value, null, 2)}\n`;
const page = (blocks: unknown[]) => ({ "src/content/pages/help.json": file({ path: "/help", title: "Help", description: "Answers to the questions people ask the most, and what happens after you get in touch.", status: "live", blocks: [{ type: "hero", content: { title: "Help" } }, ...blocks] }) });
const prose = { type: "prose", content: { heading: "Bread", paragraphs: [{ text: "We bake every day." }] } };
const closing = { type: "closing-cta", content: { heading: "Ready?", action: { label: "Get in touch", href: "/help" } } };
const said = (result: { data: unknown }): string[] => (result.data as { problems: string[] }).problems;
const state = async (t: UploadsEditor): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, "/help");
  assert.ok(result.data, result.text);
  return result.data;
};
const layout = (t: UploadsEditor, body: Record<string, unknown>) => t.editor.layoutSave(owner, { page: "/help", ...body } as Parameters<UploadsEditor["editor"]["layoutSave"]>[1]);

test("an eleventh item changed in one draft: the line says to publish first, and one already changed can still change", async () => {
  const people = Object.fromEntries(Array.from({ length: 11 }, (_, n) => [`src/content/collections/team/person-${n}.json`, file({ name: `Person ${n}`, role: "Baker", status: "live", order: n + 1 })]));
  const t = makeUploadsEditor({ github: seedSite({ ...people, ...page([{ type: "team", content: { heading: "Who we are" } }]) }) });
  const rename = (n: number, name: string) => t.editor.editSave(owner, { page: `item:team/person-${n}`, pointer: "/name", value: name });
  for (let n = 0; n < 10; n += 1) assert.equal((await rename(n, `Baker ${n}`)).isError, undefined, String(n));
  assert.deepEqual(said(await rename(10, "Baker 10")), ["One publish carries changes to 10 items, such as posts, events and people, and you have that many. Publish what you have, then go on."]);
  assert.equal((await rename(3, "Baker three")).isError, undefined);
  assert.equal((await t.editor.editReview(owner)).isError, undefined);
});

test("a closing section is never offered a move, and what is added after it, or a closing one in the middle, goes to the nearest place it can have", async () => {
  const t = makeUploadsEditor({ github: seedSite(page([prose, closing])) });
  const last = (await state(t)).layout?.entries[2];
  assert.deepEqual([last?.up, last?.down], ["This section closes the page, so it stays last.", "This section closes the page, so it stays last."]);
  assert.deepEqual(said(await layout(t, { action: "move", block: "2", direction: "up" })), ["This section closes the page, so it stays last."]);
  const above = (await layout(t, { action: "add", after: "2", type: "faq" })).data as { said?: string; position?: number };
  assert.deepEqual([above.said, above.position], ["Nothing can go below the closing section, so I put it just above that.", 3]);
  const open = makeUploadsEditor({ github: seedSite(page([prose])) });
  const end = (await layout(open, { action: "add", after: "0", type: "closing-cta" })).data as { said?: string; position?: number };
  assert.deepEqual([end.said, end.position], ["This part closes a page, so I put it at the end.", 3]);
});

test("a closing section taken out is not put back beside a new one", async () => {
  const t = makeUploadsEditor({ github: seedSite(page([prose, closing])) });
  assert.equal((await layout(t, { action: "remove", block: "2" })).isError, undefined);
  assert.equal((await layout(t, { action: "add", after: "1", type: "closing-cta" })).isError, undefined);
  assert.deepEqual(said(await layout(t, { action: "restore", block: "2" })), ["A page takes one part like this, and this page has it. Add a different part here, or put this one on a new page."]);
});
