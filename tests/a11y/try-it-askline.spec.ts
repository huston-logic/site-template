import { expect, test } from "@playwright/test";
import { activate, askAbout, askBox, axeClean, chat, editorHost, expectNoWrites, expectShortened, headline, isTouch, newestTurn, openSamples, openSheet, say, SECOND_TEXT, sheet, tile, watch, webkitHeaders, leaveChat } from "./edit-sheet-support";

// The demo's ask box with the demo's AI off: it is live for plain commands, Send with nothing typed opens the conversation with the
// sample asks that fit what was tapped, and a sample plays in the tab. At 390 wide on a phone and 1280 wide on a desktop.
test.describe("the demo's ask box", () => {
  test.beforeEach(async ({ page, browserName }, testInfo) => {
    if (isTouch(testInfo)) await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });

  test("the box is live, and over it the samples that fit the headline come before the ones for the whole page", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await expect(askBox(page)).toHaveAttribute("placeholder", "Ask for a change…");
    const dlg = await openSamples(page, headline(page), touch);
    const box = askBox(page);
    await expect(box).toBeEditable();
    const fits = dlg.getByRole("group", { name: "Try a sample:" });
    await expect(fits.getByRole("button")).toHaveText(["Make this headline shorter Sample"]);
    const whole = dlg.getByRole("group", { name: "For the whole page:" });
    // Which of the two-job and hidden-section samples show depends on what this page has.
    await expect(whole.getByRole("button", { name: /^Add a countdown clock to the holiday/ })).toBeVisible();
    await expect(whole.getByRole("button", { name: /^Make the whole page friendlier/ })).toBeVisible();
    await expect(whole.getByRole("button", { name: /^Make me an events page tied to my calendar/ })).toBeVisible();
    for (const b of await dlg.locator("[data-sample]").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await whole.boundingBox())!.y).toBeGreaterThan((await fits.boundingBox())!.y);
    await expect(dlg.getByText("prepared answers, not a live AI")).toBeVisible();
    await expect(box).toBeInViewport({ ratio: 1 });
    await axeClean(page);
  });

  test("a free command runs in the tab, and anything else is answered with the samples", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await askAbout(page, page.locator(SECOND_TEXT.selector).first(), touch, "make it sound friendlier");
    await expect(newestTurn(page)).toContainText("On your own site, this asks the AI. Here, try a sample:");
    await expect(newestTurn(page)).toContainText("make it sound friendlier");
    await expect(chat(page).locator("[data-sample]").first()).toBeVisible();
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await page.keyboard.press("Escape");
    await askAbout(page, page.locator(SECOND_TEXT.selector).first(), touch, "hide this");
    await expect(sheet(page)).toBeHidden();
    await expect(bar.getByText(/^Hid the section: .+\.$/)).toBeVisible();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    expectNoWrites(seen);
  });

  test("a part is hidden and brought back by its name, and words that fit no one part go on as before", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/blocks/sample?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const strip = page.getByRole("group", { name: "Hidden, not published: \u201cCommon questions\u201d" });
    for (const [hide, show] of [["hide the questions part", "bring the questions back"], ["Hide Common questions", "show common questions again"]]) {
      await say(page, hide, touch);
      await expect(strip).toBeVisible();
      await expect(bar.getByText("Hid the section: \u201cCommon questions\u201d.")).toBeVisible();
      await say(page, show, touch);
      await expect(strip).toHaveCount(0);
      await expect(bar.getByText("Showed the section: \u201cCommon questions\u201d again.")).toBeVisible();
    }
    await say(page, "hide the trampoline part", touch);
    await expect(newestTurn(page)).toContainText("On your own site, this asks the AI.");
    await expect(page.getByRole("group", { name: /^Hidden, not published: / })).toHaveCount(0);
    expectNoWrites(seen);
  });

  test("More and its screens have the box and none of the samples", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
    const dlg = await openSheet(page, headline(page), touch);
    await expect(askBox(page)).toBeInViewport({ ratio: 1 });
    await expect(editorHost(page).locator("[data-sample]")).toHaveCount(0);
    await activate(page, tile(dlg, "Style"), touch);
    await expect(sheet(page, "Style")).toBeVisible();
    await expect(askBox(page)).toBeInViewport({ ratio: 1 });
    await expect(editorHost(page).locator("[data-sample]")).toHaveCount(0);
    await axeClean(page);
  });

  test("a sample plays in the tab: the headline changes, nothing is saved, and Undo takes it back", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const hero = headline(page);
    const original = await hero.innerText();
    const dlg = await openSamples(page, hero, touch);
    await activate(page, dlg.getByRole("button", { name: /^Make this headline shorter/ }), touch);
    if (touch) await expect(page.locator("dialog.sheet")).toBeHidden();
    await expectShortened(hero, original);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await leaveChat(page, touch);
    await activate(page, bar.getByRole("button", { name: /^Undo/ }), touch);
    await expect(hero).toHaveText(original);
    expectNoWrites(seen);
  });
});
