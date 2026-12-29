import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, headline, HEADLINE, isTouch, openAsk, openMore, sheet, askBox, newestTurn, leaveChat, seeChat } from "./edit-sheet-support";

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
    if (!touch) {
      // On a computer the conversation stays beside the page and says it, so there is no note.
      await expect(button(newestTurn(page), "Undo")).toBeVisible();
      await leaveChat(page, touch);
      expect(await page.evaluate(() => document.activeElement !== document.body), "the keyboard is somewhere").toBe(true);
      await activate(page, button(bar(page).locator(".row"), /^Undo/), touch);
      await expect(count(page, "No changes yet")).toBeVisible();
      await seeChat(page, touch);
      await expect(button(newestTurn(page), "Undo")).toHaveCount(0);
      mode.after(page);
      return;
    }
    await expect(note(page)).toContainText("Changed: ");
    await activate(page, button(note(page), "Done"), touch);
    await expect(note(page)).toHaveCount(0);
    await expect(headline(page)).toBeFocused();
    await activate(page, button(bar(page).locator(".row"), /^Undo/), touch);
    await expect(count(page, "No changes yet")).toBeVisible();
    await mode.asked(page, browserName, touch);
    await expect(note(page)).toContainText("Changed: ");
    await activate(page, button(bar(page).locator(".row"), /^Undo/), touch);
    await expect(count(page, "No changes yet")).toBeVisible();
    await expect(note(page)).toHaveCount(0);
    await expect(page.getByText("There is nothing to undo.")).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement !== document.body), "the keyboard is somewhere").toBe(true);
    mode.after(page);
  });

  test("a note that goes on on the next page has the keyboard, and is read out there", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await mode.asked(page, browserName, touch);
    if (touch) await expect(note(page)).toContainText("Changed: ");
    else await expect(button(newestTurn(page), "Undo")).toBeVisible();
    await page.evaluate((pointer) => {
      const here = { page: "/", pointer, label: "the headline" };
      sessionStorage.setItem("hl-edit-tour", JSON.stringify({ targets: [here, here], i: 0, extra: null, at: "" }));
    }, `/blocks/0/content${HEADLINE.pointer}`);
    await page.reload();
    await expect(note(page).getByRole("status")).toHaveText("1 of 2: the headline.");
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
    await activate(page, button(page, "Remove this button"), touch);
    await expect(count(page, "1 change")).toBeVisible();
    await expect(words).toBeHidden();
    const back = page.getByRole("button", { name: /^Take back: “/ });
    await expect(back).toBeFocused();
    await axeClean(page);
    await activate(page, button(bar(page).locator(".row"), /^Undo/), touch);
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
    await openAsk(page, part(page, "faq").locator('[data-hl-f="/heading"]'), touch);
    await askBox(page).fill(`Take away the ${says} button`);
    await page.keyboard.press("Enter");
    await expect(count(page, "1 change")).toBeVisible();
    await expect(words).toBeHidden();
    await activate(page, button(bar(page).locator(".row"), /^Undo/), touch);
    await expect(words).toBeVisible();
    await openAsk(page, words, touch);
    await askBox(page).fill("remove this");
    await page.keyboard.press("Enter");
    await expect(count(page, "1 change")).toBeVisible();
    await expect(words).toBeHidden();
    await expect(part(page, "offer").first()).toBeVisible();
    mode.after(page);
  });

  test("on a touch screen Format picks words by tapping them: one, a run of them, and never one the owner did not name", async ({ page, browserName }, testInfo) => {
    test.skip(!isTouch(testInfo), "picking by tapping is the touch card's");
    await mode.open(page, browserName, ["prose"]);
    await expect(count(page, "No changes yet")).toBeVisible();
    const heading = part(page, "prose").first().locator('[data-hl-f="/heading"]');
    await heading.tap();
    const card = page.getByRole("dialog");
    const box = card.getByRole("textbox").first();
    const line = card.locator(".pickline");
    await button(card, "Format").tap();
    await expect(line).toHaveText("Tap a word. For more than one, tap the first, then the last.");
    await axeClean(page);
    // Nothing is picked and nobody placed the caret: the button changes nothing, and says what to do.
    await button(card, "Bold").tap();
    await expect(box.locator("strong")).toHaveCount(0);
    await expect(line).toHaveText("Tap a word. For more than one, tap the first, then the last.");
    // A caret put in a word with no tap and no key, as a screen reader's reading keys do, names that word.
    await box.evaluate((node) => {
      const text = document.createTreeWalker(node, NodeFilter.SHOW_TEXT).nextNode();
      if (!text) throw new Error("the box has no words");
      document.getSelection()?.collapse(text, 3);
    });
    await expect(line).toHaveText("Picked: “short”");
    await button(card, "Bold").tap();
    await expect(box.locator("strong")).toHaveText("short");
    await button(card, "Bold").tap();
    await expect(box.locator("strong")).toHaveCount(0);
    await tapWord(page, box, "short");
    await expect(line).toHaveText("Picked: “short”");
    await expect.poll(() => picked(page)).toBe("short");
    await tapWord(page, box, "says");
    await expect(line).toHaveText("Picked: “short heading that says”");
    // Inside a run of several, a tap starts again there; the run then goes either way.
    await tapWord(page, box, "that");
    await expect(line).toHaveText("Picked: “that”");
    await tapWord(page, box, "heading");
    await expect(line).toHaveText("Picked: “heading that”");
    await axeClean(page);
    await button(card, "Bold").tap();
    await expect(box.locator("strong")).toHaveText("heading that");
    await expect(button(card, "Bold")).toHaveAttribute("aria-pressed", "true");
    // Those are done: the next tap is a new pick, not a longer one.
    await tapWord(page, box, "covers");
    await expect(line).toHaveText("Picked: “covers”");
    // Typing ends the picking.
    await page.keyboard.type("holds");
    await expect(line).toHaveCount(0);
    await button(card, "Done").tap();
    await expect(count(page, "1 change")).toBeVisible();
    await expect(heading).toHaveText(/^A short heading that says what this section holds/);
    await expect(heading.locator("strong")).toHaveText("heading that");
    mode.after(page);
  });

  test("on a touch screen Link asks for a word first, then links every word picked", async ({ page, browserName }, testInfo) => {
    test.skip(!isTouch(testInfo), "picking by tapping is the touch card's");
    await mode.open(page, browserName, ["prose"]);
    await expect(count(page, "No changes yet")).toBeVisible();
    const words = part(page, "prose").first().locator('[data-hl-f="/paragraphs/0/text"]');
    await words.tap();
    const card = page.getByRole("dialog");
    const box = card.getByRole("textbox").first();
    await button(card, "Format").tap();
    await button(card, "Link").tap();
    await expect(card.locator(".pickline")).toHaveText("Tap a word. For more than one, tap the first, then the last.");
    await expect(box).toBeVisible();
    await tapWord(page, box, "plain");
    await tapWord(page, box, "text");
    await button(card, "Link").tap();
    const where = sheet(page, "Where it goes");
    await expect(where).toContainText("“plain text”");
    await where.getByRole("group", { name: "One of your pages" }).getByRole("button").first().tap();
    await expect(words.locator("a")).toHaveText("plain text");
    mode.after(page);
  });

  test("Where it goes marks where a button goes now, says what is wrong right under its box, and Back returns to the row it came from", async ({ page, browserName }, testInfo) => {
    test.slow();
    const touch = isTouch(testInfo);
    await mode.open(page, browserName, ["steps"]);
    await expect(count(page, "No changes yet")).toBeVisible();
    await activate(page, part(page, "steps").first().locator('[data-hl-f="/buttons/0/action/label"]'), touch);
    const goes = button(page, /^Where it goes: /);
    const now = (await goes.innerText()).replace(/^Where it goes: /, "");
    await activate(page, goes, touch);
    const where = sheet(page, "Change where it goes");
    const marked = where.getByRole("button", { pressed: true });
    await expect(marked).toHaveCount(1);
    await expect(marked).toHaveText(now);

    // A web address that cannot be used: the reason stands right under the box and is read with it.
    const address = where.getByRole("textbox", { name: "Web address" });
    await address.fill("a cake shop");
    await activate(page, button(where, "Use this address"), touch);
    const wrong = "Type a web address that starts with https:// and is at most 300 characters.";
    await expect(address).toBeFocused();
    await expect(address).toHaveAttribute("aria-invalid", "true");
    await expect(address).toHaveAccessibleDescription(wrong);
    expect(await address.evaluate((box) => box.nextElementSibling?.textContent)).toBe(wrong);
    await axeClean(page);
    await address.fill("a cake shop b");
    await expect(address).not.toHaveAttribute("aria-invalid", "true");
    await expect(where.getByText(wrong)).toHaveCount(0);

    const spot = button(where, "A spot on a page");
    await activate(page, spot, touch);
    const pages = sheet(page, "Pick the page");
    const last = pages.locator('[data-act="spot-page"]').last();
    const name = await last.innerText();
    await activate(page, last, touch);
    await activate(page, button(sheet(page, `A spot on ${name}`), "Back"), touch);
    await expect(button(pages, name)).toBeFocused();
    await activate(page, button(pages, "Back"), touch);
    await expect(spot).toBeFocused();
    for (const row of [where.locator('[data-act="call"]'), where.locator('[data-act="email"]'), button(where, "One of your files")]) {
      await activate(page, row, touch);
      await expect(where).toHaveCount(0);
      await activate(page, button(page.getByRole("dialog"), "Back"), touch);
      await expect(row).toBeFocused();
    }

    // The place it goes to already changes nothing.
    await activate(page, marked, touch);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(count(page, "No changes yet")).toBeVisible();
    mode.after(page);
  });

  test("a new button moves first and second with the keyboard left on the move, and an empty name is said under its box", async ({ page, browserName }, testInfo) => {
    test.slow();
    const touch = isTouch(testInfo);
    await mode.open(page, browserName, ["faq"]);
    await expect(count(page, "No changes yet")).toBeVisible();
    for (const says of ["Order a cake", "See the shop"]) {
      const more = await openMore(page, part(page, "faq").first().locator('[data-hl-f="/heading"]'), touch);
      await activate(page, button(more, "Add a button"), touch);
      const form = sheet(page, "New button");
      await activate(page, button(form, "Save"), touch);
      const box = form.getByRole("textbox", { name: "What the button says" });
      await expect(box).toBeFocused();
      await expect(box).toHaveAccessibleDescription("Write what the button says.");
      await box.fill(says);
      await expect(box).not.toHaveAttribute("aria-invalid", "true");
      await activate(page, button(form, "Where it goes"), touch);
      await activate(page, sheet(page, "Where it goes").getByRole("group", { name: "One of your pages" }).getByRole("button").first(), touch);
      await activate(page, button(form, "Save"), touch);
      await expect(button(page, `New button, not published: ${says}`)).toBeVisible();
    }
    await activate(page, button(page, "New button, not published: See the shop"), touch);
    const own = sheet(page, "This button");
    await activate(page, button(own, "Put this button first"), touch);
    await expect(button(own, "Put this button second")).toBeFocused();
    await expect(page.getByText("Moved this button first, not published.").first()).toBeAttached();
    await activate(page, button(own, "Put this button second"), touch);
    await expect(button(own, "Put this button first")).toBeFocused();
    await expect(page.getByText("Moved this button second, not published.").first()).toBeAttached();
    await axeClean(page);
    mode.after(page);
  });

  test("Send to a person with nothing typed says so in the box's own words", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await mode.open(page, browserName, ["faq"]);
    await activate(page, button(bar(page), "Quick changes"), touch);
    await activate(page, button(sheet(page, "What do you want to do?"), "Send to a person"), touch);
    const view = sheet(page, "Send to a person");
    await activate(page, button(view, "Send to a person"), touch);
    const box = view.getByRole("textbox").first();
    await expect(box).toBeFocused();
    await expect(box).toHaveAttribute("aria-invalid", "true");
    await expect(box).toHaveAccessibleDescription(/Type what you need, in up to 1000 characters\.$/);
    await axeClean(page);
    await box.fill("Please add a map.");
    await expect(box).not.toHaveAttribute("aria-invalid", "true");
    await expect(view.getByText("Type what you need, in up to 1000 characters.")).toHaveCount(0);
    mode.after(page);
  });
}

/** A tap on the middle of a word as it is drawn in a typing box. */
async function tapWord(page: Page, box: Locator, word: string): Promise<void> {
  const at = await box.evaluate((node, wanted) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const from = (walker.currentNode.nodeValue ?? "").search(new RegExp(`\\b${wanted}\\b`));
      if (from < 0) continue;
      const range = document.createRange();
      range.setStart(walker.currentNode, from);
      range.setEnd(walker.currentNode, from + wanted.length);
      const rect = range.getClientRects()[0]!;
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
    throw new Error(`no word ${wanted}`);
  }, word);
  await page.touchscreen.tap(at.x, at.y);
}

/** What is selected in the card's own box. */
const picked = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const root = document.getElementById("hl-edit-host")?.shadowRoot as (ShadowRoot & { getSelection?: () => Selection | null }) | null | undefined;
    return String(root?.getSelection?.() ?? window.getSelection() ?? "");
  });
