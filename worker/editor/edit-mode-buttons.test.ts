// Build 13, pull request 2: a section's row of buttons, where a button goes, the menu and putting things back, at the draft's level.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { resetAccessKeyCache } from "./access.ts";
import { registry } from "../../src/blocks/definitions.ts";
import { tryItPage } from "../../src/edit-mode/try-it-pages.ts";
import { listSpecs } from "./edit-mode/lists.ts";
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

const withOwn = () => {
  const file = JSON.parse(helpFile()) as { blocks: { content: Record<string, unknown> }[] };
  file.blocks[0].content.action = { label: "Order a cake", href: "/help" };
  return { "src/content/pages/help.json": page(file) };
};

test("a section's own button goes where its design allows it, and its row then takes two", async () => {
  const t = make(withOwn());
  assert.deepEqual([rowOf(await state(t), 0)?.max, rowOf(await state(t), 0)?.canAdd], [1, true]);
  const owns = (await state(t)).page?.blocks.flatMap((block) => block.fields.flatMap((field) => (field.kind === "text" && field.ownButton ? [[block.index, field.pointer, field.ownButton]] : [])));
  assert.deepEqual(owns, [[0, "/action/label", "optional"], [2, "/action/label", "needed"]]);
  ok(await save(t, "/blocks/0/content/action/label", "Order one"));
  ok(await save(t, "/blocks/0/content/action", null));
  assert.deepEqual((await state(t)).draft.edits.map((edit) => [edit.pointer, edit.value]), [["/blocks/0/content/action", null]], "what was changed inside it goes with it");
  assert.equal(rowOf(await state(t), 0)?.max, 2);
  ok(await addButton(t, 0, button("/help", "One more")));
  ok(await addButton(t, 0, button("/help", "And another")));
  assert.equal(rowOf(await state(t), 0)?.canAdd, false);
  const back = await t.editor.editRevert(owner, { page: "/help", pointer: "/blocks/0/content/action" });
  assert.equal(back.isError, true);
  assert.equal(back.text, "This part has two buttons already. Take one of them out, then take this one back.");
  const file = await publish(t);
  assert.equal(file.blocks[0].content.action, undefined);
  assert.equal((file.blocks[0].content.buttons as unknown[]).length, 2);
  assert.deepEqual([rowOf(await state(t), 0)?.max, rowOf(await state(t), 0)?.canAdd], [2, false], "the live page with no button of its own has a row of two");
});

