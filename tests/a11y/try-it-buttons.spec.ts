// The demo's buttons (build 13, pull request 2): a button added under a section's words, sent to a spot on the page, its words changed and
// taken out again, all in the tab: nothing is sent and nothing is asked of /owner/.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, expectNoWrites, isTouch, chooseFile, openMore, openTryDemo, PDF, press, sheet, SITE, watch } from "./edit-sheet-support";

const block = (page: Page, type: string): Locator => page.locator(`[data-block="${type}"]`);

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test("a button is added, goes to a spot or a number, and comes out again, kept in the tab", async ({ page, browserName }, testInfo) => {
  test.slow();
  const touch = isTouch(testInfo);
  await openTryDemo(page, browserName, ["faq", "steps"]);
  const seen = watch(page);
  const more = await openMore(page, block(page, "faq").locator('[data-hl-f="/heading"]'), touch);
  await activate(page, more.getByRole("button", { name: "Add a button", exact: true }), touch);
  const form = sheet(page, "New button");
  await form.getByRole("textbox", { name: "What the button says" }).fill("Call the shop");
  await activate(page, form.getByRole("button", { name: "Where it goes", exact: true }), touch);
  const where = sheet(page, "Where it goes");
  await expect(where.getByRole("button", { name: "The demo", exact: true })).toBeVisible();
  await activate(page, where.getByRole("button", { name: /^Call (?:a|another) number$/ }), touch);
  const call = sheet(page, /^Call (?:a|another) number$/);
  await axeClean(page);
  await call.getByRole("textbox").first().fill("12");
  await activate(page, call.getByRole("button", { name: "Use this number", exact: true }), touch);
  await expect(call.getByRole("alert").filter({ hasText: /\S/ })).toHaveText("That doesn't look like a phone number. Use numbers, like 555 0142.");
  await call.getByRole("textbox").first().fill("(555) 014-2000");
  await activate(page, call.getByRole("button", { name: "Use this number", exact: true }), touch);
  await activate(page, sheet(page, "New button").getByRole("button", { name: "Save", exact: true }), touch);
  const strip = page.getByRole("button", { name: "New button, not published: Call the shop" });
  await expect(strip).toBeVisible();
  await activate(page, strip, touch);
  const again = sheet(page, "This button");
  await expect(again.getByRole("button", { name: "Where it goes: Calls 5550142000", exact: true })).toBeVisible();
  await activate(page, again.getByRole("button", { name: /^Where it goes/ }), touch);
  await activate(page, sheet(page, "Change where it goes").getByRole("button", { name: "A spot on a page", exact: true }), touch);
  await activate(page, sheet(page, "Pick the page").getByRole("button", { name: "Try demo", exact: true }), touch);
  await activate(page, sheet(page, "A spot on Try demo").getByRole("button").filter({ hasNotText: /^(Back|Close)$/ }).last(), touch);
  await activate(page, sheet(page, "This button").getByRole("button", { name: "Save", exact: true }), touch);
  await expect(strip).toBeVisible();
  await activate(page, strip, touch);
  await expect(sheet(page, "This button").getByRole("button", { name: /^Where it goes: Try demo, at / })).toBeVisible();
  await activate(page, sheet(page, "This button").getByRole("button", { name: "Remove this button", exact: true }), touch);
  await expect(strip).toHaveCount(0);
  expectNoWrites(seen);
});

test("a page moves in the demo's menu and comes out of it, kept in the tab", async ({ page, browserName }, testInfo) => {
  test.skip(SITE.fixedMenu, "this site's menu is code");
  const touch = isTouch(testInfo);
  await openTryDemo(page, browserName, ["faq"]);
  const seen = watch(page);
  const more = await openMore(page, block(page, "faq").locator('[data-hl-f="/heading"]'), touch);
  await activate(page, more.getByRole("button", { name: "Switch page", exact: true }), touch);
  await activate(page, sheet(page, "Switch page").getByRole("button", { name: "Your menu", exact: true }), touch);
  const menu = sheet(page, "Your menu");
  await axeClean(page);
  await activate(page, menu.getByRole("button", { name: /^Move later: / }).and(menu.locator(":not([aria-disabled=true])")).first(), touch);
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("1 change", { exact: true })).toBeAttached();
  await activate(page, menu.getByRole("switch").and(menu.locator('[aria-checked="true"]')).first(), touch);
  await expect(menu.locator('[role="switch"][aria-checked="false"]').first()).toBeVisible();
  expectNoWrites(seen);
});

