import assert from "node:assert/strict";
import { test } from "node:test";
import { MENU_FIXED_MESSAGE } from "../../src/settings/menu-fixed.ts";
import { buildEditorConfig, type WorkerSiteConfig } from "../config.ts";
import { operationsFor, type EditStateData } from "./edit-mode/drafts.ts";
import { applyOperations } from "./operations.ts";
import { SITE, seedSite } from "./test-support.ts";
import { makeUploadsEditor, OWNER } from "./uploads-test-support.ts";

/**
 * The editor on a site with `fixedMenu` true: a page's menu name and a new page's menu entry are refused with one message,
 * nothing is proposed, and the draft's sheet offers neither. A site with it false (the default) changes menus as before.
 * The last test reads this site's real setting, so a port to a fixed-menu site tests the refusal and the template tests the change.
 */

const owner = { email: OWNER };
const page = (value: object) => JSON.stringify(value, null, 2) + "\n";
const about = page({
  path: "/about",
  title: "About",
  description: "About the shop, who works in it and what we make there every week.",
  status: "live",
  menu: { label: "About", order: 5, places: ["header"] },
  blocks: [{ type: "hero", content: { title: "About us" } }],
});
const make = (fixedMenu: boolean) => makeUploadsEditor({ github: seedSite({ "src/content/pages/about.json": about }), config: { fixedMenu } });
const save = (t: ReturnType<typeof make>, pointer: string, value: unknown) => t.editor.editSave(owner, { page: "/about", pointer, value });
const problems = (result: { data: unknown }): string[] => (result.data as { problems: string[] }).problems;
const state = async (t: ReturnType<typeof make>): Promise<EditStateData> => {
  const result = await t.editor.editState(owner, "/about");
  assert.ok(result.data, result.text);
  return result.data;
};
const NEW_PAGE = { name: "Fresh", title: "Fresh page title", description: "A description for the fresh page that is long enough for search." };

test("the message is the agreed words", () => {
  assert.equal(MENU_FIXED_MESSAGE, "On this site the menu is set by Huston Logic, so it cannot be changed here. Huston Logic can change it for you.");
});

test("fixedMenu: a menu name is refused with the message, the sheet offers none, and the page's other fields still save", async () => {
  const t = make(true);
  const refused = await save(t, "/menu/label", "The shop");
  assert.equal(refused.isError, true);
  assert.deepEqual(problems(refused), [MENU_FIXED_MESSAGE]);
  const s = await state(t);
  assert.equal(s.fixedMenu, true);
  assert.deepEqual(s.meta?.fields.map((f) => f.pointer), ["/title", "/description"]);
  assert.equal(s.draft.count, 0);
  const title = await save(t, "/title", "About our shop");
  assert.equal(title.isError, undefined, title.text);
  assert.equal((await state(t)).draft.count, 1);
});

test("fixedMenu: a new page cannot ask for a menu entry, and can be made without one", async () => {
  const t = make(true);
  const asked = await t.editor.pageSave(owner, { ...NEW_PAGE, menu: true });
  assert.equal(asked.isError, true);
  assert.deepEqual(problems(asked), [MENU_FIXED_MESSAGE]);
  const plain = await t.editor.pageSave(owner, { ...NEW_PAGE, menu: false });
  assert.equal(plain.isError, undefined, plain.text);
});

test("fixedMenu: the ask's apply path refuses a menu name too", async () => {
  const t = make(true);
  const result = await t.editor.editApplyAsk(owner, "/about", [{ pointer: "/menu/label", value: "The shop" }]);
  assert.equal(result.isError, true);
  assert.deepEqual(problems(result), [MENU_FIXED_MESSAGE]);
});

test("fixedMenu: set on /menu and add_page with a menu entry are refused by the editor's operations; everything else is as before", () => {
  const pages = new Map<string, unknown>([["/about", JSON.parse(about)]]);
  const docs = { items: new Map<string, unknown>(), settings: new Map<string, unknown>() };
  for (const pointer of ["/menu/label", "/menu/order", "/menu"]) {
    const refused = applyOperations(pages, [{ op: "set", page: "/about", pointer, value: pointer === "/menu" ? { label: "X", order: 1, places: ["header"] } : "X" }], docs, false, true);
    assert.equal(refused.ok, false, pointer);
    assert.ok(!refused.ok && refused.problems.join(" ").includes(MENU_FIXED_MESSAGE), pointer);
  }
  const withMenu = { path: "/new", title: "New", description: "A new page with a description that is long enough for search results.", status: "live", menu: { label: "New", order: 9, places: ["header"] }, blocks: [] };
  assert.equal(applyOperations(pages, [{ op: "add_page", page: withMenu }], docs, false, true).ok, false);
  const { menu: _menu, ...without } = withMenu;
  void _menu;
  assert.equal(applyOperations(pages, [{ op: "add_page", page: without }], docs, false, true).ok, true);
  assert.equal(applyOperations(pages, [{ op: "set", page: "/about", pointer: "/title", value: "About us" }], docs, false, true).ok, true);
  // With the setting off the same operations apply.
  assert.equal(applyOperations(pages, [{ op: "set", page: "/about", pointer: "/menu/label", value: "X" }], docs, false, false).ok, true);
  assert.equal(applyOperations(pages, [{ op: "add_page", page: withMenu }], docs, false, false).ok, true);
});

test("fixedMenu off: a menu name is a draft edit and becomes the set operation", async () => {
  const t = make(false);
  const saved = await save(t, "/menu/label", "The shop");
  assert.equal(saved.isError, undefined, saved.text);
  const s = await state(t);
  assert.equal(s.fixedMenu, false);
  assert.deepEqual(operationsFor({ edits: s.draft.edits, layouts: {}, pages: {} }), [{ op: "set", page: "/about", pointer: "/menu/label", value: "The shop" }]);
  const made = await t.editor.pageSave(owner, { ...NEW_PAGE, menu: true });
  assert.equal(made.isError, undefined, made.text);
});

test("buildEditorConfig reads fixedMenu from the site config, and a missing value is false", () => {
  const site = { domain: { url: "https://example.test", workerName: "x", previewHostSuffix: "x.workers.dev" }, business: { name: "X", tagline: "t" } } as unknown as WorkerSiteConfig;
  assert.equal(buildEditorConfig(site).fixedMenu, false);
  assert.equal(buildEditorConfig({ ...site, fixedMenu: false }).fixedMenu, false);
  assert.equal(buildEditorConfig({ ...site, fixedMenu: true }).fixedMenu, true);
});

test("this site's own setting decides: a menu name is refused with the message when fixedMenu is true, saved when it is false", async () => {
  const t = make(SITE.fixedMenu);
  const result = await save(t, "/menu/label", "The shop");
  if (SITE.fixedMenu) {
    assert.equal(result.isError, true);
    assert.deepEqual(problems(result), [MENU_FIXED_MESSAGE]);
  } else {
    assert.equal(result.isError, undefined, result.text);
  }
});
