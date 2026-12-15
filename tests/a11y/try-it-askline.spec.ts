import { expect, test } from "@playwright/test";
import { activate, axeClean, expectNoWrites, expectShortened, headline, isTouch, openSheet, tile, watch, webkitHeaders } from "./edit-sheet-support";

// Ask from anywhere (Edit mode, build 11) in the demo, with the demo AI off: the ask line is there but greyed out, the sample asks sit
// right under it on the first sheet, and a sample plays in the tab. At 390 wide on a phone and 1280 wide on a desktop.
test.describe("the demo's ask line", () => {
  test.beforeEach(async ({ page, browserName }, testInfo) => {
    if (isTouch(testInfo)) await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });

  test("the line is greyed out, says what the owner's own site does, and the samples sit right under it", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const dlg = await openSheet(page, headline(page), touch);
    const box = dlg.getByRole("textbox", { name: "Ask for a change" });
    const mic = dlg.getByRole("button", { name: "Speak your ask", exact: true });
    await expect(box).toBeDisabled();
    await expect(box).toHaveAttribute("placeholder", "Ask for a change…");
    await expect(mic).toHaveAttribute("aria-disabled", "true");
    await expect(dlg.getByText("On your own site you type or speak anything here.", { exact: true })).toBeVisible();
    await expect(box).toHaveAccessibleDescription(/On your own site you type or speak anything here\./);

    // The samples (the same asks, the same keys) come straight after the line and before the tiles.
    const small = dlg.locator('[data-act="sample-small"]');
    const events = dlg.locator('[data-act="sample-events"]');
    for (const name of [/^Make this headline shorter/, /^Make the whole page friendlier/, /^Add online booking with payments/, /^Make me an events page tied to my calendar/]) {
      const b = dlg.getByRole("button", { name });
      await expect(b).toBeVisible();
      expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    const lineBox = (await box.boundingBox())!;
    const smallBox = (await small.boundingBox())!;
    const textTile = (await tile(dlg, "Text").boundingBox())!;
    expect(smallBox.y).toBeGreaterThanOrEqual(lineBox.y + lineBox.height);
    expect((await events.boundingBox())!.y + (await events.boundingBox())!.height).toBeLessThanOrEqual(textTile.y + 1);
    await expect(dlg.getByText("prepared answers, not a live AI")).toBeVisible();
    // At 390 wide the first sheet still shows its first tile: the samples are one row that scrolls sideways, not a stack.
    const body = (await dlg.locator(".sbody").boundingBox())!;
    expect(textTile.y + textTile.height).toBeLessThanOrEqual(body.y + body.height);
    expect(await dlg.locator(".sbody").evaluate((n) => n.scrollTop)).toBe(0);
    const row = dlg.getByRole("group", { name: "Try a sample:" });
    await expect(row).toBeVisible();
    const chips = row.getByRole("button");
    expect(await chips.count()).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < (await chips.count()); i++) expect((await chips.nth(i).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await small.boundingBox())!.y).toBe((await events.boundingBox())!.y);
    await axeClean(page);
  });

  test("pressing Send or the microphone on the greyed line says the demo's note, and both stay on the keyboard's path", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
    const dlg = await openSheet(page, headline(page), touch);
    const send = dlg.getByRole("button", { name: "Send", exact: true });
    const mic = dlg.getByRole("button", { name: "Speak your ask", exact: true });
    for (const control of [send, mic]) {
      await expect(control).toHaveAttribute("aria-disabled", "true");
      await expect(control).toHaveAccessibleDescription("On your own site you type or speak anything here.");
    }
    // aria-disabled buttons are still pressed: Playwright's own tap would wait for them to be enabled.
    const press = async (b: typeof send) => (touch ? b.tap({ force: true }) : activate(page, b, touch));
    await press(send);
    await expect(dlg.locator("#hl-line-status")).toHaveText("On your own site you type or speak anything here.");
    await press(mic);
    await expect(dlg.locator("#hl-line-status")).toHaveText("On your own site you type or speak anything here.");
  });

  test("the line stays on the other screens, the samples do not, and its Send is switched off", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
    const dlg = await openSheet(page, headline(page), touch);
    await activate(page, tile(dlg, "Style"), touch);
    const style = page.getByRole("dialog", { name: "Style" });
    await expect(style).toBeVisible();
    await expect(style.getByRole("textbox", { name: "Ask for a change" })).toBeDisabled();
    await expect(style.locator("[data-sample]")).toHaveCount(0);
    await expect(style.getByText("On your own site you type or speak anything here.", { exact: true })).toBeVisible();
    await expect(style.getByRole("button", { name: "Send", exact: true })).toHaveAttribute("aria-disabled", "true");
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
    const dlg = await openSheet(page, hero, touch);
    await activate(page, dlg.getByRole("button", { name: /^Make this headline shorter/ }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expectShortened(hero, original);
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await activate(page, bar.getByRole("button", { name: /^Undo/ }), touch);
    await expect(hero).toHaveText(original);
    expectNoWrites(seen);
  });

  test("Rewrite it for me in the demo goes back to the tiles with the cursor on the first sample", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
    const dlg = await openSheet(page, headline(page), touch);
    await activate(page, dlg.getByRole("button", { name: /^(Text|Button)$/ }), touch);
    await activate(page, page.getByRole("dialog").getByRole("button", { name: "Rewrite it for me", exact: true }), touch);
    await expect(page.getByRole("dialog").locator("[data-sample]").first()).toBeVisible();
    await expect(page.getByRole("dialog").locator('[data-act="sample-small"], [data-act="sample-medium"], [data-act="sample-us"]').first()).toBeFocused();
  });
});
