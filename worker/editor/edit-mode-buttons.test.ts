// Build 13, pull request 2: a section's row of buttons, where a button goes, the menu and putting things back, at the draft's level.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { resetAccessKeyCache } from "./access.ts";
import type { EditReviewData, EditStateData, LayoutSaveData } from "./edit-mode/drafts.ts";
import { seedSite } from "./test-support.ts";
import { makeUploadsEditor, OWNER, pdfBytes, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
beforeEach(() => resetAccessKeyCache());

const page = (value: object) => JSON.stringify(value, null, 2) + "\n";
const helpFile = () =>
  page({
    path: "/help",
    title: "Help",
    description: "Answers to the questions people ask the most, and what happens after you get in touch.",
    status: "live",
    menu: { label: "Help", order: 5, places: ["header"] },
    blocks: [
      { type: "hero", content: { title: "Help" } },
      { type: "faq", content: { heading: "Questions we hear", items: [{ question: "Question one?", answer: "Answer one." }] } },
      { type: "closing-cta", content: { heading: "Ready?", action: { label: "Get in touch", href: "/help" } } },
    ],
  });

const make = (files: Record<string, string> = {}, config: Record<string, unknown> = {}): UploadsEditor => makeUploadsEditor({ github: seedSite({ "src/content/pages/help.json": helpFile(), ...files }), config });
const layout = (t: UploadsEditor, body: Record<string, unknown>) => t.editor.layoutSave(owner, { page: "/help", ...body } as Parameters<UploadsEditor["editor"]["layoutSave"]>[1]);
const save = (t: UploadsEditor, pointer: string, value: unknown, more: Record<string, unknown> = {}) => t.editor.editSave(owner, { page: "/help", pointer, value, ...more });
const state = async (t: UploadsEditor): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, "/help");
  assert.ok(result.data, result.text);
  return result.data;
};
const ok = (result: { isError?: boolean; text: string; data?: unknown }): void => assert.equal(result.isError, undefined, `${result.text} ${JSON.stringify(result.data)}`);
const said = (result: { data: unknown }): string[] => (result.data as { problems: string[] }).problems;
const rowOf = (s: EditStateData, block: number) => s.lists?.find((entry) => entry.block === block && entry.pointer === "/buttons");
const button = (href: string, label = "See the answers") => ({ action: { label, href } });
const addButton = (t: UploadsEditor, block: number, content: unknown) => layout(t, { action: "add-item", block, list: "/buttons", content });

async function publish(t: UploadsEditor, path = "src/content/pages/help.json") {
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, undefined, review.text);
  const published = await t.editor.publish((review.data as EditReviewData).proposal, "test", owner);
  assert.equal(published.isError, undefined, published.text);
  await t.editor.editPublished(owner, (review.data as EditReviewData).proposal, (published.data as { change: number }).change);
  t.github.merge(t.github.pulls.length);
  t.assets.commit = t.github.pulls[t.github.pulls.length - 1]?.mergeCommitSha ?? null;
  await t.editor.editState(owner, "/help");
  return JSON.parse(t.github.filesOn("main")[path]) as { menu?: Record<string, unknown>; blocks: { anchor?: string; content: Record<string, unknown> }[] };
}

test("a section with no buttons yet is offered an empty row, one with its own button takes one more", async () => {
  const s = await state(make());
  assert.deepEqual([rowOf(s, 1)?.live, rowOf(s, 1)?.max, rowOf(s, 1)?.canAdd, rowOf(s, 1)?.row], [0, 2, true, true]);
  assert.deepEqual([rowOf(s, 2)?.max, rowOf(s, 2)?.canAdd], [1, true]);
});

test("a new button takes its words and where it goes, lands as a list and publishes", async () => {
  const t = make();
  const added = await addButton(t, 1, button("/help"));
  ok(added);
  assert.equal((added.data as LayoutSaveData).list?.added.length, 1);
  assert.deepEqual(rowOf(await state(t), 1)?.added[0].href, "/help");
  const file = await publish(t);
  assert.deepEqual(file.blocks[1].content.buttons, [button("/help")]);
});

