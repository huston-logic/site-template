import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { HAS_SECOND_VOICE } from "../../src/brand/second-voice";
import { axeClean, CARD_PARTS, HEADLINE, HEADLINE_LABEL, isTouch, openSheet, ownerSession, press, sheet, startWords, tile, typingBox, halfSheet, screenButtons } from "./edit-sheet-support";

// Edit mode build 10, PR A (T1 to T4, T6): tapping what was meant, "Something else here?", a button's look, and Bold in the typing
// card, by tapping at 390 wide. Owner and demo run the same checks. Nothing is published; the demo writes nothing anywhere.
export type Mode = { name: string; url: string; bar: string; ready: string; one: string; setup: (page: Page, context: Parameters<typeof ownerSession>[1], browserName: string) => Promise<void>; /** What the editor has stored so far, as text. */ saved: (page: Page) => Promise<string> };

const hydrated = (): boolean => {
  const main = document.querySelector("main");
  return !!main && Object.keys(main).some((key) => key.startsWith("__reactFiber"));
};

/**
 * Cards like the ones a site's own blocks can draw, made in the page after it has hydrated and just before the editor reads it. The
 * template's blocks mark each field on its own element, so the structures that this rule is about are built here:
 *  - the hero's button link also holds the hero's intro (a marked field) and a heading that no field marks, and carries the button's
 *    mark itself (a mark that wraps);
 *  - the hero's headline sits inside a plain link (a link around a card, its address a link and no mark).
 */
export async function addCards(page: Page, blockType: string): Promise<void> {
  await page.route(/\/(_try-it|owner\/edit)\/editor\.js/, async (route) => {
    await page.waitForFunction(hydrated);
    await page.evaluate((blockType) => {
      const hero = document.querySelector(`[data-block="${blockType}"]`);
      if (!hero) return;
      const label = hero.querySelector('[data-hl-f="/action/label"]');
      const intro = hero.querySelector('[data-hl-f="/intro"]');
      const title = hero.querySelector('[data-hl-f="/title"]');
      const link = label?.closest("a");
      if (!label || !intro || !title || !link) return;
      const arrow = label.getAttribute("data-hl-arrow");
      label.removeAttribute("data-hl-f");
      link.setAttribute("data-hl-f", "/action/label");
      if (arrow !== null) link.setAttribute("data-hl-arrow", arrow);
      const heading = document.createElement("h2");
      heading.textContent = "Accelerated Websites";
      link.prepend(heading, intro);
      const card = document.createElement("a");
      card.setAttribute("href", "/contact");
      card.setAttribute("data-test-card", "");
      title.replaceWith(card);
      card.append(title);
    }, blockType);
    await route.fallback();
  });
}