test("a PDF added in the demo can be where a button goes, kept in the tab", async ({ page, browserName }, testInfo) => {
  test.slow();
  const touch = isTouch(testInfo);
  await openTryDemo(page, browserName, ["steps"]);
  const seen = watch(page);
  // Nothing is tapped before the editor is up: a press on the button before then would follow its link.
  await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
  await activate(page, block(page, "steps").locator('[data-hl-f="/buttons/0/action/label"]'), touch);
  await activate(page, page.getByRole("button", { name: /^Where it goes: / }), touch);
  await activate(page, sheet(page, "Change where it goes").getByRole("button", { name: "One of your files", exact: true }), touch);
  await activate(page, sheet(page, "One of your files").getByRole("button", { name: "Add a file", exact: true }), touch);
  const chooser = page.waitForEvent("filechooser");
  await press(sheet(page, "Files").getByRole("button", { name: "Add a photo or file" }), touch);
  await chooseFile(page, await chooser, { name: "Price list.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(sheet(page, "Files").getByText("Price list.pdf").first()).toBeVisible();
  // Back goes to where the button goes, with the new file in the list.
  await activate(page, sheet(page, "Files").getByRole("button", { name: "Back", exact: true }), touch);
  await activate(page, sheet(page, "One of your files").getByRole("button", { name: "Price list.pdf", exact: true }), touch);
  await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("1 change", { exact: true })).toBeAttached();
  expectNoWrites(seen);
});

test("a new button's words are still there after a file is added for it", async ({ page, browserName }, testInfo) => {
  test.slow();
  const touch = isTouch(testInfo);
  await openTryDemo(page, browserName, ["faq"]);
  const seen = watch(page);
  const more = await openMore(page, block(page, "faq").locator('[data-hl-f="/heading"]'), touch);
  await activate(page, more.getByRole("button", { name: "Add a button", exact: true }), touch);
  await sheet(page, "New button").getByRole("textbox", { name: "What the button says" }).fill("See our price list");
  await activate(page, sheet(page, "New button").getByRole("button", { name: "Where it goes", exact: true }), touch);
  await activate(page, sheet(page, "Where it goes").getByRole("button", { name: "One of your files", exact: true }), touch);
  await activate(page, sheet(page, "One of your files").getByRole("button", { name: "Add a file", exact: true }), touch);
  const chooser = page.waitForEvent("filechooser");
  await press(sheet(page, "Files").getByRole("button", { name: "Add a photo or file" }), touch);
  await chooseFile(page, await chooser, { name: "Price list.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(sheet(page, "Files").getByText("Price list.pdf").first()).toBeVisible();
  await activate(page, sheet(page, "Files").getByRole("button", { name: "Back", exact: true }), touch);
  await activate(page, sheet(page, "One of your files").getByRole("button", { name: "Price list.pdf", exact: true }), touch);
  await expect(sheet(page, "New button").getByRole("textbox", { name: "What the button says" })).toHaveValue("See our price list");
  await activate(page, sheet(page, "New button").getByRole("button", { name: "Save", exact: true }), touch);
  await expect(page.getByRole("button", { name: "New button, not published: See our price list" })).toBeVisible();
  // Its words and its place changed in one Save are one step to undo.
  await activate(page, page.getByRole("button", { name: "New button, not published: See our price list" }), touch);
  await sheet(page, "This button").getByRole("textbox", { name: "What the button says" }).fill("Call the shop");
  await activate(page, sheet(page, "This button").getByRole("button", { name: /^Where it goes/ }), touch);
  await activate(page, sheet(page, "Change where it goes").getByRole("button", { name: "The demo", exact: true }), touch);
  await activate(page, sheet(page, "This button").getByRole("button", { name: "Save", exact: true }), touch);
  await expect(page.getByRole("button", { name: "New button, not published: Call the shop" })).toBeVisible();
  await page.keyboard.press("Escape");
  await activate(page, page.getByRole("button", { name: /^Undo/ }), touch);
  await activate(page, page.getByRole("button", { name: "New button, not published: See our price list" }), touch);
  await expect(sheet(page, "This button").getByRole("button", { name: "Where it goes: The file Price list.pdf", exact: true })).toBeVisible();
  expectNoWrites(seen);
});

test("a page this tab put in the demo's menu can be renamed there, and its changes are named as the editor names them", async ({ page, browserName }, testInfo) => {
  test.skip(SITE.fixedMenu, "this site's menu is code");
  const touch = isTouch(testInfo);
  await openTryDemo(page, browserName, ["faq"]);
  const seen = watch(page);
  const more = await openMore(page, block(page, "faq").locator('[data-hl-f="/heading"]'), touch);
  await activate(page, more.getByRole("button", { name: "Switch page", exact: true }), touch);
  await activate(page, sheet(page, "Switch page").getByRole("button", { name: "Your menu", exact: true }), touch);
  const menu = sheet(page, "Your menu");
  await activate(page, menu.getByRole("switch", { name: /^In the menu: (?:Yes|No), Try demo$/ }), touch);
  await activate(page, menu.getByRole("button", { name: "Change its name: Try demo", exact: true }), touch);
  await sheet(page, "Name in the menu").getByRole("textbox").first().fill("Try me");
  await activate(page, sheet(page, "Name in the menu").getByRole("button", { name: "Save", exact: true }), touch);
  await expect(menu.getByRole("heading", { name: "Try me", exact: true })).toBeVisible();
  await activate(page, menu.getByRole("button", { name: "Move earlier: Try me", exact: true }), touch);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^Undo/ })).toHaveAccessibleName(/the order of your menu/);
  await activate(page, page.getByRole("region", { name: "Edit mode demo" }).getByRole("button", { name: /^2 changes/ }), touch);
  await expect(sheet(page, "Your changes").getByText("The order of your menu", { exact: true })).toBeVisible();
  await expect(sheet(page, "Your changes").getByText("Put in the menu: Try me", { exact: true })).toBeVisible();
  expectNoWrites(seen);
});