test("a button is never a copy of another, and each refusal is in the owner's words", async () => {
  const t = make();
  assert.deepEqual(said(await layout(t, { action: "add-item", block: 1, list: "/buttons" })), ["Write what the button says and where it goes."]);
  assert.deepEqual(said(await addButton(t, 1, button("/help", "  "))), ["Write what the button says."]);
  assert.deepEqual(said(await addButton(t, 1, { action: { label: "See it", href: "" } })), ["Choose where the button goes."]);
  assert.deepEqual(said(await addButton(t, 1, button("/help", "Click here"))), ["A button should say what it does, like 'Book a visit'."]);
  assert.match(said(await addButton(t, 1, button("/help", "x".repeat(41))))[0], /41 letters\. It fits 40\./);
  assert.deepEqual(said(await addButton(t, 1, button("/nowhere"))), ["That page isn't on your site. Pick one of your pages."]);
  assert.equal(rowOf(await state(t), 1)?.added.length, 0);
});

test("an added button's words and place change, and it can be taken out again", async () => {
  const t = make();
  ok(await addButton(t, 1, button("/help")));
  ok(await save(t, "/blocks/1/content/buttons/@1/action/label", "Read them all"));
  ok(await save(t, "/blocks/1/content/buttons/@1/action/href", "https://example.org/x"));
  const file = await publish(t);
  assert.deepEqual(file.blocks[1].content.buttons, [button("https://example.org/x", "Read them all")]);
  ok(await layout(t, { action: "remove-item", block: 1, list: "/buttons", index: 0 }));
  assert.deepEqual((await publish(t)).blocks[1].content.buttons, []);
});

test("two buttons change places", async () => {
  const t = make();
  ok(await addButton(t, 1, button("/help", "First one")));
  ok(await addButton(t, 1, button("/help", "Second one")));
  ok(await layout(t, { action: "move-item", block: 1, list: "/buttons", index: "@2", direction: "up" }));
  const file = await publish(t);
  assert.deepEqual((file.blocks[1].content.buttons as { action: { label: string } }[]).map((b) => b.action.label), ["Second one", "First one"]);
});

test("every kind of place a button can go", async () => {
  const t = make({ "public/files/price-list.pdf": "%PDF-1.4" }, { bookingLink: false });
  for (const href of ["tel:5550142", "mailto:hello@example.org", "/files/price-list.pdf", "https://example.org/menu", "/help"]) ok(await save(t, "/blocks/2/content/action/href", href));
  const refused: [string, string][] = [
    ["tel:12", "That doesn't look like a phone number. Use numbers, like 555 0142."],
    ["mailto:nobody", "That doesn't look like an email address."],
    ["/files/gone.pdf", "That file isn't on your site."],
    ["@booking", "Your site has no booking link yet."],
    ["/?try-it", "The demo isn't turned on for this site."],
    ["/help#gone", "That spot isn't on that page any more."],
    ["ftp://example.org", "Type a web address that starts with https://"],
    ["upload:zzzzzzzz", "That file isn't in your files any more."],
  ];
  for (const [href, why] of refused) assert.deepEqual(said(await save(t, "/blocks/2/content/action/href", href)), [why], href);
});

test("the booking link and the demo are places where the site has them", async () => {
  const t = make({}, { bookingLink: true, tryIt: true });
  for (const href of ["@booking", "/?try-it"]) ok(await save(t, "/blocks/2/content/action/href", href));
  const s = await state(t);
  assert.deepEqual([s.linkTo?.booking, s.linkTo?.demo], [true, "/?try-it"]);
});

test("a spot on a page gives that section an address, once, and only with the link", async () => {
  const t = make();
  const s = await state(t);
  assert.deepEqual(s.linkTo?.spots.filter((spot) => spot.page === "/help").map((spot) => [spot.block, spot.heading]), [[1, "Questions we hear"], [2, "Ready?"]]);
  ok(await save(t, "/blocks/2/content/action/href", null, { spot: { page: "/help", block: 1 } }));
  assert.equal((await state(t)).draft.count, 1);
  const file = await publish(t);
  assert.equal(file.blocks[1].anchor, "questions-we-hear");
  assert.equal((file.blocks[2].content.action as { href: string }).href, "/help#questions-we-hear");
  // The section keeps its address.
  ok(await addButton(t, 1, { action: { label: "To the top", spot: { page: "/help", block: 1 } } }));
  const again = await publish(t);
  assert.equal(again.blocks[1].anchor, "questions-we-hear");
});