export function registerCases(mode: Mode): void {
  test.describe(`Edit mode build 10: tap what I meant, button looks and Bold, ${mode.name}, at 390 wide`, () => {
    /**
     * Opens the page. Returns false when this site's first section lacks the parts the cards are built from; the page is then checked
     * for the plain behaviour (a tap on the headline names it and offers no "Something else here?"), which is what such a site must do.
     */
    const start = async (page: Page, context: Parameters<typeof ownerSession>[1], browserName: string, cards: boolean, testInfo: TestInfo): Promise<boolean> => {
      await page.setViewportSize({ width: 390, height: 844 });
      await mode.setup(page, context, browserName);
      if (cards && CARD_PARTS) await addCards(page, HEADLINE.block);
      await page.goto(mode.url);
      await expect(bar(page).getByText(mode.ready, { exact: true })).toBeVisible({ timeout: 15_000 });
      if (CARD_PARTS) return true;
      const dlg = await openSheet(page, page.locator(HEADLINE.selector).first(), isTouch(testInfo), HEADLINE_LABEL);
      await expect(dlg.getByText("Something else here?")).toHaveCount(0);
      return false;
    };
    const bar = (page: Page): Locator => page.getByRole("region", { name: mode.bar });
    const within = async (page: Page): Promise<void> => {
      const box = await page.locator("dialog.sheet").boundingBox();
      expect(box!.height).toBeLessThanOrEqual(halfSheet(844, 0.56));
    };
    /** A tap or click on something the page does not make focusable (words that no field marks). */
    const tapOpen = async (page: Page, thing: Locator, touch: boolean, name: string): Promise<Locator> => {
      await thing.scrollIntoViewIfNeeded();
      await press(thing, touch);
      const dlg = sheet(page, name);
      await expect(dlg).toBeVisible();
      await expect(dlg.locator(":focus:not(.sclose)")).toHaveCount(1);
      return dlg;
    };
    const hero = (page: Page, pointer: string): Locator => page.locator(`[data-block="${HEADLINE.block}"] [data-hl-f="${pointer}"]`).first();

    test("a heading inside a link-wrapped card is its own words, not the button around it, and the other things there come first under More", async ({ page, context, browserName }, testInfo) => {
      if (!(await start(page, context, browserName, true, testInfo))) return;
      const touch = isTouch(testInfo);
      // The intro sits inside a link whose mark is the button's: the innermost mark wins, so the paragraph's own words are the ones to type.
      const dlg = await openSheet(page, hero(page, "/intro"), touch, "Paragraph");
      const more = dlg.getByRole("group", { name: "Something else here?" });
      await expect(more).toBeVisible();
      await expect(more.getByRole("button")).toHaveText([/^Button/, /^This part of the page$/]);
      await within(page);
      await axeClean(page);
      // Choosing another thing is the same as tapping it: the button's words are ready to type, and its More lists the others.
      await press(more.getByRole("button", { name: /^Button/ }), touch);
      await expect(page.locator("dialog.sheet")).toBeHidden();
      await typingBox(page, touch);
      await press(page.locator('[data-act="more"]').filter({ visible: true }), touch);
      await expect(sheet(page, "More").getByRole("group", { name: "Something else here?" }).getByRole("button", { name: /^Paragraph/ })).toBeVisible();
    });

    test("words in a wrapper that no field marks are not the wrapper's own: the card's link opens, and the button around them is listed", async ({ page, context, browserName }, testInfo) => {
      if (!(await start(page, context, browserName, true, testInfo))) return;
      const touch = isTouch(testInfo);
      const dlg = await tapOpen(page, page.getByRole("heading", { name: "Accelerated Websites" }), touch, "Link");
      await expect(dlg.getByRole("button", { name: "Go to this page" })).toBeVisible();
      await press(tile(dlg, "More"), touch);
      const more = sheet(page, "More").getByRole("group", { name: "Something else here?" });
      await expect(more.getByRole("button")).toHaveText([/^Button/, /^This part of the page$/]);
      await press(more.getByRole("button", { name: /^Button/ }), touch);
      await expect(page.locator("dialog.sheet")).toBeHidden();
      await typingBox(page, touch);
    });

    test("a headline inside a link is its own words, and the card's link is listed as This card's link", async ({ page, context, browserName }, testInfo) => {
      if (!(await start(page, context, browserName, true, testInfo))) return;
      const touch = isTouch(testInfo);
      const dlg = await openSheet(page, hero(page, "/title"), touch, HEADLINE_LABEL);
      const more = dlg.getByRole("group", { name: "Something else here?" });
      await expect(more.getByRole("button")).toHaveText([/^This card's link$/, /^This part of the page$/]);
      await press(more.getByRole("button", { name: "This card's link" }), touch);
      const link = sheet(page, "Link");
      await expect(link).toBeVisible();
      await expect(link.getByRole("button", { name: "Go to this page" })).toBeVisible();
    });

    test("a plain tap with one thing under it shows no Something else row", async ({ page, context, browserName }, testInfo) => {
      if (!(await start(page, context, browserName, false, testInfo))) return;
      const touch = isTouch(testInfo);
      const dlg = await openSheet(page, hero(page, "/title"), touch, HEADLINE_LABEL);
      await expect(dlg.getByText("Something else here?")).toHaveCount(0);
    });

    test("a button's style is one of the site's two looks, shown at once, and choosing the first again is no change", async ({ page, context, browserName }, testInfo) => {
      if (!(await start(page, context, browserName, false, testInfo))) return;
      const touch = isTouch(testInfo);
      const link = page.locator(`[data-block="${HEADLINE.block}"] a:has([data-hl-f="/action/label"])`).first();
      await expect(link).toHaveAttribute("data-hl-look", "button");
      const was = (await link.getAttribute("class")) ?? "";
      expect(was).toContain("bg-ink");
      const dlg = await openSheet(page, hero(page, "/action/label"), touch, "Button");
      await press(tile(dlg, "How it looks"), touch);
      const screen = sheet(page, "How it looks");
      const styles = screen.getByRole("group", { name: "Style" });
      await expect(styles.getByRole("button")).toHaveText(["Button", "Text link"]);
      await expect(styles.getByRole("button", { name: "Button" })).toHaveAttribute("aria-pressed", "true");
      await within(page);
      await axeClean(page);
      await press(styles.getByRole("button", { name: "Text link" }), touch);
      await expect(link).toHaveAttribute("data-hl-look", "link");
      await expect(link).not.toHaveClass(/bg-ink/);
      await expect(link).toHaveClass(/text-green/);
      await expect(styles.getByRole("button", { name: "Text link" })).toHaveAttribute("aria-pressed", "true");
      await expect(bar(page).getByText(mode.one)).toBeVisible();
      await press(styles.getByRole("button", { name: "Button", exact: true }), touch);
      await expect(link).toHaveAttribute("data-hl-look", "button");
      await expect(link).toHaveClass(/bg-ink/);
      expect((await link.getAttribute("class")) ?? "").toBe(was);
      await expect(bar(page).getByText(mode.ready, { exact: true })).toBeVisible();
      // The look is a change in the list, with a plain name.
      await press(styles.getByRole("button", { name: "Text link" }), touch);
      await page.keyboard.press("Escape");
      await press(bar(page).getByRole("button", { name: mode.one }), touch);
      await expect(sheet(page, "Your changes").getByRole("listitem").first()).toContainText("look");
    });

    test("Bold is under Format; the card shows bold as bold and never the stars; saving stores the stars", async ({ page, context, browserName }, testInfo) => {
      if (!(await start(page, context, browserName, false, testInfo))) return;
      const touch = isTouch(testInfo);
      const editor = await startWords(page, hero(page, "/title"), touch);
      if (touch) {
        const card = page.getByRole("dialog", { name: HEADLINE_LABEL });
        await expect(editor).toBeFocused();
        await expect(screenButtons(card)).toHaveText(["Done", "Cancel", HAS_SECOND_VOICE ? "Format" : "Bold", "More"]);
        await editor.fill("Hello brave new world");
        // Select "brave" by keyboard, then Bold.
        await page.keyboard.press("Control+Home"); // the field's start, not the line's: the words may wrap
        for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
        for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowRight");
        if (HAS_SECOND_VOICE) await press(card.getByRole("button", { name: "Format" }), touch);
        await axeClean(page);
        await press(card.getByRole("button", { name: "Bold" }), touch);
        await expect(editor.locator("strong")).toHaveText("brave");
        await expect(card).not.toContainText("**");
        await expect(hero(page, "/title").locator("strong")).toHaveText("brave");
        // Pasted words are plain text, whatever the clipboard held.
        await page.keyboard.press("End");
        await editor.evaluate((node) => {
          const data = new DataTransfer();
          data.setData("text/plain", " pasted");
          data.setData("text/html", "<b>loud</b>");
          node.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
        });
        await expect(editor).toContainText("pasted");
        await expect(editor.locator("strong")).toHaveCount(1);
        await editor.press("Enter");
        await expect(page.getByRole("dialog")).toHaveCount(0);
      } else {
        await expect(editor).toBeFocused();
        await page.keyboard.press("Control+A");
        await page.keyboard.type("Hello brave new world");
        await page.keyboard.press("Control+Home"); // the field's start, not the line's: the words may wrap
        for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
        for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowRight");
        const toolbar = page.getByRole("region", { name: "Edit text" });
        if (HAS_SECOND_VOICE) await toolbar.getByRole("button", { name: "Format" }).click();
        await expect(toolbar.getByRole("button", { name: "Bold" })).toBeVisible();
        await toolbar.getByRole("button", { name: "Bold" }).click();
        await expect(editor.locator("strong")).toHaveText("brave");
        await expect(editor).not.toContainText("**");
        await page.keyboard.press("Enter");
        await expect(editor).toHaveCount(0);
      }
      await expect(bar(page).getByText(mode.one)).toBeVisible();
      await press(bar(page).getByRole("button", { name: mode.one }), touch);
      // What is stored has the stars; the list an owner reads has only the words.
      expect(await mode.saved(page)).toContain("Hello **brave** new world");
      const row = sheet(page, "Your changes").getByRole("listitem").first();
      await expect(row).toContainText("Hello brave new world");
      await expect(row).not.toContainText("**");
    });

    test("a button's words have where it goes in place of Bold", async ({ page, context, browserName }, testInfo) => {
      if (!(await start(page, context, browserName, false, testInfo))) return;
      const touch = isTouch(testInfo);
      if (!touch) return;
      const box = await startWords(page, hero(page, "/action/label"), touch);
      const card = page.getByRole("dialog").filter({ has: page.locator("[contenteditable]") });
      await expect(box).toBeFocused();
      await expect(screenButtons(card)).toHaveText(["Done", "Cancel", /^Where it goes: \S/, "Remove this button", "More"]);
      await expect(card.getByRole("button", { name: "Done" })).toBeVisible();
    });
  });
}