test("a section's own button comes back while there is room, and one its design needs stays", async () => {
  const t = make(withOwn());
  ok(await save(t, "/blocks/0/content/action", null));
  ok(await addButton(t, 0, button("/help", "One more")));
  ok(await t.editor.editRevert(owner, { page: "/help", pointer: "/blocks/0/content/action" }));
  assert.equal((await state(t)).draft.edits.length, 0);
  assert.deepEqual(said(await save(t, "/blocks/2/content/action", null)), ["This part's design always has a button. You can change its words or where it goes, or hide the whole part."]);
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

// ---- What the review of build 13 found ----

const heads = ["Arctic", "Alpha", "Bravo", "Charlie", "Delta", "Echo"];
const slugOf = (name: string) => name.toLowerCase();
const menuFile = (name: string, order: number | null, places: string[] = ["header", "footer"], blocks: unknown[] = [{ type: "hero", content: { title: name } }]) =>
  page({ path: `/${slugOf(name)}`, title: `${name} page`, description: `The ${name} page says a fair amount about itself, so this description is long enough.`, status: "live", ...(order === null ? {} : { menu: { label: name, order, places } }), blocks });
/** A site whose top menu is exactly these pages, 10 apart: every page of the seed keeps its file and loses its entry. */
function menuSite(names: string[], more: Record<string, string> = {}): UploadsEditor {
  const seeded = make().github.filesOn("main");
  const bare = Object.fromEntries(Object.entries(seeded).filter(([path]) => /^src\/content\/pages\/.*\.json$/.test(path)).map(([path, text]) => {
    const file = JSON.parse(text) as Record<string, unknown>;
    delete file.menu;
    return [path, page(file)];
  }));
  return make({ ...bare, ...Object.fromEntries(names.map((name, at) => [`src/content/pages/${slugOf(name)}.json`, menuFile(name, (at + 1) * 10)])), ...more });
}
const inMenu = async (t: UploadsEditor) => (await state(t)).menuPages?.filter((entry) => entry.inMenu).map((entry) => entry.name) ?? [];
const menu = (t: UploadsEditor, name: string, pointer: string, value: unknown) => t.editor.editSave(owner, { page: `/${slugOf(name)}`, pointer, value });
const FULL = "The top of the site has room for 6 pages. Take one out of the menu first.";

test("every section that says it takes a row of buttons has one, in the editor and in the demo", () => {
  const rows = registry.filter((definition) => definition.buttons === "row");
  assert.ok(rows.length > 15);
  for (const definition of rows) {
    assert.ok(listSpecs(definition).some((spec) => spec.pointer === "/buttons"), `${definition.type} in the editor`);
    const shown = tryItPage({ path: "/x", title: "x", description: "x", status: "live", blocks: [{ type: definition.type, content: { ...(definition.example as object), buttons: undefined } }] }, registry, { contactPath: "/contact", catalogPath: null });
    assert.ok(shown?.lists?.some((list) => list.pointer === "/buttons" && list.row), `${definition.type} in the demo`);
    if (definition.collection !== undefined) assert.deepEqual(listSpecs(definition).map((spec) => spec.pointer), ["/buttons"], `${definition.type}: only its buttons are a list of the page's own`);
  }
});

test("a section that lists people takes a button, publishes it and gives it up again", async () => {
  const t = make({ "src/content/collections/team/sam-reyes.json": page({ name: "Sam Reyes", role: "Baker", status: "live", order: 1 }), "src/content/pages/help.json": helpFile().replace('"type": "faq"', '"type": "team"').replace(/"items": \[[^\]]*\]/, '"intro": "The people here."') });
  assert.equal(rowOf(await state(t), 1)?.canAdd, true);
  ok(await addButton(t, 1, button("/help", "Meet everyone")));
  assert.deepEqual((await publish(t)).blocks[1].content.buttons, [button("/help", "Meet everyone")]);
  ok(await layout(t, { action: "remove-item", block: 1, list: "/buttons", index: 0 }));
  assert.deepEqual((await publish(t)).blocks[1].content.buttons, []);
});

test("a section the site leaves out today is no spot to pick, and a link already made to it can stay", async () => {
  const file = (endsOn: string) => page({ ...JSON.parse(helpFile()), blocks: [{ type: "hero", content: { title: "Help" } }, { type: "offer", anchor: "spring-sale", content: { heading: "Spring sale", endsOn } }, { type: "team", anchor: "people", content: { heading: "Who we are" } }, { type: "closing-cta", content: { heading: "Ready?", action: { label: "Get in touch", href: "/help#spring-sale" } } }] });
  const gone = Object.fromEntries(Object.entries(make().github.filesOn("main")).filter(([path]) => path.startsWith("src/content/collections/team/")).map(([path, text]) => [path, text.replace('"live"', '"archived"')]));
  const spots = async (t: UploadsEditor) => (await state(t)).linkTo?.spots.filter((spot) => spot.page === "/help").map((spot) => spot.heading);
  const t = make({ ...gone, "src/content/pages/help.json": file("2020-03-01") });
  assert.deepEqual(await spots(t), ["Ready?"]);
  assert.deepEqual(said(await addButton(t, 3, { action: { label: "See the sale", spot: { page: "/help", block: 1 } } })), ["That spot isn't on that page any more."]);
  // The link that is there already stops nothing else from being saved.
  ok(await save(t, "/blocks/3/content/heading", "Ready when you are?"));
  // A new last day brings the section back, and the spot with it.
  ok(await save(t, "/blocks/1/content/endsOn", "2099-03-01"));
  assert.deepEqual(await spots(t), ["Spring sale", "Ready when you are?"]);
  assert.deepEqual(await spots(make({ ...gone, "src/content/pages/help.json": file("2099-03-01"), "src/content/collections/team/sam-reyes.json": page({ name: "Sam Reyes", role: "Baker", status: "live", order: 1 }) })), ["Spring sale", "Who we are", "Ready?"]);
});

test("the last of six pages goes to the front of the menu in one draft, and back leaves no change", async () => {
  const t = menuSite(heads);
  assert.deepEqual(await inMenu(t), heads);
  for (let n = 0; n < 5; n++) ok(await menu(t, "Echo", "/menu/order", "earlier"));
  assert.deepEqual(await inMenu(t), ["Echo", ...heads.slice(0, 5)]);
  assert.deepEqual((await state(t)).draft.edits.map((edit) => edit.page), ["/echo"]);
  for (let n = 0; n < 5; n++) ok(await menu(t, "Echo", "/menu/order", "later"));
  assert.deepEqual(await inMenu(t), heads);
  assert.equal((await state(t)).draft.count, 0);
  ok(await menu(t, "Bravo", "/menu/order", "later"));
  assert.deepEqual(await inMenu(t), ["Arctic", "Alpha", "Charlie", "Bravo", "Delta", "Echo"]);
});

/** Ten pages in the menu, numbered 1 to 10 as a real site of ours is, with the names in no helpful order. */
const ten = ["Juliet", "India", "Hotel", "Golf", "Foxtrot", "Echo", "Delta", "Charlie", "Bravo", "Alpha"];
const tenSite = () => menuSite([], Object.fromEntries(ten.map((name, at) => [`src/content/pages/${slugOf(name)}.json`, menuFile(name, at + 1, at < 6 ? ["header", "footer"] : ["footer"])])));

test("pages numbered 1 apart: a move of six places fits in a draft beside a change to another page, and back leaves none", async () => {
  for (const [name, direction] of [["Alpha", "earlier"], ["Charlie", "earlier"], ["Juliet", "later"], ["Golf", "later"]] as const) {
    const t = tenSite();
    ok(await save(t, "/title", "Help and answers"));
    const at = ten.indexOf(name);
    for (let n = 1; n <= 6; n++) {
      ok(await menu(t, name, "/menu/order", direction));
      const wanted = ten.filter((entry) => entry !== name);
      wanted.splice(direction === "earlier" ? at - n : at + n, 0, name);
      assert.deepEqual(await inMenu(t), wanted, `${name}, ${n} ${direction}`);
    }
    assert.ok(new Set((await state(t)).draft.edits.map((edit) => edit.page)).size <= 5);
    for (let n = 0; n < 6; n++) ok(await menu(t, name, "/menu/order", direction === "earlier" ? "later" : "earlier"));
    assert.deepEqual(await inMenu(t), ten);
    assert.equal((await state(t)).draft.count, 1, "only the other page's change is left");
  }
});

test("the page moved to an end of a menu numbered 1 apart is the only one that changes", async () => {
  const t = tenSite();
  for (let n = 0; n < 9; n++) ok(await menu(t, "Alpha", "/menu/order", "earlier"));
  assert.deepEqual(await inMenu(t), ["Alpha", ...ten.slice(0, 9)]);
  assert.deepEqual((await state(t)).draft.edits.map((edit) => edit.page), ["/alpha"]);
});

test("a new page in the draft takes its place at the top of the site, for Take back and for Put in", async () => {
  const t = menuSite(heads, { "src/content/pages/foxtrot.json": menuFile("Foxtrot", null) });
  ok(await menu(t, "Alpha", "/menu", null));
  ok(await t.editor.pageSave(owner, { name: "Gift ideas", title: "Gift ideas from the shop", description: "A page of gift ideas for every budget, with what each one costs and how to order it.", menu: true }));
  const refused = await t.editor.editRevert(owner, { page: "/alpha", pointer: "/menu" });
  assert.deepEqual([refused.isError, refused.text], [true, FULL]);
  assert.deepEqual(said(await menu(t, "Foxtrot", "/menu", { label: "Foxtrot" })), [FULL]);
  assert.deepEqual(said(await menu(t, "Alpha", "/menu", { label: "Alpha" })), [FULL]);
  ok(await save(t, "/title", "Help and answers"));
});

test("a page taken back into a full menu is refused in plain words, and the draft still saves", async () => {
  const t = menuSite(heads, { "src/content/pages/foxtrot.json": menuFile("Foxtrot", null) });
  ok(await menu(t, "Alpha", "/menu", null));
  ok(await menu(t, "Foxtrot", "/menu", { label: "Foxtrot" }));
  const before = (await state(t)).draft.edits;
  const refused = await t.editor.editRevert(owner, { page: "/alpha", pointer: "/menu" });
  assert.deepEqual([refused.isError, refused.text], [true, FULL]);
  assert.deepEqual((await state(t)).draft.edits, before);
  ok(await save(t, "/title", "Help and answers"));
  // With room again it comes back.
  ok(await menu(t, "Foxtrot", "/menu", null));
  ok(await t.editor.editRevert(owner, { page: "/alpha", pointer: "/menu" }));
  assert.deepEqual(await inMenu(t), heads);
});

test("a page that shows only in the footer goes back in the menu while the top is full", async () => {
  const t = menuSite(heads, { "src/content/pages/foxtrot.json": menuFile("Foxtrot", 90, ["footer"]) });
  ok(await menu(t, "Foxtrot", "/menu", null));
  ok(await menu(t, "Foxtrot", "/menu", { label: "Foxtrot" }));
  assert.equal((await state(t)).draft.count, 0);
  // One that shows at the top still needs room there.
  ok(await menu(t, "Alpha", "/menu", null));
  const golf = menuSite(heads, { "src/content/pages/golf.json": menuFile("Golf", null) });
  assert.deepEqual(said(await menu(golf, "Golf", "/menu", { label: "Golf" })), [FULL]);
});

test("the example a kind ships with is never offered as taken out, nor put back", async () => {
  const person = (name: string) => page({ name, role: "Baker", status: "archived", order: 1 });
  const t = make({ "src/content/collections/team/example.json": person("Pat Example"), "src/content/collections/team/sam-reyes.json": person("Sam Reyes"), "src/content/pages/help.json": page({ ...JSON.parse(helpFile()), blocks: [{ type: "hero", content: { title: "Help" } }, { type: "team", content: { heading: "Who we are" } }] }) });
  assert.deepEqual((await state(t)).collections?.find((entry) => entry.kind === "team")?.takenOut, [{ key: "team/sam-reyes", name: "Sam Reyes" }]);
  assert.deepEqual(said(await t.editor.itemSave(owner, { action: "restore-doc", item: "team/example" })), ["That team member isn't taken out."]);
});

test("a review taken out in an earlier publish goes back only with the owner's tick", async () => {
  const review = page({ quote: "They fixed the oven the same day and were kind about it.", name: "Jo Marsh", status: "archived", order: 1 });
  const t = make({ "src/content/collections/testimonials/jo-marsh.json": review }, { reviews: true });
  assert.deepEqual(said(await t.editor.itemSave(owner, { action: "restore-doc", item: "testimonials/jo-marsh" })), ["Tick the box to say these are a real customer's words."]);
  assert.equal((await state(t)).draft.count, 0);
  ok(await t.editor.itemSave(owner, { action: "restore-doc", item: "testimonials/jo-marsh", consent: true }));
  assert.equal((await state(t)).draft.count, 1);
});

test("a new button's words and place saved together are one change: one Undo, or nothing at all", async () => {
  const t = make();
  ok(await addButton(t, 1, button("/help")));
  const now = async () => {
    const added = rowOf(await state(t), 1)?.added[0];
    return [added?.fields[0].value, added?.href];
  };
  const href = "/blocks/1/content/buttons/@1/action/href";
  assert.deepEqual(said(await save(t, href, null, { label: "Read them all", spot: { page: "/help", block: 9 } })), ["That spot isn't on that page any more."]);
  assert.deepEqual(await now(), ["See the answers", "/help"], "a refused place keeps the old words");
  assert.deepEqual(said(await save(t, href, "https://example.org/x", { label: " " })), ["This line can't be empty."]);
  assert.deepEqual(await now(), ["See the answers", "/help"], "refused words keep the old place");
  ok(await save(t, href, null, { label: "Read them all", spot: { page: "/help", block: 1 } }));
  assert.deepEqual(await now(), ["Read them all", "/help#questions-we-hear"]);
  assert.equal((await state(t)).history?.undo, "button on Help");
  await t.editor.editHistory(owner, "undo");
  assert.deepEqual(await now(), ["See the answers", "/help"]);
  assert.deepEqual(said(await save(t, "/blocks/2/content/action/href", "/help", { label: "Hello" })), ["Say which button to change."]);
});

test("a spot whose address is still going live waits for it, in words that say so", async () => {
  const t = make();
  ok(await save(t, "/blocks/2/content/action/href", null, { spot: { page: "/help", block: 1 } }));
  const review = (await t.editor.editReview(owner)).data as EditReviewData;
  const published = await t.editor.publish(review.proposal, "test", owner);
  await t.editor.editPublished(owner, review.proposal, (published.data as { change: number }).change);
  const link = () => save(t, "/blocks/2/content/action/href", null, { spot: { page: "/help", block: 1 } });
  ok(await save(t, "/blocks/2/content/action/href", "https://example.org/x"));
  assert.deepEqual(said(await link()), ["Wait until your last publish is live, then send the link to that spot."]);
  t.github.merge(t.github.pulls.length);
  t.assets.commit = t.github.pulls[t.github.pulls.length - 1]?.mergeCommitSha ?? null;
  await state(t);
  ok(await link());
});
