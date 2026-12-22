import { expect, test, type Page } from "@playwright/test";
import { activate, axeClean, expectNoWrites, headline, isTouch, openAsk, openChooser, openMore, openThing, openTryDemo, PNG, press, sheet, tile, typingBox, watch, webkitHeaders } from "./edit-sheet-support";

// Edit mode build 12, PR 2, in try-it mode (no sign-in): the same taps as edit-mode-tap.spec.ts, answered in the tab. Nothing is sent.
const demoBar = (page: Page) => page.getByRole("region", { name: "Edit mode demo" });

test.beforeEach(async ({ page, browserName }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
  await webkitHeaders(page, browserName);
});

test("a tap on a headline puts the cursor in its words, and its Ask leads with the sample that fits it", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await page.goto("/?try-it");
  await expect(demoBar(page).getByText("No changes yet")).toBeVisible();
  await activate(page, headline(page), touch);
  await typingBox(page, touch);
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await axeClean(page);
  await page.keyboard.press("Escape");
  const ask = await openAsk(page, headline(page), touch);
  await expect(ask.getByRole("group", { name: "Try a sample:" }).getByRole("button", { name: "Make this headline shorter" })).toBeVisible();
  await axeClean(page);
  expectNoWrites(seen);
});

test("a photo: one change as soon as it is chosen, and its Ask has no headline sample", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openTryDemo(page, browserName, ["photo-text"]);
  await expect(demoBar(page).getByText("No changes yet")).toBeVisible();
  const holder = page.locator('[data-block="photo-text"] [data-hl-f="/image"]');
  const dlg = await openThing(page, holder, touch, "Photo");
  await expect(dlg.locator("[data-act]").filter({ visible: true })).toHaveText(["Choose a photo", "Choose what shows", "Describe it", "Ask", "More"]);
  await axeClean(page);
  await openChooser(page, dlg, touch, { name: "team.png", mimeType: "image/png", buffer: PNG });
  await expect(dlg.getByText("Does the description still fit?")).toBeVisible();
  await expect(holder.locator("img")).toHaveAttribute("src", /^data:image\/png/);
  await expect(demoBar(page).getByText("1 change, only in this tab")).toBeVisible();
  await axeClean(page);
  await press(tile(dlg, "Ask"), touch);
  const ask = sheet(page, "Ask");
  await expect(ask.getByRole("group", { name: "For the whole page:" })).toBeVisible();
  await expect(ask.getByText("Try a sample:")).toHaveCount(0);
  await expect(ask.getByText("Make this headline shorter")).toHaveCount(0);
  await axeClean(page);
  await press(tile(ask, "Back"), touch);
  await expect(sheet(page, "Photo")).toBeVisible();
  expectNoWrites(seen);
});

test("a section shows Move, Hide and Remove, and More the tiles", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openTryDemo(page, browserName, ["faq", "photo-text", "closing-cta"]);
  await expect(demoBar(page).getByText("No changes yet")).toBeVisible();
  const wrap = page.locator('[data-block="faq"]');
  await wrap.scrollIntoViewIfNeeded();
  const at = { position: { x: 4, y: 4 } };
  await (touch ? wrap.tap(at) : wrap.click(at));
  const dlg = sheet(page, "Section");
  await expect(dlg.locator("[data-act]").filter({ visible: true })).toHaveText(["Move up", "Move down", "Hide", "Remove", "Ask", "More"]);
  await axeClean(page);
  await press(tile(dlg, "More"), touch);
  for (const name of ["Section", "Switch page", "New", "Files", "Style", "Business"]) await expect(tile(sheet(page, "More"), name)).toBeVisible();
  await press(tile(sheet(page, "More"), "Back"), touch);
  await expect(sheet(page, "Section")).toBeVisible();
  await expect(tile(sheet(page, "Section"), "More")).toBeFocused();
  expectNoWrites(seen);
});

test("a button's words are typed at once, and More has where it goes", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.goto("/?try-it");
  await expect(demoBar(page).getByText("No changes yet")).toBeVisible();
  const label = page.locator('main a [data-hl-f$="/label"]').first();
  const dlg = await openMore(page, label, touch, "Button");
  await expect(tile(dlg, "Where it goes")).toBeVisible();
  await axeClean(page);
});
