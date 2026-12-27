import { expect, test } from "@playwright/test";
import { activate, axeClean, expectNoWrites, expectShortened, headline, isTouch, press, sheet, watch, webkitHeaders, openAsk, fromChanges, closeChanges } from "./edit-sheet-support";

// Try-it mode, build 9 (A9) at 390 wide, no sign-in, with the demo AI off: the ask box offers three prepared "Sample" answers.
// They play in the tab; nothing is sent, nothing is saved, and none of them claims to be a live answer.
test.describe("the demo's sample asks, at 390 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });

  test("the samples sit under the live line, and the small one changes the headline in the tab", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    // The editor script builds the bar after load: tap nothing before it says it is ready.
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const hero = headline(page);
    const original = await hero.innerText();
    const ask = await openAsk(page, headline(page), touch);
    await expect(ask.getByRole("textbox")).toBeEditable();
    await expect(ask.getByText("prepared answers, not a live AI")).toBeVisible();
    await expect(ask.getByRole("group", { name: "Try a sample:" })).toBeVisible();
    for (const name of ["Make this headline shorter", "Make the whole page friendlier", "Add online booking with payments"]) {
      await expect(ask.getByRole("button", { name: new RegExp("^" + name + "$") })).toBeVisible();
      const box = await ask.getByRole("button", { name: new RegExp("^" + name) }).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    const sheetBox = await page.locator("dialog.sheet").boundingBox();
    expect(sheetBox!.height).toBeLessThanOrEqual(844 * 0.56);
    await axeClean(page);

    await activate(page, ask.getByRole("button", { name: /^Make this headline shorter/ }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expectShortened(hero, original);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(bar.getByRole("button", { name: /^Undo: headline on / })).toBeVisible();
    await activate(page, bar.getByRole("button", { name: /^Undo/ }), touch);
    await expect(hero).toHaveText(original);
    expectNoWrites(seen);
  });

  test("the medium sample says it back, then Build lands several changes as one Undo step, each in the change list", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    // The editor script builds the bar after load: tap nothing before it says it is ready.
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openAsk(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: /^Make the whole page friendlier/ }), touch);
    const say = sheet(page, "Sample answer");
    await expect(say.getByText("Here is what I think you want:")).toBeVisible();
    await expect(say.getByRole("listitem")).not.toHaveCount(0);
    await expect(say.getByText("This uses 5 of your asks. Build it?")).toBeVisible();
    for (const name of ["Build", "Change my ask", "Cancel"]) await expect(say.getByRole("button", { name, exact: true })).toBeVisible();
    await axeClean(page);
    const lines = await say.getByRole("listitem").count();
    await activate(page, say.getByRole("button", { name: "Build", exact: true }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(headline(page)).toHaveText("Welcome. Glad you're here.");
    await expect(bar.getByText(lines + " changes", { exact: true })).toBeVisible();
    // One ask, one Undo step.
    await activate(page, bar.getByRole("button", { name: /^Undo: \d+ changes you asked for$/ }), touch);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await fromChanges(page, /^Redo/, touch);
    await closeChanges(page);
    await press(bar.getByRole("button", { name: lines + " changes", exact: true }), touch);
    await expect(sheet(page, "Your changes").getByRole("listitem")).toHaveCount(lines);
    expectNoWrites(seen);
  });

  test("Change my ask goes back to the samples and Cancel closes without changing anything", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    // The editor script builds the bar after load: tap nothing before it says it is ready.
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openAsk(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: /^Make the whole page friendlier/ }), touch);
    await activate(page, sheet(page, "Sample answer").getByRole("button", { name: "Change my ask", exact: true }), touch);
    await expect(sheet(page).getByRole("button", { name: /^Add online booking with payments/ })).toBeVisible();
    await activate(page, sheet(page).getByRole("button", { name: /^Make the whole page friendlier/ }), touch);
    await activate(page, sheet(page, "Sample answer").getByRole("button", { name: "Cancel", exact: true }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(bar.getByText("No changes yet")).toBeVisible();
  });

  test("the third sample shows the write-up and sends nothing", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    // The editor script builds the bar after load: tap nothing before it says it is ready.
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openAsk(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: /^Add online booking with payments/ }), touch);
    const say = sheet(page, "Sample answer");
    await expect(say.getByText("This needs Huston Logic to build.")).toBeVisible();
    for (const label of ["Your words", "What I understood", "Pages involved", "What would need building"]) await expect(say.getByText(label + ":")).toBeVisible();
    await axeClean(page);
    await activate(page, say.getByRole("button", { name: "Send to a person", exact: true }), touch);
    const person = sheet(page, "Send to a person");
    await activate(page, person.getByRole("button", { name: "Send to a person", exact: true }), touch);
    await expect(person.getByRole("status")).toHaveText("On your own site, this sends your request to Huston Logic.");
    await expect(bar.getByText("No changes yet")).toBeVisible();
    expectNoWrites(seen);
  });
});
