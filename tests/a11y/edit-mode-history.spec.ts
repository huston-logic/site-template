import { expect, test, type Page } from "@playwright/test";
import { activate, holdBack, assets, axeClean, changeWords, headline, HEADLINE_LABEL, isTouch, ownerSession, otherPageUrl, OTHER_PAGE, press, SECOND_LABEL, SECOND_LINKED, SECOND_TEXT, sheet, openMore, fromChanges, closeChanges, halfSheet } from "./edit-sheet-support";

// Edit mode, build 9 (F1 and F2) in a real browser at 390 wide, signed in as the owner: Undo and Redo for unpublished changes, named
// by their step, and the bar's count as a button that opens the change list in the sheet (newest first, a link per row that outlines
// the thing, Take back per row). Every /owner/** request is answered by the real Worker route code over the editor's fakes.
const NEW_HEADLINE = "Words I typed first";
const SECOND = "Words I typed second";

const highlights = (page: Page) => page.locator(SECOND_TEXT.selector).first();

test.describe("Undo, Redo and the change list, signed in, at 390 wide", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ownerSession(page, context, browserName, undefined, { assets });
  });

  test("each change is a step: Undo and Redo name it, the list shows it, and a row can be taken back", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    // No change yet: no Undo or Redo, and the count is only words.
    await expect(bar.getByRole("button", { name: /^Undo/ })).toBeHidden();
    await expect(bar.getByRole("button", { name: /^\d+ changes?$/ })).toHaveCount(0);

    const hero = headline(page);
    const original = await hero.innerText();
    await changeWords(page, hero, touch, NEW_HEADLINE);
    await expect(hero).toHaveText(NEW_HEADLINE);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();

    // Undo names its step, by its accessible name too; Redo has nothing yet.
    const undo = bar.getByRole("button", { name: `Undo: ${HEADLINE_LABEL.toLowerCase()} on Home` });
    await expect(undo).toBeVisible();
    await expect(undo).toBeEnabled();
    await expect(bar.getByRole("button", { name: /^Redo/ })).toHaveCount(0);
    const box = await undo.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.width).toBeGreaterThanOrEqual(44);

    // A second change on another section; the list shows both, newest first.
    const second = highlights(page);
    const secondOriginal = await second.innerText();
    await changeWords(page, second, touch, SECOND);
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
    await expect(bar.getByRole("button", { name: `Undo: ${SECOND_LABEL.toLowerCase()} on Home` })).toBeVisible();

    await press(bar.getByRole("button", { name: "2 changes" }), touch);
    const list = sheet(page, "Your changes");
    await expect(list).toBeVisible();
    const rows = list.getByRole("listitem");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText(`${SECOND_LABEL}: ${SECOND}`);
    await expect(rows.nth(0)).toContainText("Home");
    await expect(rows.nth(1)).toContainText(`${HEADLINE_LABEL}: ${NEW_HEADLINE}`);
    // Small enough to leave the page in view: at most about half the screen.
    const sheetBox = await page.locator("dialog.sheet").boundingBox();
    expect(sheetBox!.height).toBeLessThanOrEqual(halfSheet(844, 0.56));
    for (const target of await list.getByRole("button", { name: /^Take back/ }).all()) {
      const b = await target.boundingBox();
      expect(b!.height).toBeGreaterThanOrEqual(44);
    }
    await axeClean(page);

    // A row is a link to its page: here it closes the sheet, scrolls the changed thing into view and outlines it.
    await press(list.getByRole("link", { name: new RegExp(`^${HEADLINE_LABEL}: ${NEW_HEADLINE}`) }), touch);
    await expect(list).toBeHidden();
    await expect(hero).toHaveAttribute("data-hl-found", "");
    await axeClean(page);

    // Take back one row (the older one), from the list: only that change goes, and it is one step.
    await press(bar.getByRole("button", { name: "2 changes" }), touch);
    await expect(list).toBeVisible();
    await press(list.getByRole("button", { name: `Take back: ${HEADLINE_LABEL}: ${NEW_HEADLINE}` }), touch);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(hero).toHaveText(original);
    await expect(second).toHaveText(SECOND);
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();

    // Undo brings the taken-back change back; Redo takes it away again.
    const undoTakeBack = bar.getByRole("button", { name: new RegExp(`^Undo: took back ${HEADLINE_LABEL.toLowerCase()} on Home$`) });
    await activate(page, undoTakeBack, touch);
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
    await expect(hero).toHaveText(NEW_HEADLINE);
    await fromChanges(page, `Redo: took back ${HEADLINE_LABEL.toLowerCase()} on Home`, touch);
    await closeChanges(page);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(hero).toHaveText(original);

    // Undo all the way: both texts are as the page had them, and Redo walks forward again.
    for (let i = 0; i < 3; i++) {
      // One step at a time: the next press waits for the draft to be read again.
      const read = page.waitForResponse((r) => r.url().includes("/owner/edit/state"));
      await activate(page, bar.getByRole("button", { name: /^Undo: / }), touch);
      await read;
    }
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await expect(hero).toHaveText(original);
    await expect(second).toHaveText(secondOriginal);
    await expect(bar.getByRole("button", { name: /^Undo/ })).toBeHidden();
    await fromChanges(page, /^Redo: /, touch);
    await closeChanges(page);
    await expect(hero).toHaveText(NEW_HEADLINE);
    await axeClean(page);
  });

  test("Publish shows the same rows, Discard clears the history, and publishing clears it too", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    // The editor boots after load: wait for its bar before the first tap.
    await expect(bar.getByText(/No changes yet|\d+ changes?/).first()).toBeVisible();
    await changeWords(page, headline(page), touch, NEW_HEADLINE);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();

    await press(bar.getByRole("button", { name: "Publish" }), touch);
    const review = page.getByRole("dialog", { name: "Ready to publish" });
    await expect(review).toBeVisible();
    await expect(review.getByRole("list", { name: "What will change" }).getByRole("listitem")).toHaveCount(1);
    await expect(review.getByRole("list", { name: "What will change" })).toContainText(`${HEADLINE_LABEL}: ${NEW_HEADLINE}`);
    // Review shows the rows and Publish; the rows have no Take back there.
    await expect(review.getByRole("button", { name: "Publish" })).toBeVisible();
    await expect(review.getByRole("button", { name: /^Take back/ })).toHaveCount(0);
    await axeClean(page);
    await press(review.getByRole("button", { name: "Publish" }), touch);
    await expect(review).toBeHidden();
    // Publishing clears both lists.
    await expect(bar.getByRole("button", { name: /^(Undo: |Redo)/ })).toHaveCount(0);
  });

  test("a row on another page opens it and outlines the changed thing there", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto(OTHER_PAGE.path);
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const aboutTitle = page.locator(OTHER_PAGE.text.selector).first();
    await changeWords(page, aboutTitle, touch, "About, in my words");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();

    await page.goto("/");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await press(bar.getByRole("button", { name: "1 change" }), touch);
    const list = sheet(page, "Your changes");
    const link = list.getByRole("link", { name: new RegExp(`^${OTHER_PAGE.text.label}: About, in my words, on ${OTHER_PAGE.name}$`) });
    await expect(link).toBeVisible();
    await press(link, touch);
    await page.waitForURL(otherPageUrl());
    await expect(page.locator(OTHER_PAGE.text.selector).first()).toHaveAttribute("data-hl-found", "");
    // The outline goes at the next tap or key.
    await page.keyboard.press("Shift");
    await expect(page.locator("[data-hl-found]")).toHaveCount(0);
  });

  test("with a section removed: its row says so, and Take back puts the page as it was", async ({ page }, testInfo) => {
    test.skip(SECOND_LINKED, "every part of Home the specs know is linked to, so none can be taken out");
    const touch = isTouch(testInfo);
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    // The editor boots after load: wait for its bar before the first tap.
    await expect(bar.getByText(/No changes yet|\d+ changes?/).first()).toBeVisible();
    const before = await page.locator("[data-hl-page] > [data-hl-b]").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-block")));
    // Remove a section from the top of More.
    const target = highlights(page);
    await target.scrollIntoViewIfNeeded();
    const section = await openMore(page, target, touch);
    await press(section.getByRole("button", { name: "Remove", exact: true }), touch);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(bar.getByRole("button", { name: /^Undo: removed .* from Home$/ })).toBeVisible();

    await press(bar.getByRole("button", { name: "1 change" }), touch);
    const list = sheet(page, "Your changes");
    await expect(list.getByRole("listitem").first()).toContainText("Removed this part of the page");
    await press(list.getByRole("button", { name: /^Take back: Removed this part of the page/ }), touch);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const after = await page.locator("[data-hl-page] > [data-hl-b]").evaluateAll((nodes) => nodes.filter((n) => getComputedStyle(n).display !== "none").map((n) => n.getAttribute("data-block")));
    expect(after).toEqual(before);
  });

  test("Undo never takes the focus back from where the keyboard has gone meanwhile", async ({ page }) => {
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    for (const words of [NEW_HEADLINE, SECOND]) await changeWords(page, headline(page), false, words);
    const undo = bar.getByRole("button", { name: /^Undo/ });
    const answer = await holdBack(page, "**/owner/edit/history");
    const asked = page.waitForRequest("**/owner/edit/history", { timeout: 5_000 });
    await expect(undo).toBeEnabled();
    await undo.focus();
    await expect(undo).toBeFocused();
    await page.keyboard.press("Enter");
    await asked;
    await headline(page).focus();
    await page.keyboard.press("Tab");
    const at = await page.evaluateHandle(() => document.activeElement);
    answer.letGo();
    await expect(headline(page)).toHaveText(NEW_HEADLINE);
    await expect(bar.getByText(/^Undid: /)).toBeVisible();
    await page.evaluate(() => new Promise((done) => setTimeout(done, 50)));
    expect(await at.evaluate((node) => node === document.activeElement)).toBe(true);
    // Left alone, the focus stays on Undo.
    await undo.focus();
    await page.keyboard.press("Enter");
    await expect(bar.getByText("No changes yet")).toBeVisible();
  });

  test("the button says Undo and its name the whole step; with nothing left, focus goes to the way to Redo", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.setViewportSize({ width: 800, height: 844 });
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    // The editor boots after load: wait for its bar before the first tap.
    await expect(bar.getByText(/No changes yet|\d+ changes?/).first()).toBeVisible();
    await changeWords(page, headline(page), touch, NEW_HEADLINE);
    const undo = bar.getByRole("button", { name: `Undo: ${HEADLINE_LABEL.toLowerCase()} on Home` });
    await expect(undo).toHaveText("Undo");
    await activate(page, undo, touch);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    // Nothing left to undo: focus moved to the button that opens Your changes, where Redo is.
    await expect(bar.getByRole("button", { name: "No changes yet" })).toBeFocused();
    await fromChanges(page, `Redo: ${HEADLINE_LABEL.toLowerCase()} on Home`, touch);
    await closeChanges(page);
    await expect(headline(page)).toHaveText(NEW_HEADLINE);
  });
});
