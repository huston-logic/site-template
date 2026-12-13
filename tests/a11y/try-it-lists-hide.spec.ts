import { expect, test, type Page } from "@playwright/test";
import { axeClean, exampleItems, expectNoWrites, HEADLINE, isTouch, openScreen, openSheet, openTryDemo, press, watch } from "./edit-sheet-support";

// Edit mode build 10 (PR B, L2 and L3) in try-it mode, at 390 wide with no sign-in: add a step, take one out, move an item, hide a
// section and an item (a thin bar with Show again), and Undo. Everything stays in the tab; nothing is sent.
// The sections are the template's library blocks on a page the spec makes, so a site's own pages and words never matter.
const STEPS = exampleItems("steps", "steps");
const questions = (page: Page) => page.locator('[data-block="faq"] [data-hl-f$="/question"]');
const steps = (page: Page) => page.locator('[data-block="steps"] [data-hl-f$="/lead"]');

test.describe("lists and hiding in try-it mode, at 390 wide", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test("a fourth step is added, one is taken out and one is hidden, in a numbered list", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await openTryDemo(page, browserName, ["steps"]);
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await expect(steps(page)).toHaveCount(STEPS);
    await steps(page).nth(STEPS - 1).evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    const add = await openScreen(page, await openSheet(page, steps(page).nth(STEPS - 1), touch), "New", touch);
    await press(add.getByRole("button", { name: "Item in this list" }), touch);
    await expect(steps(page)).toHaveCount(STEPS + 1);
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    // The library's example list is at its minimum, so another item is added to leave room to take out one and hide one.
    await steps(page).nth(STEPS - 1).evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    const addAgain = await openScreen(page, await openSheet(page, steps(page).nth(STEPS - 1), touch), "New", touch);
    await press(addAgain.getByRole("button", { name: "Item in this list" }), touch);
    await expect(steps(page)).toHaveCount(STEPS + 2);
    await expect(bar.getByText("2 changes, only in this tab")).toBeVisible();
    await steps(page).nth(0).evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    const out = await openScreen(page, await openSheet(page, steps(page).nth(0), touch), "Section", touch);
    await press(out.getByRole("button", { name: "Take out this item" }), touch);
    await expect(page.getByRole("group", { name: /^Item taken out, not published/ })).toBeVisible();
    await expect(bar.getByText("3 changes, only in this tab")).toBeVisible();
    await steps(page).nth(1).evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    const hide = await openScreen(page, await openSheet(page, steps(page).nth(1), touch), "Section", touch);
    await press(hide.getByRole("button", { name: "Hide this item" }), touch);
    const strip = page.getByRole("group", { name: /^Hidden, not published: / });
    await expect(strip).toBeVisible();
    await expect(bar.getByText("4 changes, only in this tab")).toBeVisible();
    await axeClean(page);
    await press(strip.getByRole("button", { name: /^Show again/ }), touch);
    await expect(strip).toHaveCount(0);
    await expect(bar.getByText("3 changes, only in this tab")).toBeVisible();
    expectNoWrites(seen);
  });

  test("an item moves down and up, one change, and Undo puts the order back", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await openTryDemo(page, browserName, ["faq"]);
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const before = await questions(page).allInnerTexts();
    expect(before).toHaveLength(2);
    await questions(page).nth(0).scrollIntoViewIfNeeded();
    const section = await openScreen(page, await openSheet(page, questions(page).nth(0), touch, "Question"), "Section", touch);
    await expect(section.getByRole("button", { name: "Move this item up" })).toHaveAttribute("aria-disabled", "true");
    await press(section.getByRole("button", { name: "Move this item down" }), touch);
    await expect(questions(page)).toHaveText([before[1]!, before[0]!]);
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await axeClean(page);
    await expect(questions(page)).toHaveText([before[1]!, before[0]!]);
    await press(bar.getByRole("button", { name: /^Undo/ }), touch);
    await expect(questions(page)).toHaveText(before);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    expectNoWrites(seen);
  });

  test("a section is hidden to a thin bar, shown again, and the top section cannot be hidden", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await openTryDemo(page, browserName, ["highlights"]);
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    const heading = page.locator('[data-block="highlights"] [data-hl-f="/heading"]').first();
    await heading.scrollIntoViewIfNeeded();
    const section = await openScreen(page, await openSheet(page, heading, touch), "Section", touch);
    await press(section.getByRole("button", { name: "Hide this section" }), touch);
    const strip = page.getByRole("group", { name: /^Hidden, not published: / });
    await expect(strip).toBeVisible();
    await expect(page.locator('[data-block="highlights"]')).toBeHidden();
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await expect(bar.getByRole("button", { name: /^Undo: hid .+ on Try demo/ })).toBeVisible();
    await axeClean(page);
    await press(strip.getByRole("button", { name: /^Show again/ }), touch);
    await expect(page.locator('[data-block="highlights"]')).toBeVisible();
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const title = page.locator(HEADLINE.selector).first();
    const top = await openScreen(page, await openSheet(page, title, touch), "Section", touch);
    await expect(top.getByRole("button", { name: "Hide this section" })).toHaveAttribute("aria-disabled", "true");
    expectNoWrites(seen);
  });
});
