import { expect, test } from "@playwright/test";
import { activate, axeClean, expectNoWrites, headline, isTouch, openSheet, press, sheet, watch, webkitHeaders } from "./edit-sheet-support";

// Try-it mode, build 9 (A9) at 390 wide, no sign-in, with the demo AI off: the ask box offers three prepared "Sample" answers.
// They play in the tab; nothing is sent, nothing is saved, and none of them claims to be a live answer.
test.describe("the demo's sample asks, at 390 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });

  async function openAsk(page: import("@playwright/test").Page, touch: boolean) {
    const dlg = await openSheet(page, headline(page), touch);
    await activate(page, dlg.getByRole("button", { name: /^(Text|Button)$/ }), touch);
    await activate(page, dlg.getByRole("button", { name: "Rewrite it for me", exact: true }), touch);
    const ask = sheet(page, /Change this page|Something else/);
    await expect(ask).toBeVisible();
    return ask;
  }

  test("the box is greyed, three samples are labeled Sample, and the small one changes the headline in the tab", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    // The editor script builds the bar after load: tap nothing before it says it is ready.
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const hero = headline(page);
    const original = await hero.innerText();
    const ask = await openAsk(page, touch);
    await expect(ask.getByRole("textbox")).toBeDisabled();
    await expect(ask.getByText("On your own site you type anything here.")).toBeVisible();
    await expect(ask.getByText("prepared answers, not a live AI")).toBeVisible();
    for (const name of ["Make this headline shorter", "Make the whole page friendlier", "Add online booking with payments"]) {
      await expect(ask.getByRole("button", { name: new RegExp("^" + name + " Sample$") })).toBeVisible();
      const box = await ask.getByRole("button", { name: new RegExp("^" + name) }).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    const sheetBox = await page.locator("dialog.sheet").boundingBox();
    expect(sheetBox!.height).toBeLessThanOrEqual(844 * 0.56);
    await axeClean(page);

    await activate(page, ask.getByRole("button", { name: /^Make this headline shorter/ }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    // A placeholder gets the prepared words; real words are cut at a word to their first clause or first words.
    if (original.includes("[[")) await expect(hero).toHaveText("Short and clear");
    else {
      await expect(hero).not.toHaveText(original);
      const shorter = (await hero.innerText()).trim();
      expect(shorter.length).toBeLessThan(original.length);
      expect(original.startsWith(shorter.replace(/[.,;:]$/, ""))).toBe(true);
    }
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await expect(bar.getByRole("button", { name: /^Undo: your ask: Make this headline shorter/ })).toBeVisible();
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
    const ask = await openAsk(page, touch);
    await activate(page, ask.getByRole("button", { name: /^Make the whole page friendlier/ }), touch);
    const say = sheet(page, "Sample answer");
    await expect(say.getByText("Here is what I think you want:")).toBeVisible();
    await expect(say.getByRole("listitem")).not.toHaveCount(0);
    await expect(say.getByText("This uses 5 of your credits. Build it?")).toBeVisible();
    for (const name of ["Build", "Change my ask", "Cancel"]) await expect(say.getByRole("button", { name, exact: true })).toBeVisible();
    await axeClean(page);
    const lines = await say.getByRole("listitem").count();
    await activate(page, say.getByRole("button", { name: "Build", exact: true }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(headline(page)).toHaveText("Welcome. Glad you're here.");
    await expect(bar.getByText(lines + " changes, only in this tab")).toBeVisible();
    // One ask, one Undo step.
    await activate(page, bar.getByRole("button", { name: /^Undo: your ask: Make the whole page friendlier/ }), touch);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await activate(page, bar.getByRole("button", { name: /^Redo/ }), touch);
    await press(bar.getByRole("button", { name: lines + " changes, only in this tab" }), touch);
    await expect(sheet(page, "Your changes").getByRole("listitem")).toHaveCount(lines);
    expectNoWrites(seen);
  });

  test("Change my ask goes back to the samples and Cancel closes without changing anything", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    // The editor script builds the bar after load: tap nothing before it says it is ready.
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openAsk(page, touch);
    await activate(page, ask.getByRole("button", { name: /^Make the whole page friendlier/ }), touch);
    await activate(page, sheet(page, "Sample answer").getByRole("button", { name: "Change my ask", exact: true }), touch);
    await expect(sheet(page, /Change this page|Something else/).getByRole("button", { name: /^Add online booking with payments/ })).toBeVisible();
    await activate(page, sheet(page, /Change this page|Something else/).getByRole("button", { name: /^Make the whole page friendlier/ }), touch);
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
    const ask = await openAsk(page, touch);
    await activate(page, ask.getByRole("button", { name: /^Add online booking with payments/ }), touch);
    const say = sheet(page, "Sample answer");
    await expect(say.getByText("This needs Huston Logic to build.")).toBeVisible();
    for (const label of ["Your words", "What I understood", "Pages involved", "What would need building"]) await expect(say.getByText(label + ":")).toBeVisible();
    await axeClean(page);
    await activate(page, say.getByRole("button", { name: "Send this to Huston Logic", exact: true }), touch);
    await activate(page, say.getByRole("button", { name: "Skip", exact: true }), touch);
    await expect(say.getByRole("status").filter({ hasText: "On your own site, this sends your request to Huston Logic." })).toBeVisible();
    await expect(bar.getByText("No changes yet")).toBeVisible();
    expectNoWrites(seen);
  });
});
