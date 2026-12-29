import assert from "node:assert/strict";
import { test } from "node:test";
import { BRAND_FIXED_MESSAGE } from "../../src/settings/brand-fixed.ts";
import { BRAND_TARGET, operationsFor, type EditReviewData, type EditSaveData, type EditStateData } from "./edit-mode/drafts.ts";
import { MENU_FIXED_MESSAGE } from "../../src/settings/menu-fixed.ts";
import { SITE, seedSite } from "./test-support.ts";
import { makeUploadsEditor, OWNER, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
const page = (value: object) => JSON.stringify(value, null, 2) + "\n";
const LONG = "We build and repair garden furniture in our own workshop, and every piece is guaranteed.";
const about = page({
  path: "/about",
  title: "About",
  description: "About the shop, who works in it and what we make there every week.",
  status: "live",
  menu: { label: "About", order: 5, places: ["header"] },
  blocks: [
    { type: "hero", content: { title: "About us", eyebrow: "Our story" } },
    { type: "photo-text", content: { image: { src: "/images/team.png", alt: "The whole team outside the shop" }, heading: "Who we are", paragraphs: [{ text: "We have been here a while." }], action: { label: "Get in touch", href: "/contact" } } },
  ],
});
const plain = page({
  path: "/plain",
  title: "A plain page",
  description: "A page that is not in the menu and has a long enough description for search.",
  status: "live",
  blocks: [{ type: "hero", content: { title: "Plain" } }],
});

const make = (config: Parameters<typeof makeUploadsEditor>[0] extends infer O ? (O extends { config?: infer C } ? C : never) : never = {}): UploadsEditor =>
  makeUploadsEditor({ github: seedSite({ "src/content/pages/about.json": about, "src/content/pages/plain.json": plain }), config: { fixedMenu: SITE.fixedMenu, ...config } });
const save = (t: UploadsEditor, target: string, pointer: string, value: unknown) => t.editor.editSave(owner, { page: target, pointer, value });
const state = async (t: UploadsEditor, path: string): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, path);
  assert.ok(result.data, result.text);
  return result.data;
};
const problems = (result: { data: unknown }): string[] => (result.data as { problems: string[] }).problems;
const ok = (result: { isError?: boolean; text: string }): void => assert.equal(result.isError, undefined, result.text);

test("a search title, description and menu name on a live page are accepted and become set operations", async () => {
  const t = make();
  ok(await save(t, "/about", "/title", "About our shop"));
  ok(await save(t, "/about", "/description", LONG));
  // This site's menu setting decides: a fixed menu refuses the name with the one message, any other site saves it.
  if (SITE.fixedMenu) {
    const refused = await save(t, "/about", "/menu/label", "The shop");
    assert.equal(refused.isError, true);
    assert.deepEqual(problems(refused), [MENU_FIXED_MESSAGE]);
  } else ok(await save(t, "/about", "/menu/label", "The shop"));
  const s = await state(t, "/about");
  const menuRows = SITE.fixedMenu ? [] : [["/menu/label", "Name in the menu", "About"]];
  assert.equal(s.draft.count, 2 + menuRows.length);
  assert.deepEqual(s.draft.edits.map((e) => [e.pointer, e.label, e.before]), [
    ["/title", "Title on Google", "About"],
    ["/description", "The line under the title", "About the shop, who works in it and what we make there every week."],
    ...menuRows,
  ]);
  assert.deepEqual(operationsFor({ edits: s.draft.edits, layouts: {}, pages: {} }), [
    { op: "set", page: "/about", pointer: "/title", value: "About our shop" },
    { op: "set", page: "/about", pointer: "/description", value: LONG },
    ...(SITE.fixedMenu ? [] : [{ op: "set", page: "/about", pointer: "/menu/label", value: "The shop" }]),
  ]);
  assert.equal(t.github.pulls.length, 0);
});

test("a description of 30 characters, a title over 60 and a menu name over 24 are refused", async () => {
  const t = make();
  const short = await save(t, "/about", "/description", "x".repeat(30));
  assert.equal(short.isError, true);
  assert.match(problems(short)[0], /The line under the title.*50 to 160/);
  assert.equal((await save(t, "/about", "/description", "x".repeat(161))).isError, true);
  assert.equal((await save(t, "/about", "/title", "x".repeat(61))).isError, true);
  assert.equal((await save(t, "/about", "/title", "   ")).isError, true);
  assert.equal((await save(t, "/about", "/menu/label", "x".repeat(25))).isError, true);
  assert.equal((await save(t, "/about", "/title", 4)).isError, true);
  assert.equal((await state(t, "/about")).draft.count, 0);
});

