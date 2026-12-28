import { expect, test } from "@playwright/test";
import { activate, axeClean, expectNoWrites, expectShortened, headline, isTouch, openSheet, tile, watch, webkitHeaders, openAsk, sheet, SECOND_TEXT } from "./edit-sheet-support";

// Ask from anywhere (Edit mode, build 11) in the demo, with the demo AI off: the ask line is live for free commands,
// the sample asks sit under it on the Ask screen, and a sample plays in the tab. At 390 wide on a phone and 1280 wide on a desktop.
test.describe("the demo's ask line", () => {
  test.beforeEach(async ({ page, browserName }, testInfo) => {
    if (isTouch(testInfo)) await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });

  test("the line is live, and under it the samples that fit the headline come before the ones for the whole page", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const dlg = await openAsk(page, headline(page), touch);
    const box = dlg.getByRole("textbox", { name: "Ask for a change" });
    await expect(box).toBeEditable();
    await expect(box).toHaveAttribute("placeholder", "Ask for a change…");
    const fits = dlg.getByRole("group", { name: "Try a sample:" });
    await expect(fits.getByRole("button")).toHaveText(["Make this headline shorterSample"]);
    const whole = dlg.getByRole("group", { name: "For the whole page:" });
    // Which of the two-job and hidden-section samples show depends on what this page has.
    await expect(whole.getByRole("button", { name: /^add a countdown clock to the holiday/ })).toBeVisible();
    await expect(whole.getByRole("button", { name: /^Make the whole page friendlier/ })).toBeVisible();
    await expect(whole.getByRole("button", { name: /^Make me an events page tied to my calendar/ })).toBeVisible();
    for (const b of await dlg.locator("[data-sample]").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await fits.boundingBox())!.y).toBeGreaterThanOrEqual((await box.boundingBox())!.y + (await box.boundingBox())!.height);
    expect((await whole.boundingBox())!.y).toBeGreaterThan((await fits.boundingBox())!.y);
    await expect(dlg.getByText("prepared answers, not a live AI")).toBeVisible();
    await axeClean(page);
  });

  test("a free command runs in the tab, and anything else is answered with the samples", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const dlg = await openAsk(page, page.locator(SECOND_TEXT.selector).first(), touch);
    const box = dlg.getByRole("textbox", { name: "Ask for a change" });
    const send = dlg.getByRole("button", { name: "Ask AI", exact: true });
    await box.fill("make it sound friendlier");
    await activate(page, send, touch);
    await expect(dlg.locator("#hl-line-status")).toHaveText("On your own site, this asks the AI. Try a sample below.");
    await expect(box).toHaveValue("make it sound friendlier");
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await box.fill("hide this");
    await activate(page, send, touch);
    await expect(sheet(page)).toBeHidden();
    await expect(bar.getByText(/Done\. That one didn't use an ask\.$/)).toBeVisible();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    expectNoWrites(seen);
  });

  test("More and its screens have neither the line nor the samples", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
    const dlg = await openSheet(page, headline(page), touch);
    await expect(dlg.getByRole("textbox", { name: "Ask for a change" })).toHaveCount(0);
    await expect(dlg.locator("[data-sample]")).toHaveCount(0);
    await activate(page, tile(dlg, "Style"), touch);
    const style = sheet(page, "Style");
    await expect(style).toBeVisible();
    await expect(style.getByRole("textbox", { name: "Ask for a change" })).toHaveCount(0);
    await expect(style.locator("[data-sample]")).toHaveCount(0);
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
    const dlg = await openAsk(page, hero, touch);
    await activate(page, dlg.getByRole("button", { name: /^Make this headline shorter/ }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expectShortened(hero, original);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await activate(page, bar.getByRole("button", { name: /^Undo/ }), touch);
    await expect(hero).toHaveText(original);
    expectNoWrites(seen);
  });
});
