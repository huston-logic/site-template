import { expect, test } from "@playwright/test";
import { activate, axeClean, closeChanges, expectNoWrites, expectShortened, fromChanges, headline, HEADLINE_LABEL, isTouch, newestTurn, openSamples, press, ringWhole, sheet, watch, webkitHeaders } from "./edit-sheet-support";

// Try-it mode, build 9 (A9) at 390 wide, no sign-in, with the demo AI off: the conversation offers prepared "Sample" answers.
// They play in the tab as messages of it; nothing is sent, nothing is saved, and none of them claims to be a live answer.
test.describe("the demo's sample asks, at 390 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });

  test("the samples sit over the live box, and the small one changes the headline in the tab", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    // The editor script builds the bar after load: tap nothing before it says it is ready.
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const hero = headline(page);
    const original = await hero.innerText();
    const ask = await openSamples(page, headline(page), touch);
    await expect(ask.getByRole("textbox")).toBeEditable();
    await expect(ask.getByText("prepared answers, not a live AI")).toBeVisible();
    await expect(ask.getByRole("group", { name: "Try a sample:" })).toBeVisible();
    for (const name of ["Make this headline shorter", "Make the whole page friendlier", "Add a countdown clock to the holiday"]) {
      await expect(ask.getByRole("button", { name: new RegExp("^" + name + " ?Sample$") })).toBeVisible();
      const box = await ask.getByRole("button", { name: new RegExp("^" + name) }).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    // The page stays in sight over the conversation.
    const sheetBox = await page.locator("dialog.sheet").boundingBox();
    if (touch) expect(sheetBox!.height).toBeLessThanOrEqual(844 * 0.86);
    await axeClean(page);

    await activate(page, ask.getByRole("button", { name: /^Make this headline shorter/ }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expectShortened(hero, original);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(bar.getByRole("button", { name: /^Undo: headline on / })).toBeVisible();
    // One change is said as it is now.
    const said = `Changed: ${HEADLINE_LABEL} on Home is now “${await hero.innerText()}”, in this demo only.`;
    await expect(page.getByRole("region", { name: "What changed" })).toContainText(said);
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
    const ask = await openSamples(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: /^Make the whole page friendlier/ }), touch);
    const say = newestTurn(page);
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

  test("Change my ask puts the words back in the box, and Cancel changes nothing", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    // The editor script builds the bar after load: tap nothing before it says it is ready.
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openSamples(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: /^Make the whole page friendlier/ }), touch);
    await activate(page, newestTurn(page).getByRole("button", { name: "Change my ask", exact: true }), touch);
    await expect(ask.locator("#hl-line-box")).toHaveValue("Make the whole page friendlier");
    await expect(ask.locator("#hl-line-box")).toBeFocused();
    await activate(page, newestTurn(page).getByRole("button", { name: "Cancel", exact: true }), touch);
    await expect(newestTurn(page)).toContainText("Cancelled. Nothing was changed.");
    // The samples are one tap away again.
    await activate(page, ask.getByRole("button", { name: "Try a sample ask", exact: true }), touch);
    await expect(ask.getByRole("button", { name: /^Add a countdown clock to the holiday/ })).toBeVisible();
    await expect(bar.getByText("No changes yet")).toBeVisible();
  });

  test("the part that needs building says so, with one way to a person, and sends nothing", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    // The editor script builds the bar after load: tap nothing before it says it is ready.
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openSamples(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: /^Add a countdown clock to the holiday/ }), touch);
    const say = newestTurn(page);
    await expect(say.getByText("I couldn't do 1 part:")).toBeFocused();
    await expect(say.getByRole("button", { name: /person|Huston Logic|Build/ })).toHaveCount(1);
    await axeClean(page);
    await activate(page, say.getByRole("button", { name: "Send to a person", exact: true }), touch);
    const person = sheet(page, "Send to a person");
    await activate(page, person.getByRole("button", { name: "Send to a person", exact: true }), touch);
    await expect(person.getByRole("status")).toHaveText("Nothing was sent, because this is a demo. On your own site, this sends your request to Huston Logic.");
    await expect(bar.getByText("No changes yet")).toBeVisible();
    expectNoWrites(seen);
  });

  test("the named sentence says back both jobs, a time does both in the tab as one Undo step, and nothing is sent", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/blocks/sample?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openSamples(page, page.locator('[data-block="hero"] [data-hl-f="/title"]'), touch);
    await activate(page, ask.getByRole("button", { name: /^We're closing early this Saturday/ }), touch);
    const say = newestTurn(page);
    await ringWhole(say.getByText("Here is what will change:"));
    await expect(say.getByRole("listitem")).toHaveCount(2);
    const times = say.getByRole("group", { name: /^What time do you close on / });
    await expect(times.getByRole("button")).toHaveCount(4);
    await axeClean(page);
    await activate(page, times.getByRole("button").first(), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(page.getByRole("region", { name: "What changed" })).toContainText(/1 of 2: Announcement\. It replaces “Now taking holiday orders”\./);
    await activate(page, bar.getByRole("button", { name: /^Undo: \d+ changes you asked for$/ }), touch);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    expectNoWrites(seen);
  });

  test("the hidden section sample says it back, and Do it hides it", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/blocks/sample?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openSamples(page, page.locator('[data-block="hero"] [data-hl-f="/title"]'), touch);
    await activate(page, ask.getByRole("button", { name: /^Hide the hiring section/ }), touch);
    const say = newestTurn(page);
    await expect(say.getByRole("listitem")).toHaveCount(1);
    await activate(page, say.getByRole("button", { name: "Do it", exact: true }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  });
});
