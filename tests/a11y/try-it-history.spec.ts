import { expect, test } from "@playwright/test";
import { activate, axeClean, changeWords, expectNoWrites, headline, isTouch, press, sheet, watch, webkitHeaders } from "./edit-sheet-support";

// Try-it mode, build 9 (F1 and F2) at 390 wide, no sign-in: the same Undo, Redo and change list as the owner's, kept in the tab.
// Nothing is sent to the owner's routes and nothing is written.
test.describe("the demo's Undo, Redo and change list, at 390 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });

  test("a change is a step; Undo and Redo name it; the list opens, shows it newest first and takes it back; nothing is sent", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await expect(bar.getByRole("button", { name: /^Undo/ })).toBeHidden();

    const hero = headline(page);
    const original = await hero.innerText();
    await changeWords(page, hero, touch, "A demo headline");
    await expect(hero).toHaveText("A demo headline");
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await expect(bar.getByRole("button", { name: "Undo: headline on Home" })).toBeVisible();
    await expect(bar.getByRole("button", { name: "Redo", exact: true })).toBeDisabled();

    // The count is a button: the list is newest first, with the page each is on and Take back.
    const second = page.locator('[data-block="highlights"] [data-hl-f="/heading"]').first();
    await changeWords(page, second, touch, "Another demo heading");
    await expect(bar.getByText("2 changes, only in this tab")).toBeVisible();
    await press(bar.getByRole("button", { name: "2 changes, only in this tab" }), touch);
    const list = sheet(page, "Your changes");
    await expect(list).toBeVisible();
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await expect(list.getByRole("listitem").first()).toContainText("Heading: Another demo heading");
    await expect(list.getByRole("listitem").first()).toContainText("Home");
    const sheetBox = await page.locator("dialog.sheet").boundingBox();
    expect(sheetBox!.height).toBeLessThanOrEqual(844 * 0.56);
    await axeClean(page);

    // A row is a link: on this page it outlines the thing.
    await press(list.getByRole("link", { name: /^Headline: A demo headline/ }), touch);
    await expect(list).toBeHidden();
    await expect(hero).toHaveAttribute("data-hl-found", "");

    // Take back the older row; the other stays.
    await press(bar.getByRole("button", { name: "2 changes, only in this tab" }), touch);
    await press(list.getByRole("button", { name: "Take back: Headline: A demo headline" }), touch);
    await expect(hero).toHaveText(original);
    await expect(second).toHaveText("Another demo heading");
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await page.keyboard.press("Escape");

    // Undo, Redo.
    await activate(page, bar.getByRole("button", { name: "Undo: took back headline on Home" }), touch);
    await expect(hero).toHaveText("A demo headline");
    await activate(page, bar.getByRole("button", { name: "Redo: took back headline on Home" }), touch);
    await expect(hero).toHaveText(original);
    await axeClean(page);
    expectNoWrites(seen);
  });

  test("the history goes with the visitor to another page and Reset clears it", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    // The editor boots after load: wait for its bar before the first tap.
    await expect(bar.getByText(/unpublished change|No changes yet|changes? only in this tab/).first()).toBeVisible();
    await changeWords(page, headline(page), touch, "Kept across pages");
    await expect(bar.getByRole("button", { name: "Undo: headline on Home" })).toBeVisible();
    await page.goto("/about?try-it");
    await expect(bar.getByRole("button", { name: "Undo: headline on Home" })).toBeVisible();
    await press(bar.getByRole("button", { name: "1 change, only in this tab" }), touch);
    const list = sheet(page, "Your changes");
    await expect(list.getByRole("link", { name: /^Headline: Kept across pages, on Home$/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await press(bar.getByRole("button", { name: "Reset" }), touch);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await expect(bar.getByRole("button", { name: /^Undo/ })).toBeHidden();
  });
});
