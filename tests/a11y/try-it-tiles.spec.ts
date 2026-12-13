import { expect, test } from "@playwright/test";
import { axeClean, changeWords, expectNoWrites, headline, isTouch, openScreen, order, press, sheet, tile, watch, webkitHeaders } from "./edit-sheet-support";

// Edit mode build 6, the tile sheet, in try-it mode (docs/superpowers/specs/2026-12-12-edit-mode-build-6-design.md, D8), at 390 wide with
// no sign-in: the tiles, Page (with the draft kept across pages), Style (swatches only, a refused one in words), Send (nothing sent), New.
const EVERY = "This shows on every page. A change here changes them all.";

test.describe("the tile sheet in try-it mode, at 390 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });

  test("a headline opens the tiles, Text types at once, and nothing is sent", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await headline(page).scrollIntoViewIfNeeded();
    await press(headline(page), touch);
    const dlg = sheet(page, "Headline");
    await expect(tile(dlg, "Text")).toBeFocused();
    for (const name of ["Section", "Page", "New", "Style"]) await expect(tile(dlg, name)).toBeVisible();
    await expect(tile(dlg, "Files")).toHaveCount(0);
    expect((await dlg.boundingBox())!.height).toBeLessThanOrEqual(844 * 0.52 + 1);
    await axeClean(page);
    await page.keyboard.press("Escape");
    await changeWords(page, headline(page), touch, "Demo words");
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    expectNoWrites(seen);
  });

  test("Page: another page keeps the draft and its count; This page's details are one form", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await changeWords(page, headline(page), touch, "Words that travel");
    await press(headline(page), touch);
    const pages = await openScreen(page, sheet(page), "Page", touch);
    await expect(pages.locator('[aria-current="page"]')).toHaveCount(1);
    await axeClean(page);
    await pages.getByRole("button", { name: /^Description for search:/ }).click();
    const form = sheet(page, "This page");
    await form.getByLabel("Description for search").fill("Too short");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form.getByRole("alert")).toContainText("50 to 160");
    await form.getByLabel("Description for search").fill("A description for search that is long enough to be kept, written in the demo.");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(bar.getByText("2 changes, only in this tab")).toBeVisible();

    await press(headline(page), touch);
    const again = await openScreen(page, sheet(page), "Page", touch);
    await again.getByRole("button", { name: "About", exact: true }).click();
    await expect(page).toHaveURL(/\/about\?try-it$/);
    await expect(bar.getByText("2 changes, only in this tab")).toBeVisible();
    // Reset clears the kept draft.
    await Promise.all([page.waitForEvent("load"), bar.getByRole("button", { name: "Reset" }).click()]);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await page.goto("/?try-it");
    await expect(bar.getByText("No changes yet")).toBeVisible();
  });

  test("a footer phone shows the every-page line on its tile screen", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
    const phone = page.locator('footer [data-hl-f="/phone"]');
    await phone.scrollIntoViewIfNeeded();
    await press(phone, touch);
    const dlg = sheet(page, "Phone number");
    await expect(dlg.getByText(EVERY)).toBeVisible();
    await axeClean(page);
  });

  test("Style: a swatch changes the color, a refused one says why, and there is no Other color", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await press(headline(page), touch);
    const style = await openScreen(page, sheet(page), "Style", touch);
    await expect(style.getByText(EVERY)).toBeVisible();
    await expect(style.getByLabel(/^Other /)).toHaveCount(0);
    await axeClean(page);
    const var0 = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim());
    await style.getByRole("button", { name: "Brand color: forest green (#1f6b3a)" }).click();
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim())).not.toBe(var0);
    await style.getByRole("button", { name: "Brand color: pale yellow (#f5e663)" }).click();
    await expect(style.getByRole("alert")).not.toBeEmpty();
    await axeClean(page);
    // A font is picked from a list that replaces the screen.
    await style.getByRole("button", { name: /^Headings:/ }).click();
    const fonts = sheet(page, "Headings font");
    await expect(fonts.getByText("New fonts show on the page once published.").first()).toBeVisible();
    await axeClean(page);
    await fonts.getByRole("button", { name: "Back", exact: true }).click();
    await expect(tile(sheet(page, "Headline"), "Style")).toBeFocused();
    expectNoWrites(seen);
  });

  test("a fixed image offers Send this to Huston Logic, and nothing is sent", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    // The demo redraws the page's sections as it starts, so the stand-in image goes in once it is up.
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
    await page.evaluate(() => {
      const wrap = document.querySelectorAll("[data-hl-page] > [data-hl-b]")[1]!;
      const img = document.createElement("img");
      img.id = "fixed-test-img";
      img.src = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
      img.alt = "";
      img.width = 240;
      img.height = 120;
      img.style.display = "block";
      wrap.prepend(img);
    });
    const img = page.locator("#fixed-test-img");
    await img.scrollIntoViewIfNeeded();
    await press(img, touch);
    const send = await openScreen(page, sheet(page, "Photo"), "Send this to Huston Logic", touch);
    await expect(send.getByText("On your own site, this sends your request to Huston Logic.")).toBeVisible();
    await send.getByLabel("What would you like Huston Logic to do?").fill("Change this picture, please.");
    await send.getByRole("button", { name: "Send this to Huston Logic" }).click();
    await expect(send.getByRole("status")).toContainText("On your own site");
    await axeClean(page);
    expectNoWrites(seen);
  });

  test("New adds a section", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const before = await order(page);
    await press(headline(page), touch);
    const view = await openScreen(page, sheet(page), "New", touch);
    await axeClean(page);
    await view.getByRole("button", { name: "Section", exact: true }).click();
    await sheet(page, "Add a section").getByRole("button", { name: /^Questions and answers/ }).click();
    await expect(page.locator('[data-hl-sect="new"]')).toHaveCount(1);
    expect((await order(page)).length).toBe(before.length + 1);
  });
});