test("a title that another page already uses is refused in the owner's words", async () => {
  const t = make();
  const repeated = await save(t, "/about", "/title", "A plain page");
  assert.equal(repeated.isError, true);
  assert.deepEqual(problems(repeated), ["Another page already uses this. Give this page its own."]);
  assert.equal((await state(t, "/about")).draft.count, 0);
});

test("the menu name is refused on a page with no menu entry, and meta is refused on a draft new page", async () => {
  const t = make();
  const none = await save(t, "/plain", "/menu/label", "Plain");
  assert.equal(none.isError, true);
  if (SITE.fixedMenu) assert.deepEqual(problems(none), [MENU_FIXED_MESSAGE]);
  else assert.match(problems(none)[0], /can't be changed here/);
  ok(await t.editor.pageSave(owner, { name: "Fresh", title: "Fresh page title", description: "A description for the fresh page that is long enough for search.", menu: false }));
  assert.equal((await save(t, "/fresh", "/title", "Another title")).isError, true);
});

test("the state answer lists the pages and the meta fields with the draft's values", async () => {
  const t = make();
  const before = await state(t, "/about");
  assert.deepEqual(before.pages?.[0], { path: "/", name: "Home" });
  assert.deepEqual(before.pages?.[1], { path: "/about", name: "About" });
  assert.ok(before.pages?.some((p) => p.path === "/plain" && p.name === "A plain page"));
  // The menu's own links, as published, for a tap on one; a site whose menu is code sends none.
  assert.deepEqual(before.menu?.filter((m) => m.path === "/about" || m.path === "/plain"), SITE.fixedMenu ? [] : [{ path: "/about", label: "About" }]);
  const menuFirst = before.pages?.findIndex((p) => p.path === "/about") ?? -1;
  const noMenu = before.pages?.findIndex((p) => p.path === "/plain") ?? -1;
  assert.ok(menuFirst < noMenu);
  assert.deepEqual(before.meta?.fields.map((f) => [f.pointer, f.label, f.value, f.kind === "text" ? [f.min, f.max] : null]), [
    ["/title", "Title on Google", "About", [1, 60]],
    ["/description", "The line under the title", "About the shop, who works in it and what we make there every week.", [50, 160]],
    ...(SITE.fixedMenu ? [] : [["/menu/label", "Name in the menu", "About", [1, 24]]]),
  ]);
  ok(await save(t, "/about", "/title", "About our shop"));
  const after = await state(t, "/about");
  assert.equal(after.meta?.fields[0].value, "About our shop");
  assert.deepEqual((await state(t, "/plain")).meta?.fields.map((f) => f.pointer), ["/title", "/description"]);
  // A new page asks for a menu entry only where the site's menu can change; a fixed menu refuses it with the one message.
  const withMenu = await t.editor.pageSave(owner, { name: "Fresh", title: "Fresh page title", description: "A description for the fresh page that is long enough for search.", menu: true });
  if (SITE.fixedMenu) {
    assert.equal(withMenu.isError, true);
    assert.deepEqual(problems(withMenu), [MENU_FIXED_MESSAGE]);
    ok(await t.editor.pageSave(owner, { name: "Fresh", title: "Fresh page title", description: "A description for the fresh page that is long enough for search.", menu: false }));
  } else ok(withMenu);
  const fresh = await state(t, "/fresh");
  assert.equal(fresh.meta, null);
  assert.ok(fresh.pages?.length);
  assert.equal((await state(t, "/nope")).meta, null);
  const status = await t.editor.editState(owner, null);
  assert.ok(status.data && status.data.pages === undefined && status.data.meta === undefined && status.data.brand === undefined);
});

test("a button's link to an existing page is accepted; a missing page, a non-button pointer and a long address are refused", async () => {
  const t = make();
  const good = await save(t, "/about", "/blocks/1/content/action/href", "/services");
  ok(good);
  const s = await state(t, "/about");
  assert.deepEqual(s.draft.edits[0], { page: "/about", pointer: "/blocks/1/content/action/href", value: "/services", before: "/contact", label: s.draft.edits[0].label });
  assert.match(s.draft.edits[0].label, /^Where a button goes$/);
  assert.deepEqual(operationsFor({ edits: s.draft.edits, layouts: {}, pages: {} }), [{ op: "set", page: "/about", pointer: "/blocks/1/content/action/href", value: "/services" }]);
  // An address typed without its https:// is stored with it (the one tidy, src/settings/tidy-address.ts).
  ok(await save(t, "/about", "/blocks/1/content/action/href", " orders.example.com/order"));
  assert.equal((await state(t, "/about")).draft.edits[0].value, "https://orders.example.com/order");
  ok(await save(t, "/about", "/blocks/1/content/action/href", "HTTPS://example.com/order"));
  assert.equal((await state(t, "/about")).draft.edits[0].value, "https://example.com/order");
  const missing = await save(t, "/about", "/blocks/1/content/action/href", "/nowhere");
  assert.equal(missing.isError, true);
  assert.deepEqual(problems(missing), ["That page isn't on your site. Pick one of your pages."]);
  for (const pointer of ["/blocks/1/content/heading/href", "/blocks/0/content/title/href", "/blocks/1/content/image/href", "/blocks/9/content/action/href"]) {
    const refused = await save(t, "/about", pointer, "/services");
    assert.equal(refused.isError, true, pointer);
    assert.match(problems(refused)[0], /can't be changed here/);
  }
  assert.equal((await save(t, "/about", "/blocks/1/content/action/href", `https://example.com/${"a".repeat(300)}`)).isError, true);
  assert.equal((await save(t, "/about", "/blocks/1/content/action/href", 5)).isError, true);
  assert.equal((await state(t, "/about")).draft.count, 1);
  ok(await save(t, "/about", "/blocks/1/content/action/href", "https://example.com/menu"));
  assert.equal((await state(t, "/about")).draft.edits[0].value, "https://example.com/menu");
});

test("a link edit in a removed section is not counted or published, and comes back with it", async () => {
  const t = make();
  ok(await save(t, "/about", "/blocks/1/content/action/href", "/services"));
  const removed = await t.editor.layoutSave(owner, { page: "/about", action: "remove", block: "1" });
  ok(removed);
  assert.equal((removed.data as { count: number }).count, 1);
  assert.deepEqual(operationsFor({ edits: (await state(t, "/about")).draft.edits, layouts: { "/about": [{ from: 0 }, { from: 1, removed: true }] }, pages: {} }).map((op) => (op as { op: string }).op), ["remove_block"]);
});

test("a link on a section the owner added is folded into the section the way its words are", async () => {
  const t = make();
  const added = await t.editor.layoutSave(owner, { page: "/about", action: "add", after: "1", type: "closing-cta" });
  ok(added);
  const id = (added.data as { id?: string }).id;
  assert.ok(id);
  ok(await save(t, "/about", `/blocks/${id}/content/action/href`, "/services"));
  ok(await save(t, "/about", `/blocks/${id}/content/action/label`, "See services"));
  const s = await state(t, "/about");
  const block = s.page?.blocks.find((b) => b.index === id);
  assert.ok(block);
  const operations = operationsFor({ edits: s.draft.edits, layouts: { "/about": [{ from: 0 }, { from: 1 }, { id: id.slice(1), type: "closing-cta", content: { action: { label: "x", href: "/contact" } } }] }, pages: {} });
  const insert = operations.find((op) => (op as { op: string }).op === "insert_block") as { block: { content: { action: { label: string; href: string } } } };
  assert.deepEqual(insert.block.content.action, { label: "See services", href: "/services" });
  assert.equal(operations.filter((op) => (op as { op: string }).op === "set").length, 0, "a new section makes no set");
  assert.equal((await save(t, "/about", "/blocks/@zzzzzz/content/action/href", "/services")).isError, true);
  const review = await t.editor.editReview(owner);
  ok(review);
  assert.match((review.data as EditReviewData).changeList, /services/);
});

test("a brand color is accepted, shows in the state's palette, and becomes set_brand_color", async () => {
  const t = make();
  const first = await state(t, "/");
  assert.equal(first.brand?.fixed, false);
  assert.deepEqual(first.brand?.colors, { brand: "#1e4fa3", accent: "#9a3412" });
  assert.deepEqual(first.brand?.fonts, { display: "outfit", body: "inter", accent: "newsreader" });
  assert.equal(first.brand?.logo, null);
  assert.deepEqual(first.brand?.fontOptions.display[0], { id: "outfit", name: "Outfit", file: "/_edit-fonts/display-outfit.woff2" });
  assert.equal((first.brand?.approved.brand.length ?? 0) + (first.brand?.swatches.brand.length ?? 0), 8);
  assert.equal((first.brand?.approved.accent.length ?? 0) + (first.brand?.swatches.accent.length ?? 0), 8);
  const saved = await save(t, BRAND_TARGET, "/colors/brand", "#1F6B3A");
  ok(saved);
  assert.equal((saved.data as EditSaveData).count, 1);
  ok(await save(t, BRAND_TARGET, "/colors/accent", "#b91c1c"));
  const s = await state(t, "/");
  assert.equal(s.brand?.colors.brand, "#1f6b3a");
  assert.equal(s.brand?.palette.green, "#1f6b3a");
  assert.notEqual(s.brand?.palette.tint, first.brand?.palette.tint);
  assert.equal(s.brand?.palette.rust, "#b91c1c");
  assert.deepEqual(s.draft.edits.map((e) => [e.page, e.pointer, e.label, e.before]), [
    [BRAND_TARGET, "/colors/brand", "Brand color", "#1e4fa3"],
    [BRAND_TARGET, "/colors/accent", "Accent color", "#9a3412"],
  ]);
  assert.deepEqual(operationsFor({ edits: s.draft.edits, layouts: {}, pages: {} }), [
    { op: "set_brand_color", role: "brand", value: "#1f6b3a" },
    { op: "set_brand_color", role: "accent", value: "#b91c1c" },
  ]);
});

test("a font is accepted, one not on the list is refused, and the state shows it", async () => {
  const t = make();
  ok(await save(t, BRAND_TARGET, "/fonts/display", "manrope"));
  ok(await save(t, BRAND_TARGET, "/fonts/accent", "lora"));
  const s = await state(t, "/");
  assert.deepEqual(s.brand?.fonts, { display: "manrope", body: "inter", accent: "lora" });
  assert.deepEqual(operationsFor({ edits: s.draft.edits, layouts: {}, pages: {} }), [
    { op: "set_font", role: "display", font: "manrope" },
    { op: "set_font", role: "accent", font: "lora" },
  ]);
  const wrong = await save(t, BRAND_TARGET, "/fonts/body", "comic-sans");
  assert.equal(wrong.isError, true);
  assert.match(problems(wrong).join(" "), /not a body font this site offers/);
  assert.equal((await save(t, BRAND_TARGET, "/fonts/body", "newsreader")).isError, true, "a font of another role is not on this role's list");
  assert.equal((await save(t, BRAND_TARGET, "/fonts/other", "x")).isError, true);
  assert.equal((await save(t, BRAND_TARGET, "/colors/green", "#000000")).isError, true);
});

test("a color that is hard to read is refused with the operation's own words and a nearest shade", async () => {
  const t = make();
  const refused = await save(t, BRAND_TARGET, "/colors/brand", "#f5e663");
  assert.equal(refused.isError, true);
  assert.match(problems(refused).join(" "), /too hard to read/);
  assert.match(problems(refused).join(" "), /Try #[0-9a-f]{6}/);
  const accent = await save(t, BRAND_TARGET, "/colors/accent", "#fb923c");
  assert.match(problems(accent).join(" "), /too hard to read/);
  const bad = await save(t, BRAND_TARGET, "/colors/brand", "blue");
  assert.match(problems(bad).join(" "), /is not a color/);
  assert.equal((await save(t, BRAND_TARGET, "/colors/brand", 12)).isError, true);
  assert.equal((await state(t, "/")).draft.count, 0);
  assert.equal((await state(t, "/")).brand?.colors.brand, "#1e4fa3");
});

test("a fixed-brand site refuses every brand edit with the one message, and says it is fixed", async () => {
  const t = make({ fixedBrand: true });
  assert.equal((await state(t, "/")).brand?.fixed, true);
  for (const [pointer, value] of [["/colors/brand", "#1f6b3a"], ["/colors/accent", "#b91c1c"], ["/fonts/display", "manrope"]] as const) {
    const refused = await save(t, BRAND_TARGET, pointer, value);
    assert.equal(refused.isError, true);
    assert.ok(problems(refused).join(" ").includes(BRAND_FIXED_MESSAGE));
  }
  assert.equal((await state(t, "/")).draft.count, 0);
});

test("this site's own brand setting decides: a color is refused with the one message when fixedBrand is true, and saved when it is false", async () => {
  const t = make({ fixedBrand: SITE.fixedBrand });
  assert.equal((await state(t, "/")).brand?.fixed, SITE.fixedBrand);
  const result = await save(t, BRAND_TARGET, "/colors/brand", "#1f6b3a");
  if (SITE.fixedBrand) {
    assert.equal(result.isError, true);
    assert.ok(problems(result).join(" ").includes(BRAND_FIXED_MESSAGE));
    assert.equal((await state(t, "/")).draft.count, 0);
  } else {
    ok(result);
    assert.equal((await state(t, "/")).draft.count, 1);
  }
});

test("brand changes need a preview: without the site's preview setting the save says so", async () => {
  const t = make({ workersSubdomain: null });
  const refused = await save(t, BRAND_TARGET, "/colors/brand", "#1f6b3a");
  assert.equal(refused.isError, true);
  assert.match(problems(refused).join(" "), /Brand changes need a preview first/);
});

test("revert takes meta, link and brand edits back out", async () => {
  const t = make();
  ok(await save(t, "/about", "/title", "About our shop"));
  ok(await save(t, "/about", "/blocks/1/content/action/href", "/services"));
  ok(await save(t, BRAND_TARGET, "/colors/brand", "#1f6b3a"));
  ok(await save(t, BRAND_TARGET, "/fonts/display", "manrope"));
  assert.equal((await state(t, "/about")).draft.count, 4);
  assert.equal((await t.editor.editRevert(owner, { page: BRAND_TARGET, pointer: "/colors/brand" })).data?.count, 3);
  assert.equal((await t.editor.editRevert(owner, { page: "/about", pointer: "/title" })).data?.count, 2);
  assert.equal((await t.editor.editRevert(owner, { page: "/about", pointer: "/blocks/1/content/action/href" })).data?.count, 1);
  assert.equal((await t.editor.editRevert(owner, { page: BRAND_TARGET, pointer: "/fonts/display" })).data?.count, 0);
  assert.equal((await state(t, "/about")).draft.edits.length, 0);
  assert.equal((await state(t, "/")).brand?.colors.brand, "#1e4fa3");
});

test("each edit counts once, and the summary counts brand as a detail and a meta edit's page as a page", async () => {
  const t = make();
  ok(await save(t, "/about", "/title", "About our shop"));
  ok(await save(t, BRAND_TARGET, "/colors/brand", "#1f6b3a"));
  const review = await t.editor.editReview(owner);
  ok(review);
  const data = review.data as EditReviewData;
  assert.equal(data.summary, "Edit mode: 2 changes on /about and 1 other detail");
  assert.match(data.changeList, /About our shop/);
  assert.match(data.changeList, /#1f6b3a|brand/i);
});

test("an edit goes stale when the live value moves on: a meta edit after the title changes, a brand edit after the color changes", async () => {
  const t = make();
  ok(await save(t, "/about", "/title", "About our shop"));
  ok(await save(t, BRAND_TARGET, "/colors/brand", "#1f6b3a"));
  const changedPage = { ...JSON.parse(about), title: "Changed in chat" };
  t.github.commitToMain({ "src/content/pages/about.json": JSON.stringify(changedPage, null, 2) + "\n" });
  const late = await save(t, "/about", "/description", LONG);
  assert.equal(late.isError, true);
  assert.match(problems(late)[0], /"Title on Google" on About has changed since you edited it/);
  const review = await t.editor.editReview(owner);
  assert.equal(review.isError, true);
  assert.match(review.text, /Title on Google/);
  await t.editor.editDiscard(owner);
  const brand = JSON.parse(t.github.filesOn("main")["src/content/brand.json"]) as { colors: Record<string, string> };
  ok(await save(t, BRAND_TARGET, "/colors/accent", "#b91c1c"));
  t.github.commitToMain({ "src/content/brand.json": JSON.stringify({ ...brand, colors: { ...brand.colors, rust: "#7c2d12" } }, null, 2) + "\n" });
  const brandLate = await t.editor.editReview(owner);
  assert.equal(brandLate.isError, true);
  assert.match(brandLate.text, /"Accent color" on your brand has changed since you edited it/);
});

test("review stores a proposal whose change list names the meta, link and brand changes, and publishing is possible", async () => {
  const t = make();
  ok(await save(t, "/about", "/title", "About our shop"));
  ok(await save(t, "/about", "/blocks/1/content/action/href", "/services"));
  ok(await save(t, BRAND_TARGET, "/fonts/display", "manrope"));
  const review = await t.editor.editReview(owner);
  ok(review);
  const data = review.data as EditReviewData;
  assert.match(data.changeList, /About our shop/);
  assert.match(data.changeList, /\/services/);
  assert.match(data.changeList, /manrope|Manrope/);
  assert.equal(data.summary, "Edit mode: 3 changes on /about and 1 other detail");
});
