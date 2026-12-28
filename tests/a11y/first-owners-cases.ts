import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, headline, HEADLINE, isTouch, sheet } from "./edit-sheet-support";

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
}
