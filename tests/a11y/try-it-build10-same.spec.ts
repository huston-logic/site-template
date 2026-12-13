import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, expectNoWrites, headline, HEADLINE_RAW, isTouch, OTHER_PAGE, openSheet, sheet, startWords, watch, webkitHeaders } from "./edit-sheet-support";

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
  const question = (page: Page): Locator => page.getByRole("dialog", { name: "Change it everywhere?" });

  test("Everywhere changes both places in the tab as one Undo step, and nothing is sent", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const box = await startWords(page, headline(page), touch);
    await typeWords(page, box, touch, "Welcome in");
    const ask = question(page);
    await expect(ask.getByText("These words are in 1 other place:")).toBeVisible();
    await expect(ask.getByRole("listitem")).toHaveText([`${OTHER_PAGE.text.label} on ${OTHER_PAGE.name}`]);
    for (const name of ["Just this one", "Everywhere it appears (2 places)", "Keep editing"]) {
      expect((await ask.getByRole("button", { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await axeClean(page);
    await activate(page, ask.getByRole("button", { name: "Everywhere it appears (2 places)", exact: true }), touch);
    await expect(headline(page)).toHaveText("Welcome in");
    await expect(bar.getByText("2 changes, only in this tab")).toBeVisible();
    const undo = bar.getByRole("button", { name: /^Undo: everywhere: .+ → Welcome in/ });
    await expect(undo).toBeVisible();
    // The other page carries the change when the visitor goes there (the tab's draft moves with them).
    await page.goto(`${OTHER_PAGE.path}?try-it`);
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("2 changes, only in this tab")).toBeVisible();
    await expect(page.locator(OTHER_PAGE.text.selector).first()).toHaveText("Welcome in");
    await page.goto("/?try-it");
    await activate(page, page.getByRole("region", { name: "Edit mode demo" }).getByRole("button", { name: /^Undo: everywhere/ }), touch);
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
    expectNoWrites(seen);
  });

  test("Just this one changes one place, and Keep editing changes nothing", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const box = await startWords(page, headline(page), touch);
    await typeWords(page, box, touch, "Welcome in");
    await activate(page, question(page).getByRole("button", { name: "Keep editing", exact: true }), touch);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await page.keyboard.press("Enter");
    await activate(page, question(page).getByRole("button", { name: "Just this one", exact: true }), touch);
    await expect(headline(page)).toHaveText("Welcome in");
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
  });

  async function openAsk(page: Page, touch: boolean): Promise<Locator> {
    const dlg = await openSheet(page, headline(page), touch);
    await activate(page, dlg.getByRole("button", { name: /^(Text|Button)$/ }), touch);
    await activate(page, dlg.getByRole("button", { name: "Rewrite it for me", exact: true }), touch);
    const ask = sheet(page, /Change this page|Something else/);
    await expect(ask).toBeVisible();
    return ask;
  }

  test("the medium sample says its reach, switches it, and still plays on this page", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openAsk(page, touch);
    await activate(page, ask.getByRole("button", { name: /^Make the whole page friendlier/ }), touch);
    const say = sheet(page, "Sample answer");
    await expect(say.getByText("Reach: this page")).toBeVisible();
    const switcher = say.getByRole("button", { name: "Switch to the whole site", exact: true });
    expect((await switcher.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await page.locator("dialog.sheet").boundingBox())!.height).toBeLessThanOrEqual(844 * 0.6);
    await activate(page, switcher, touch);
    await expect(say.getByText("Reach: the whole site")).toBeVisible();
    await expect(say.getByText(/In this demo the sample still plays on this page only/)).toBeVisible();
    await expect(say.getByRole("button", { name: "Switch to this page", exact: true })).toBeFocused();
    await axeClean(page);
    await activate(page, say.getByRole("button", { name: "Build", exact: true }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(headline(page)).toHaveText("Welcome. Glad you're here.");
    expectNoWrites(seen);
  });

  test("the request step has an optional note with Send and Skip, and the demo sends nothing either way", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const ask = await openAsk(page, touch);
    await activate(page, ask.getByRole("button", { name: /^Add online booking with payments/ }), touch);
    const say = sheet(page, "Sample answer");
    await activate(page, say.getByRole("button", { name: "Send this to Huston Logic", exact: true }), touch);
    const note = say.getByLabel("Anything else you want Grant to know? (optional)");
    await expect(note).toBeFocused();
    await expect(note).toHaveAttribute("maxlength", "500");
    for (const name of ["Send", "Skip"]) expect((await say.getByRole("button", { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await page.locator("dialog.sheet").boundingBox())!.height).toBeLessThanOrEqual(844 * 0.6);
    await axeClean(page);
    await note.fill("It is for my spring sale.");
    await activate(page, say.getByRole("button", { name: "Send", exact: true }), touch);
    await expect(say.getByRole("status").filter({ hasText: "On your own site, this sends your request to Huston Logic." })).toBeVisible();
    await expect(note).toBeHidden();
    expectNoWrites(seen);
  });
});
