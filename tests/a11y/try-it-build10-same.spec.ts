import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, expectNoWrites, headline, HEADLINE_RAW, isTouch, OTHER_PAGE, sheet, startWords, watch, webkitHeaders, newestTurn, openSamples, halfSheet } from "./edit-sheet-support";

// Try-it mode, build 10 (PR C) at 390 wide, no sign-in: "just this one, or everywhere" reads the build's own page files in the browser,
// the medium sample says its reach and switches it, and the request step has the optional note. Nothing is sent or saved.
const SAME = HEADLINE_RAW;

test.describe("the demo's everywhere, reach and note, at 390 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
    // The template's pages share no words, so Contact's headline is made the same as Home's in the file the demo reads.
    await page.route(`**/_try-it/pages/${OTHER_PAGE.file.split("/").pop()}`, async (route) => {
      const response = await route.fetch();
      const file = (await response.json()) as { blocks: { index: number; fields: { pointer: string; value: unknown }[] }[] };
      for (const field of file.blocks[0].fields) if (field.pointer === OTHER_PAGE.text.pointer) field.value = SAME;
      await route.fulfill({ response, json: file });
    });
  });

  async function typeWords(page: Page, box: Locator, touch: boolean, text: string): Promise<void> {
    if (touch) await box.fill(text);
    else {
      await page.keyboard.press("Control+A");
      await page.keyboard.type(text);
    }
    await page.keyboard.press("Enter");
  }

  test("the other place is offered after the save and changed in the tab as one Undo step, and nothing is sent", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const box = await startWords(page, headline(page), touch);
    await typeWords(page, box, touch, "Welcome in");
    const go = page.getByRole("button", { name: "Change it too", exact: true });
    await expect(bar.locator(".over").getByText("Also in 1 other place. Change that too?")).toBeVisible();
    await expect(headline(page)).toHaveText("Welcome in");
    await axeClean(page);
    await activate(page, go, touch);
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
    // The other page carries the change when the visitor goes there (the tab's draft moves with them).
    await page.goto(`${OTHER_PAGE.path}?try-it`);
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("2 changes", { exact: true })).toBeVisible();
    await expect(page.locator(OTHER_PAGE.text.selector).first()).toHaveText("Welcome in");
    await page.goto("/?try-it");
    await activate(page, page.getByRole("region", { name: "Edit mode demo" }).getByRole("button", { name: /^Undo: / }), touch);
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("1 change", { exact: true })).toBeVisible();
    expectNoWrites(seen);
  });

  test("the medium sample says its reach, switches it, and still plays on this page", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openSamples(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: /^Make the whole page friendlier/ }), touch);
    const say = newestTurn(page);
    await expect(say.getByText("Reach: this page")).toBeVisible();
    const switcher = say.getByRole("button", { name: "Switch to the whole site", exact: true });
    expect((await switcher.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await page.locator("dialog.sheet").boundingBox())!.height).toBeLessThanOrEqual(844 * 0.85 + 1);
    await activate(page, switcher, touch);
    await expect(say.getByText("Reach: the whole site")).toBeVisible();
    await expect(say.getByText(/On your own site the plan would look at every page\. Here it plays on this page only\./)).toBeVisible();
    await expect(say.getByRole("button", { name: "Switch to this page", exact: true })).toBeFocused();
    await axeClean(page);
    await activate(page, say.getByRole("button", { name: "Build", exact: true }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(headline(page)).toHaveText("Welcome. Glad you're here.");
    expectNoWrites(seen);
  });

  test("the request screen is one box and one button, and the demo says it sends nothing", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openSamples(page, headline(page), touch);
    await activate(page, ask.getByRole("button", { name: /^Add a countdown clock to the holiday/ }), touch);
    const say = newestTurn(page);
    await activate(page, say.getByRole("button", { name: "Send to a person", exact: true }), touch);
    const view = sheet(page, "Send to a person");
    const box = view.getByLabel("What do you need? Say it in your own words.");
    await expect(box).toHaveValue("A countdown clock is something new, so it needs to be built.");
    expect((await view.getByRole("button", { name: "Send to a person", exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await page.locator("dialog.sheet").boundingBox())!.height).toBeLessThanOrEqual(halfSheet(844, 0.6));
    await axeClean(page);
    await activate(page, view.getByRole("button", { name: "Send to a person", exact: true }), touch);
    await expect(view.getByRole("status")).toHaveText("Nothing was sent, because this is a demo. On your own site, this sends your request to Huston Logic.");
    await expect(box).toBeHidden();
    expectNoWrites(seen);
  });
});
