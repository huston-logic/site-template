import { expect, test } from "@playwright/test";
import { axeClean, exampleItems, HEADLINE, isTouch, openOwnerDemo, openScreen, openSheet, press, sheet } from "./edit-sheet-support";

// Edit mode build 10 (PR B, L2 and L3) in a real browser at 390 wide, signed in as the owner: add a fifth step and take one out, move an
// item up, hide a section and one item of a list (a thin bar, Show again), and Undo. Every /owner/** request is answered by the real
// Worker route code over the editor's fakes.
const questions = (page: import("@playwright/test").Page) => page.locator('[data-block="faq"] [data-hl-f$="/question"]');
const steps = (page: import("@playwright/test").Page) => page.locator('[data-block="steps"] [data-hl-f$="/lead"]');

// The sections are the template's library blocks on a page the spec makes (hero, then the ones it names), so a site's own pages and
// words never matter. The list sizes are the blocks' example lists.
const STEPS = exampleItems("steps", "steps");

test.describe("lists: add, take out, move and hide, signed in, at 390 wide", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test("a fourth step is added and a step is taken out, then Undo puts it back", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await openOwnerDemo(page, browserName, ["steps"]);
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    await expect(steps(page)).toHaveCount(STEPS);
    await steps(page).nth(STEPS - 1).scrollIntoViewIfNeeded();
    const dlg = await openSheet(page, steps(page).nth(STEPS - 1), touch);
    const add = await openScreen(page, dlg, "New", touch);
    await press(add.getByRole("button", { name: "Item in this list" }), touch);
    await expect(steps(page)).toHaveCount(STEPS + 1);
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    // The library's example list is at its minimum, so another item is added to leave room to take out one and hide one.
    await steps(page).nth(STEPS).scrollIntoViewIfNeeded();
    const addAgain = await openScreen(page, await openSheet(page, steps(page).nth(STEPS), touch), "New", touch);
    await press(addAgain.getByRole("button", { name: "Item in this list" }), touch);
    await expect(steps(page)).toHaveCount(STEPS + 2);
    await expect(bar.getByText("2 unpublished changes")).toBeVisible();
    await steps(page).nth(0).scrollIntoViewIfNeeded();
    const first = await openSheet(page, steps(page).nth(0), touch);
    const section = await openScreen(page, first, "Section", touch);
    await press(section.getByRole("button", { name: "Take out this item" }), touch);
    await expect(page.getByRole("group", { name: /^Item taken out, not published/ })).toBeVisible();
    await expect(bar.getByText("3 unpublished changes")).toBeVisible();
    await press(bar.getByRole("button", { name: /^Undo/ }), touch);
    await expect(page.getByRole("group", { name: /^Item taken out, not published/ })).toHaveCount(0);
    await expect(bar.getByText("2 unpublished changes")).toBeVisible();
    // A step in a numbered list is hidden to a bar that takes no number, and shown again.
    await steps(page).nth(0).scrollIntoViewIfNeeded();
    const hideStep = await openScreen(page, await openSheet(page, steps(page).nth(0), touch), "Section", touch);
    await press(hideStep.getByRole("button", { name: "Hide this item" }), touch);
    const strip = page.getByRole("group", { name: /^Hidden, not published: / });
    await expect(strip).toBeVisible();
    await expect(steps(page).nth(0)).toBeHidden();
    await axeClean(page);
    await press(strip.getByRole("button", { name: /^Show again/ }), touch);
    await expect(steps(page).nth(0)).toBeVisible();
    await expect(bar.getByText("2 unpublished changes")).toBeVisible();
  });

  test("an item moves up and down, the order shows on the page, one change, and Undo puts it back", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await openOwnerDemo(page, browserName, ["faq"]);
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    const before = await questions(page).allInnerTexts();
    expect(before).toHaveLength(2);
    await questions(page).nth(0).scrollIntoViewIfNeeded();
    const q = await openSheet(page, questions(page).nth(0), touch, "Question");
    const section = await openScreen(page, q, "Section", touch);
    await expect(section.getByRole("button", { name: "Move this item up" })).toHaveAttribute("aria-disabled", "true");
    await expect(section.getByText("This question is already first.")).toBeVisible();
    for (const name of ["Move this item up", "Move this item down", "Hide this item"]) {
      const box = await section.getByRole("button", { name }).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    await axeClean(page);
    await press(section.getByRole("button", { name: "Move this item down" }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(questions(page)).toHaveText([before[1]!, before[0]!]);
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await expect(bar.getByRole("button", { name: /^Undo: moved .+ down/ })).toBeVisible();
    await axeClean(page);
    await press(bar.getByRole("button", { name: /^Undo/ }), touch);
    await expect(questions(page)).toHaveText(before);
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
  });

  test("a section is hidden to a thin bar with Show again, and Undo and Show again both put it back", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await openOwnerDemo(page, browserName, ["highlights"]);
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    const heading = page.locator('[data-block="highlights"] [data-hl-f="/heading"]').first();
    await heading.scrollIntoViewIfNeeded();
    const dlg = await openSheet(page, heading, touch);
    const section = await openScreen(page, dlg, "Section", touch);
    const hide = section.getByRole("button", { name: "Hide this section" });
    expect((await hide.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await press(hide, touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    const strip = page.getByRole("group", { name: /^Hidden, not published: / });
    await expect(strip).toBeVisible();
    await expect(page.locator('[data-block="highlights"]')).toBeHidden();
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await expect(bar.getByRole("button", { name: /^Undo: hid .+ on Edit demo/ })).toBeVisible();
    const show = strip.getByRole("button", { name: /^Show again/ });
    expect((await show.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(show).toBeFocused();
    await axeClean(page);
    await press(show, touch);
    await expect(strip).toHaveCount(0);
    await expect(page.locator('[data-block="highlights"]')).toBeVisible();
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    // Hide again, then Undo.
    await heading.scrollIntoViewIfNeeded();
    const again = await openScreen(page, await openSheet(page, heading, touch), "Section", touch);
    await press(again.getByRole("button", { name: "Hide this section" }), touch);
    await expect(strip).toBeVisible();
    await press(bar.getByRole("button", { name: /^Undo/ }), touch);
    await expect(strip).toHaveCount(0);
    await expect(page.locator('[data-block="highlights"]')).toBeVisible();
    // The top section cannot be hidden, and says why.
    const title = page.locator(HEADLINE.selector).first();
    const top = await openScreen(page, await openSheet(page, title, touch), "Section", touch);
    await expect(top.getByRole("button", { name: "Hide this section" })).toHaveAttribute("aria-disabled", "true");
    await expect(top.getByText(/top of the page/).first()).toBeVisible();
  });

  test("an item is hidden to a thin bar, shown again, and the last one a list needs cannot be hidden", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await openOwnerDemo(page, browserName, ["faq"]);
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    await questions(page).nth(0).scrollIntoViewIfNeeded();
    const q = await openSheet(page, questions(page).nth(0), touch, "Question");
    const section = await openScreen(page, q, "Section", touch);
    await press(section.getByRole("button", { name: "Hide this item" }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    const strip = page.getByRole("group", { name: /^Hidden, not published: / });
    await expect(strip).toBeVisible();
    await expect(questions(page).nth(0)).toBeHidden();
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await axeClean(page);
    // The only question left shows is the list's last: it cannot be hidden.
    await questions(page).nth(1).scrollIntoViewIfNeeded();
    const last = await openScreen(page, await openSheet(page, questions(page).nth(1), touch, "Question"), "Section", touch);
    await press(last.getByRole("button", { name: "Hide this item" }), touch);
    await expect(last.getByRole("alert")).toContainText("can't be hidden");
    await page.keyboard.press("Escape");
    await press(strip.getByRole("button", { name: /^Show again/ }), touch);
    await expect(strip).toHaveCount(0);
    await expect(questions(page).nth(0)).toBeVisible();
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
  });

  test("the change list names a hide", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await openOwnerDemo(page, browserName, ["highlights"]);
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    const heading = page.locator('[data-block="highlights"] [data-hl-f="/heading"]').first();
    await heading.scrollIntoViewIfNeeded();
    const section = await openScreen(page, await openSheet(page, heading, touch), "Section", touch);
    await press(section.getByRole("button", { name: "Hide this section" }), touch);
    await press(bar.getByRole("button", { name: "1 unpublished change" }), touch);
    const list = sheet(page, "Your changes");
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expect(list.getByRole("listitem").first()).toContainText("Hid this part of the page: ");
  });
});
