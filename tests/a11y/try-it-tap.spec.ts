import { expect, test, type Page } from "@playwright/test";
import { activate, axeClean, expectNoWrites, headline, isTouch, openChooser, openThing, openTryDemo, press, sheet, tile, typingBox, watch, webkitHeaders, fromChanges, makePng, toReview, openSamples, editorHost } from "./edit-sheet-support";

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
  const ask = await openSamples(page, headline(page), touch);
  await expect(ask.getByRole("group", { name: "Try a sample:" }).getByRole("button", { name: /^Make this headline shorter/ })).toBeVisible();
  await axeClean(page);
  expectNoWrites(seen);
});

test("a photo: one change as soon as it is chosen, and its samples have none about a headline", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openTryDemo(page, browserName, ["photo-text"]);
  await expect(demoBar(page).getByText("No changes yet")).toBeVisible();
  const holder = page.locator('[data-block="photo-text"] [data-hl-f="/image"]');
  const dlg = await openThing(page, holder, touch, "Photo");
  await expect(dlg.locator(".sbody [data-act]").filter({ visible: true })).toHaveText(["Choose a photo", "Choose what shows", "Describe it", "More"]);
  await axeClean(page);
  await openChooser(page, dlg, touch, { name: "team.png", mimeType: "image/png", buffer: makePng(1200, 900) });
  await expect(dlg.getByText("Does the description still fit?")).toBeVisible();
  await expect(holder.locator("img")).toHaveAttribute("src", /^data:image\/png/);
  await expect(demoBar(page).getByText("1 change", { exact: true })).toBeVisible();
  await axeClean(page);
  await press(editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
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
  const dlg = sheet(page, "This part of the page");
  await expect(dlg.locator(".sbody [data-act]").filter({ visible: true })).toHaveText(["Move up", "Move down", "Duplicate", "Hide", "Remove", "Add a button", "More"]);
  await axeClean(page);
  await press(tile(dlg, "More"), touch);
  for (const name of ["Switch page", "New", "Files", "Style", "Business"]) await expect(tile(sheet(page, "More"), name)).toBeVisible();
  await press(tile(sheet(page, "More"), "Back"), touch);
  await expect(sheet(page, "This part of the page")).toBeVisible();
  await expect(tile(sheet(page, "This part of the page"), "More")).toBeFocused();
  expectNoWrites(seen);
});

test("a button's words are typed at once, with where it goes beside Done", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.goto("/?try-it");
  await expect(demoBar(page).getByText("No changes yet")).toBeVisible();
  const label = page.locator('main a [data-hl-f$="/label"]').first();
  await activate(page, label, touch);
  await typingBox(page, touch);
  await axeClean(page);
  await press(page.getByRole("button", { name: /^Where it goes: / }), touch);
  const goes = sheet(page, "Change where it goes");
  await expect(goes).toBeVisible();
  // An address typed without its https:// just works.
  await goes.getByLabel("Web address").fill("orders.example.com/order");
  await press(goes.getByRole("button", { name: "Use this address" }), touch);
  await expect(goes).toBeHidden();
  await expect(page.locator('main a:has([data-hl-f$="/label"])').first()).toHaveAttribute("href", "https://orders.example.com/order");
  await expect(demoBar(page).getByText("1 change", { exact: true })).toBeVisible();
});

test("words that are too long: one prepared shorter version, marked as a sample where it opens", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await page.goto("/?try-it");
  await expect(demoBar(page).getByText("No changes yet")).toBeVisible();
  await activate(page, headline(page), touch);
  const box = await typingBox(page, touch);
  await box.press("Control+A");
  await page.keyboard.insertText("Fresh bread baked every morning ".repeat(8));
  await expect(page.getByText(/^\d+ letters too many$/)).toBeVisible();
  await expect(page.getByText("Sample. On your own site this uses 1 of your monthly asks.", { exact: true })).toBeVisible();
  await press(page.getByRole("button", { name: "Shorten it for me" }), touch);
  await expect(page.getByRole("group", { name: "Shorter versions" }).getByText("Sample answer", { exact: true })).toBeVisible();
  const shorter = page.getByRole("group", { name: "Shorter versions" }).getByRole("button");
  await expect(shorter).toHaveCount(1);
  // The version wraps inside its button, and the help is under the buttons, not beside them.
  expect(await shorter.evaluate((b) => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0);
  const help = (await page.getByRole("button", { name: "Shorten it for me" }).boundingBox())!;
  const done = (await page.getByRole("button", { name: "Done" }).boundingBox())!;
  expect(help.y + help.height <= done.y || help.y >= done.y + done.height).toBe(true);
  await axeClean(page);
  await press(shorter, touch);
  await expect(page.getByText(/^(\d+ letters?|No letters) left$/)).toBeVisible();
  await press(page.getByRole("button", { name: "Done" }), touch);
  await expect(headline(page)).toHaveText(/^Fresh bread baked/);
  expectNoWrites(seen);
});

test("the demo's bar: Demo, the count, Undo and Publish, which says where publishing is; Reset brings the hint back", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await page.goto("/?try-it");
  const bar = demoBar(page);
  await expect(bar.getByText("No changes yet")).toBeVisible();
  await expect(bar.getByRole("button")).toHaveText(["Quick changes", "Reset", "Exit"]);
  await expect(page.getByText("Tap to change", { exact: true })).toBeVisible();
  await activate(page, headline(page), touch);
  const box = await typingBox(page, touch);
  await box.press("Control+A");
  await page.keyboard.type("A demo headline");
  await page.keyboard.press("Enter");
  await expect(bar.getByText("Saved in this demo. Your real site does not change.")).toBeVisible();
  await expect(bar.getByRole("button")).toHaveText(["Quick changes", "1 change", "Undo", "Publish"]);
  await expect(page.getByText("Tap to change", { exact: true })).toHaveCount(0);
  const ready = await toReview(page, touch);
  await activate(page, ready.getByRole("button", { name: "Publish" }), touch);
  await expect(sheet(page, "This is a demo").getByText("On your own site, this is where your changes go live, in about five minutes.")).toBeVisible();
  await axeClean(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await Promise.all([page.waitForEvent("load"), fromChanges(page, "Reset", touch)]);
  await expect(bar.getByText("No changes yet")).toBeVisible();
  await expect(page.getByText("Tap to change", { exact: true })).toBeVisible();
  expectNoWrites(seen);
});

test("the first hint's label covers no words, at any phone width", async ({ page }) => {
  for (const width of [390, 360, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/blocks/sample?try-it");
    await expect(demoBar(page).getByText("No changes yet")).toBeVisible();
    const label = page.getByText("Tap to change", { exact: true });
    await expect(label).toBeVisible();
    const box = (await label.boundingBox())!;
    const covered = await page.evaluate((l) => {
      const out: string[] = [];
      document.querySelectorAll("[data-hl-f]").forEach((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const q of Array.from(range.getClientRects())) if (q.left < l.x + l.width && q.right > l.x && q.top + q.height * 0.2 < l.y + l.height && q.bottom - q.height * 0.2 > l.y) out.push(node.textContent ?? "");
      });
      return out;
    }, box);
    expect(covered, `${width} wide`).toEqual([]);
  }
});