test("taking the link back takes the new address with it", async () => {
  const t = make();
  ok(await save(t, "/blocks/2/content/action/href", null, { spot: { page: "/help", block: 1 } }));
  ok(await t.editor.editRevert(owner, { page: "/help", pointer: "/blocks/2/content/action/href" }));
  assert.equal((await state(t)).draft.count, 0);
});

test("a page goes into the menu, moves and comes out, each through the draft", async () => {
  const other = (name: string, order: number | null) => page({ path: `/${name}`, title: name, description: `The ${name} page says a fair amount about itself, so this description is long enough.`, status: "live", ...(order === null ? {} : { menu: { label: name[0].toUpperCase() + name.slice(1), order, places: ["header", "footer"] } }), blocks: [{ type: "hero", content: { title: name } }] });
  const t = make({ "src/content/pages/about.json": other("about", 8), "src/content/pages/work.json": other("work", null) });
  const menu = async () => (await state(t)).menuPages?.map((entry) => `${entry.path}:${entry.inMenu}`);
  const before = await menu();
  assert.ok(before?.includes("/work:false"));
  ok(await t.editor.editSave(owner, { page: "/work", pointer: "/menu", value: { label: "Work" } }));
  assert.ok((await menu())?.includes("/work:true"));
  const inMenu = async () => (await state(t)).menuPages?.filter((entry) => entry.inMenu).map((entry) => entry.path) ?? [];
  const place = (await inMenu()).indexOf("/work");
  assert.equal((await inMenu()).at(-1), "/work");
  ok(await t.editor.editSave(owner, { page: "/work", pointer: "/menu/order", value: "earlier" }));
  assert.equal((await inMenu()).indexOf("/work"), place - 1);
  ok(await t.editor.editSave(owner, { page: "/about", pointer: "/menu/order", value: "later" }));
  // The new page in the menu, and however many moves, the order once.
  assert.equal((await state(t)).draft.count, 2);
  const work = await publish(t, "src/content/pages/work.json");
  assert.equal(work.menu?.label, "Work");
  ok(await t.editor.editSave(owner, { page: "/work", pointer: "/menu", value: null }));
  assert.equal((await publish(t, "src/content/pages/work.json")).menu, undefined);
});

test("a fixed menu takes none of the menu changes", async () => {
  const t = make({}, { fixedMenu: true });
  for (const [pointer, value] of [["/menu", null], ["/menu/order", "earlier"], ["/menu/label", "Aid"]] as const) {
    assert.deepEqual(said(await t.editor.editSave(owner, { page: "/help", pointer, value })), ["On this site the menu is set by Huston Logic, so it cannot be changed here. Huston Logic can change it for you."]);
  }
});

test("something taken out in an earlier publish is listed by name and put back", async () => {
  const person = (status: string) => page({ name: "Sam Reyes", role: "Baker", status, order: 1 });
  const t = make({ "src/content/collections/team/sam-reyes.json": person("archived"), "src/content/pages/help.json": page({ path: "/help", title: "Help", description: "Answers to the questions people ask the most, and what happens after you get in touch.", status: "live", blocks: [{ type: "hero", content: { title: "Help" } }, { type: "team", content: { heading: "Who we are" } }] }) });
  const team = async () => (await state(t)).collections?.find((entry) => entry.kind === "team");
  assert.deepEqual((await team())?.takenOut, [{ key: "team/sam-reyes", name: "Sam Reyes" }]);
  ok(await t.editor.itemSave(owner, { action: "restore-doc", item: "team/sam-reyes" }));
  assert.deepEqual((await team())?.takenOut, []);
  assert.deepEqual((await state(t)).draft.changes?.map((row) => row.text), ["Put back team member: Sam Reyes"]);
  assert.equal(JSON.parse(JSON.stringify(await publish(t, "src/content/collections/team/sam-reyes.json"))).status, "live");
});

test("a PDF from the owner's files is linked, and its file goes to the site with the change", async () => {
  const t = make();
  const added = await t.store.add(pdfBytes(), "Price list.pdf");
  assert.ok(added.ok, JSON.stringify(added));
  const record = (added as unknown as { upload: { id: string } }).upload;
  ok(await save(t, "/blocks/2/content/action/href", `upload:${record.id}`));
  const file = await publish(t);
  const href = (file.blocks[2].content.action as { href: string }).href;
  assert.match(href, /^\/files\/price-list-[a-z0-9]+\.pdf$/);
  assert.ok(Object.keys(t.github.filesOn("main")).includes(`public${href}`), href);
});
