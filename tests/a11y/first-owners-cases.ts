import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, headline, HEADLINE, isTouch, openAsk, openMore, sheet } from "./edit-sheet-support";

// What three simulated first-time owners and one accessibility review tripped over (build 13, the proof round), as the same cases in the
// owner's editor (edit-mode-first-owners.spec.ts) and in the demo (try-it-first-owners.spec.ts), on a phone and at 1280 wide.
export interface FirstOwners {
  /** A page of the showcase's sections, with the editor on it. */
  open: (page: Page, browserName: string, types: readonly string[]) => Promise<void>;
  /** Home, with one ask done and its note standing: the headline is changed. */
  asked: (page: Page, browserName: string, touch: boolean) => Promise<void>;
  after: (page: Page) => void;
}

export const bar = (page: Page): Locator => page.getByRole("region", { name: /^Edit mode/ });
export const part = (page: Page, type: string): Locator => page.locator(`[data-block="${type}"]`);
export const count = (page: Page, words: string): Locator => bar(page).getByText(words, { exact: true });
export const note = (page: Page): Locator => page.getByRole("region", { name: "What changed" });
const button = (view: Locator | Page, name: string | RegExp): Locator => view.getByRole("button", typeof name === "string" ? { name, exact: true } : { name });

export function firstOwnerCases(mode: FirstOwners): void {
  test.beforeEach(async ({ page }, testInfo) => {
    await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
  });

  test("Add a button says what to tap, and rings only the parts that can take one", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await mode.open(page, browserName, ["hero", "faq", "steps", "legal-sections"]);
    await activate(page, button(bar(page), "Quick changes"), touch);
    const list = sheet(page, "What do you want to do?");
    await activate(page, button(list, "More things you can do"), touch);
    await activate(page, button(list, "Add a button"), touch);
    await expect(page.getByText("Tap the part of the page that needs a button.")).toBeVisible();
    const ringed = await page.locator("[data-hl-point]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-block")));
    expect(ringed).toContain("faq");
    expect(ringed).not.toContain("legal-sections");
    await axeClean(page);
    await part(page, "faq").locator('[data-hl-f="/heading"]').click();
    await expect(button(sheet(page, "This part of the page"), "Add a button")).toBeVisible();
    mode.after(page);
  });

  test("the note about an ask goes when the ask is taken back anywhere else, and Done leaves the keyboard on the change", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await mode.asked(page, browserName, touch);
    await expect(note(page)).toContainText("Changed: ");
    await activate(page, button(note(page), "Done"), touch);
    await expect(note(page)).toHaveCount(0);
    await expect(headline(page)).toBeFocused();
    await activate(page, button(bar(page), /^Undo/), touch);
    await expect(count(page, "No changes yet")).toBeVisible();
    await mode.asked(page, browserName, touch);
    await expect(note(page)).toContainText("Changed: ");
    await activate(page, button(bar(page), /^Undo/), touch);
    await expect(count(page, "No changes yet")).toBeVisible();
    await expect(note(page)).toHaveCount(0);
    await expect(page.getByText("There is nothing to undo.")).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement !== document.body), "the keyboard is somewhere").toBe(true);
    mode.after(page);
  });

  test("a note that goes on on the next page has the keyboard, and is read out there", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await mode.asked(page, browserName, touch);
    await expect(note(page)).toContainText("Changed: ");
    await page.evaluate((pointer) => {
      const here = { page: "/", pointer, label: "the headline" };
      sessionStorage.setItem("hl-edit-tour", JSON.stringify({ targets: [here, here], i: 0, extra: null, at: "" }));
    }, `/blocks/0/content${HEADLINE.pointer}`);
    await page.reload();
    await expect(note(page).getByRole("status")).toHaveText("Changed: the headline (1 of 2)");
    await expect(button(note(page), "Next change (2 of 2)")).toBeFocused();
    mode.after(page);
  });

  test("a section's own button is taken out from beside its words, comes back with one Undo, and leaves room for two more", async ({ page, browserName }, testInfo) => {
    test.slow();
    const touch = isTouch(testInfo);
    await mode.open(page, browserName, ["offer", "faq"]);
    await expect(count(page, "No changes yet")).toBeVisible();
    const words = part(page, "offer").first().locator('[data-hl-f="/action/label"]');
    await activate(page, words, touch);
    // Its words cleared: the message says how to take the whole button away.
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    await activate(page, button(page, "Done"), touch);
    await expect(page.getByRole("alert").filter({ hasText: "This line can't be empty. To take the button away, press Remove this button." })).toBeVisible();
    await axeClean(page);
    await activate(page, button(page, "Remove this button"), touch);
    await expect(count(page, "1 change")).toBeVisible();
    await expect(words).toBeHidden();
    const back = page.getByRole("button", { name: /^Take back: “/ });
    await expect(back).toBeFocused();
    await axeClean(page);
    await activate(page, button(bar(page), /^Undo/), touch);
    await expect(count(page, "No changes yet")).toBeVisible();
    await expect(words).toBeVisible();
    await expect(back).toHaveCount(0);

    await activate(page, words, touch);
    await activate(page, button(page, "Remove this button"), touch);
    await expect(back).toBeVisible();
    // Its row now takes two: as many buttons as the part could hold before.
    for (const says of ["Order a cake", "See the shop"]) {
      const more = await openMore(page, part(page, "offer").first().locator('[data-hl-f="/heading"]'), touch);
      await activate(page, button(more, "Add a button"), touch);
      const form = sheet(page, "New button");
      await form.getByRole("textbox", { name: "What the button says" }).fill(says);
      await activate(page, button(form, "Where it goes"), touch);
      await activate(page, sheet(page, "Where it goes").getByRole("group", { name: "One of your pages" }).getByRole("button").first(), touch);
      await activate(page, button(form, "Save"), touch);
      await expect(button(page, `New button, not published: ${says}`)).toBeVisible();
    }
    await expect(count(page, "3 changes")).toBeVisible();
    // With both places taken, the one it had cannot come back until one of them goes.
    await activate(page, back, touch);
    await expect(page.getByText("This part has two buttons already. Take one of them out, then take this one back.").first()).toBeVisible();
    await expect(count(page, "3 changes")).toBeVisible();
    mode.after(page);
  });

  test("a part that needs its button says so, and offers to hide the part", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await mode.open(page, browserName, ["offer", "faq", "closing-cta"]);
    await expect(count(page, "No changes yet")).toBeVisible();
    await activate(page, part(page, "closing-cta").locator('[data-hl-f="/action/label"]'), touch);
    await expect(button(page, "Remove this button")).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByText("This part's design always has a button. You can change its words or where it goes, or hide the whole part.").first()).toBeVisible();
    await axeClean(page);
    await activate(page, button(page, "Hide this part"), touch);
    await expect(count(page, "1 change")).toBeVisible();
    await expect(part(page, "closing-cta")).toBeHidden();
    mode.after(page);
  });

  test("the ask line takes a button out by its words, and the tapped one, for free", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await mode.open(page, browserName, ["offer", "faq"]);
    await expect(count(page, "No changes yet")).toBeVisible();
    const words = part(page, "offer").first().locator('[data-hl-f="/action/label"]');
    const says = (await words.innerText()).replace(/\s*[→↘↓]$/, "");
    let ask = await openAsk(page, part(page, "faq").locator('[data-hl-f="/heading"]'), touch);
    await ask.getByLabel("Ask for a change").fill(`Take away the ${says} button`);
    await page.keyboard.press("Enter");
    await expect(count(page, "1 change")).toBeVisible();
    await expect(words).toBeHidden();
    await activate(page, button(bar(page), /^Undo/), touch);
    await expect(words).toBeVisible();
    ask = await openAsk(page, words, touch);
    await ask.getByLabel("Ask for a change").fill("remove this");
    await page.keyboard.press("Enter");
    await expect(count(page, "1 change")).toBeVisible();
    await expect(words).toBeHidden();
    await expect(part(page, "offer").first()).toBeVisible();
    mode.after(page);
  });
}
