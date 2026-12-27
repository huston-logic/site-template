import { expect, test, type Locator, type Page } from "@playwright/test";
import { assets, axeClean, brandFixedRefusal, expectNoWrites, expectShortened, headline, HEADLINE_RAW, OTHER_PAGE, otherPageUrl, ownerSession, SECOND_TEXT, sheet, tile, watch, webkitHeaders, fromChanges, closeChanges } from "./edit-sheet-support";

// Edit mode build 10, add-on C: the editor on a computer, at 1280 wide with a mouse and a keyboard (no touch). The sheet is a side
// panel on the right (24rem, full height), the page keeps its width minus the panel, a hover outlines what a click would pick, and
// everything works by keyboard alone. Owner flows run over the real Worker routes and the editor's fakes; the demo runs with no
// sign-in. Phones are unchanged (the specs at 390 wide).
test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false });

const PANEL = 24 * 16;
const hex = (rgb: string): string => "#" + (rgb.match(/\d+/g) ?? []).slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("");
const green = (page: Page): Promise<string> => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim());

/** A click on a thing, then More: beside the words being typed in place, or at the end of the thing's own screen. */
async function clickMore(page: Page, thing: Locator): Promise<Locator> {
  await thing.click();
  await page.locator('[data-act="more"]').filter({ visible: true }).last().click();
  const dlg = sheet(page, "More");
  await expect(dlg).toBeVisible();
  await expect(dlg.locator(":focus:not(.sclose)")).toHaveCount(1);
  return dlg;
}

/** The sheet is a panel on the right edge, narrow, full height, and the thing it is about stays in view to its left. */
async function expectPanel(page: Page, thing: Locator): Promise<void> {
  const box = (await page.locator("dialog.sheet").boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(PANEL + 1);
  expect(box.width).toBeLessThan(1280 / 2);
  expect(Math.round(box.x + box.width)).toBe(1280);
  expect(box.height).toBeGreaterThanOrEqual(790);
  const t = (await thing.boundingBox())!;
  expect(t.x + t.width).toBeLessThanOrEqual(box.x + 1);
  expect(t.y).toBeGreaterThanOrEqual(0);
  expect(t.y + t.height).toBeLessThanOrEqual(800);
}

test.describe("Edit mode on a computer, signed in, at 1280 wide", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    await ownerSession(page, context, browserName, undefined, { assets });
  });
  const ready = async (page: Page): Promise<Locator> => {
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText(/No changes yet|\d+ changes?/)).toBeVisible();
    return bar;
  };

  test("a click on words types in place and is saved; More opens a side panel that never covers the thing", async ({ page }) => {
    const bar = await ready(page);
    const hero = headline(page);
    const dlg = await clickMore(page, hero);
    await expect(dlg.locator(".sbody :focus")).toHaveCount(1);
    await expectPanel(page, hero);
    // The page keeps its width minus the panel: nothing scrolls sideways.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await axeClean(page);

    await dlg.getByRole("button", { name: "Back", exact: true }).click();
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await hero.click();
    await expect(page.locator("dialog.sheet")).toBeHidden();
    const field = page.locator("[contenteditable]");
    await expect(field).toBeFocused();
    // The words are where they were, and the page has its full width back.
    expect(await page.evaluate(() => document.documentElement.style.paddingRight)).toBe("");
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Typed on a computer");
    await page.keyboard.press("Enter");
    await expect(hero).toHaveText("Typed on a computer");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await axeClean(page);
  });

  test("a hover outlines what a click would pick, and only then", async ({ page }) => {
    await ready(page);
    const hero = headline(page);
    await hero.hover();
    await expect(hero).toHaveAttribute("data-hl-hover", "");
    expect(await hero.evaluate((n) => getComputedStyle(n).outlineStyle)).toBe("dashed");
    // A paragraph of words that are not a field outlines the words a click would name; a gap outlines the section.
    const para = page.locator(`[data-block="${SECOND_TEXT.block}"] p:not([data-hl-f])`).first();
    if (await para.count()) {
      await para.scrollIntoViewIfNeeded();
      await para.hover();
      await expect(page.locator("[data-hl-hover]")).toHaveCount(1);
      await expect(hero).not.toHaveAttribute("data-hl-hover", "");
    }
    await page.mouse.move(2, 2);
    await headline(page).scrollIntoViewIfNeeded();
    await hero.hover();
    await hero.click();
    await expect(page.locator("[contenteditable]")).toBeFocused();
    await expect(page.locator("[data-hl-hover]")).toHaveCount(0);
  });

  test("a click on the page behind the panel closes it and opens what is under the mouse, with the page still in place", async ({ page }) => {
    await ready(page);
    const hero = headline(page);
    await clickMore(page, hero);
    const second = page.locator(SECOND_TEXT.selector).first();
    await second.scrollIntoViewIfNeeded();
    const where = (await second.boundingBox())!;
    await page.mouse.click(where.x + 4, where.y + 4);
    // Words are typed at once: the panel goes and the page has its full width back.
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(second).toHaveAttribute("data-hl-editing", "");
    await expect(hero).not.toHaveAttribute("data-hl-target", "");
    expect(await page.evaluate(() => document.documentElement.style.paddingRight)).toBe("");
    await page.keyboard.press("Escape");
    await expect(second).toBeFocused();
    // A section behind the panel opens in the same one panel.
    await clickMore(page, hero);
    const wrap = page.locator(`[data-block="${SECOND_TEXT.block}"]`).first();
    const at = (await wrap.boundingBox())!;
    await page.mouse.click(at.x + 3, at.y + 3);
    await expect(sheet(page, "This part of the page")).toBeVisible();
    await expect(page.locator("dialog.sheet")).toHaveCount(1);
    await expect(wrap).toHaveAttribute("data-hl-target", "");
  });

  test("the keyboard alone: Enter types, Tab reaches More and a tile, Escape returns to the thing", async ({ page }) => {
    const bar = await ready(page);
    const hero = headline(page);
    await hero.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("[contenteditable]")).toBeFocused();
    // Tab goes from the words to their own buttons, More the last of them.
    const more = page.getByRole("region", { name: "Edit text" }).getByRole("button", { name: "More", exact: true });
    for (let i = 0; i < 8 && !(await more.evaluate((n) => (n.getRootNode() as ShadowRoot).activeElement === n)); i++) await page.keyboard.press("Tab");
    await expect(more).toBeFocused();
    await page.keyboard.press("Enter");
    const dlg = sheet(page, "More");
    await expect(dlg).toBeVisible();
    await expect(dlg.locator(".sbody :focus")).toHaveCount(1);
    // Tab walks the panel's tiles in reading order and stays inside it.
    let found = false;
    for (let i = 0; i < 14 && !found; i++) {
      await page.keyboard.press("Tab");
      found = await tile(dlg, "Style").evaluate((n) => n.getRootNode() instanceof ShadowRoot && (n.getRootNode() as ShadowRoot).activeElement === n);
    }
    expect(found).toBe(true);
    await page.keyboard.press("Enter");
    const style = sheet(page, "Style");
    await expect(style).toBeVisible();
    await expect(style.locator(":focus")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(hero).toBeFocused();
    // Enter on it again and type with no mouse at all.
    await page.keyboard.press("Enter");
    await expect(page.locator("[contenteditable]")).toBeFocused();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Keys only");
    await page.keyboard.press("Enter");
    await expect(hero).toHaveText("Keys only");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    // Undo by keyboard.
    const undo = bar.getByRole("button", { name: /^Undo: / });
    await undo.focus();
    await page.keyboard.press("Enter");
    await expect(bar.getByText("No changes yet")).toBeVisible();
  });

  test("a button's words and where it goes", async ({ page }) => {
    const bar = await ready(page);
    const label = page.locator('main a [data-hl-f$="/label"]').first();
    const link = page.locator('main a:has([data-hl-f$="/label"])').first();
    await label.click();
    await expect(page.locator("[contenteditable]")).toBeFocused();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Call me now");
    await page.keyboard.press("Enter");
    await expect(label).toContainText("Call me now");
    await label.click();
    await page.getByRole("region", { name: "Edit text" }).getByRole("button", { name: /^Where it goes: / }).click();
    await expectPanel(page, label);
    const goes = sheet(page, "Change where it goes");
    await expect(goes.getByText(/^(Goes to: [^/]|Calls |Emails )/)).toBeVisible();
    const target = goes.getByRole("button", { name: OTHER_PAGE.name, exact: true }).first();
    const name = (await target.textContent())!.trim();
    await target.click();
    await expect(link).toHaveAttribute("href", name === OTHER_PAGE.name ? OTHER_PAGE.path : "/contact");
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
  });

  test("Switch page, Style with Looks (try, then take back), Undo and Redo", async ({ page }) => {
    const bar = await ready(page);
    const original = await green(page);
    await clickMore(page, headline(page));
    const style = await (async () => {
      await tile(sheet(page, "More"), "Style").click();
      return sheet(page, "Style");
    })();
    await expectPanel(page, headline(page));
    // A fixed-brand site shows the refusal instead of Looks, and the rest of this walk is the other tests'.
    if (await brandFixedRefusal(style)) return;
    const group = style.getByRole("group", { name: "Looks" });
    const offer = group.getByRole("button", { name: /^Try the look / }).first();
    const brand = hex(await offer.locator(".lk-eye").evaluate((n) => getComputedStyle(n).color));
    await offer.click();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect.poll(() => green(page)).toBe(brand);
    await page.keyboard.press("Escape");

    await clickMore(page, headline(page));
    await tile(sheet(page, "More"), "Switch page").click();
    await sheet(page, "Switch page").getByRole("button", { name: OTHER_PAGE.name, exact: true }).click();
    await expect(page).toHaveURL(otherPageUrl());
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect.poll(() => green(page)).toBe(brand);

    await clickMore(page, headline(page));
    await tile(sheet(page, "More"), "Style").click();
    await sheet(page, "Style").getByRole("button", { name: "Take it back" }).click();
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await expect.poll(() => green(page)).toBe(original);
    await page.keyboard.press("Escape");

    // Undo and Redo of a text change, from the bar.
    const hero = headline(page);
    const was = await hero.innerText();
    await hero.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Redo me");
    await page.keyboard.press("Enter");
    await expect(hero).toHaveText("Redo me");
    await bar.getByRole("button", { name: /^Undo: / }).click();
    await expect(hero).toHaveText(was);
    await fromChanges(page, /^Redo: /, false);
    await closeChanges(page);
    await expect(hero).toHaveText("Redo me");
    await axeClean(page);
  });

  test("an ask, and Send this to Huston Logic", async ({ page, context, browserName }) => {
    // The fake AI is on for this one.
    await context.clearCookies();
    await ownerSession(page, context, browserName, undefined, { ai: {}, assets });
    const bar = await ready(page);
    const hero = headline(page);
    await hero.click();
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    const view = sheet(page);
    await expect(view).toBeVisible();
    await expectPanel(page, hero);
    await view.getByLabel("Ask for a change").fill("make the headline shorter");
    await view.getByRole("button", { name: "Send", exact: true }).click();
    await expect(hero).toHaveText("A shorter headline");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await axeClean(page);

    // Send this to Huston Logic, from a picture the editor cannot change.
    await page.evaluate(() => {
      const wrap = document.querySelectorAll("[data-hl-page] > [data-hl-b]:not([data-hl-gone])")[1]!;
      const img = document.createElement("img");
      img.id = "fixed-test-img";
      img.src = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
      img.alt = "";
      img.width = 240;
      img.height = 120;
      img.style.display = "block";
      wrap.prepend(img);
    });
    const img = page.locator("#fixed-test-img");
    await img.scrollIntoViewIfNeeded();
    await img.click();
    await tile(sheet(page, "Part of the design"), "Send this to Huston Logic").click();
    const send = sheet(page, "Send this to Huston Logic");
    await send.getByLabel("What would you like Huston Logic to do?").fill("Please change this picture to our shop front.");
    await send.getByRole("button", { name: "Send this to Huston Logic" }).click();
    await send.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(send.getByRole("status")).not.toBeEmpty();
    await axeClean(page);
  });
});

test.describe("the demo on a computer, at 1280 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await webkitHeaders(page, browserName);
  });

  test("edit text, Switch page, a look and taking it back, Undo and Redo, a sample ask, Send says nothing is sent", async ({ page }) => {
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const hero = headline(page);
    await hero.hover();
    await expect(hero).toHaveAttribute("data-hl-hover", "");

    await clickMore(page, hero);
    await expectPanel(page, hero);
    await axeClean(page);
    await page.keyboard.press("Escape");
    await hero.click();
    await expect(page.locator("[contenteditable]")).toBeFocused();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Demo on a computer");
    await page.keyboard.press("Enter");
    await expect(hero).toHaveText("Demo on a computer");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await bar.getByRole("button", { name: /^Undo/ }).click();
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await fromChanges(page, /^Redo/, false);
    await closeChanges(page);
    await expect(hero).toHaveText("Demo on a computer");

    // A look, then Switch page keeps it, then Take it back.
    const original = await green(page);
    await clickMore(page, hero);
    await tile(sheet(page, "More"), "Style").click();
    if (await brandFixedRefusal(sheet(page, "Style"))) return;
    const offer = sheet(page, "Style").getByRole("group", { name: "Looks" }).getByRole("button", { name: /^Try the look / }).first();
    const brand = hex(await offer.locator(".lk-eye").evaluate((n) => getComputedStyle(n).color));
    await offer.click();
    await expect.poll(() => green(page)).toBe(brand);
    await page.keyboard.press("Escape");
    await clickMore(page, hero);
    await tile(sheet(page, "More"), "Switch page").click();
    await sheet(page, "Switch page").getByRole("button", { name: OTHER_PAGE.name, exact: true }).click();
    await expect(page).toHaveURL(otherPageUrl("(\\?.*)?"));
    await expect(bar.getByText(/\d+ changes?/)).toBeVisible();
    await expect.poll(() => green(page)).toBe(brand);
    await clickMore(page, headline(page));
    await tile(sheet(page, "More"), "Style").click();
    await sheet(page, "Style").getByRole("button", { name: "Take it back" }).click();
    await expect.poll(() => green(page)).toBe(original);
    await page.keyboard.press("Escape");

    // A sample ask.
    await headline(page).click();
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    const ask = sheet(page);
    await ask.getByRole("button", { name: /^Make this headline shorter/ }).click();
    await expectShortened(headline(page), HEADLINE_RAW);
    await axeClean(page);

    // Send this to Huston Logic.
    await page.evaluate(() => {
      const wrap = document.querySelectorAll("[data-hl-page] > [data-hl-b]:not([data-hl-gone])")[1]!;
      const img = document.createElement("img");
      img.id = "fixed-test-img";
      img.src = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
      img.alt = "";
      img.width = 240;
      img.height = 120;
      img.style.display = "block";
      wrap.prepend(img);
    });
    const img = page.locator("#fixed-test-img");
    await img.scrollIntoViewIfNeeded();
    await img.click();
    await tile(sheet(page, "Part of the design"), "Send this to Huston Logic").click();
    const send = sheet(page, "Send this to Huston Logic");
    await send.getByLabel("What would you like Huston Logic to do?").fill("Change this picture, please.");
    await send.getByRole("button", { name: "Send this to Huston Logic" }).click();
    await send.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(send.getByRole("status")).toContainText("On your own site");
    expectNoWrites(seen);
  });
});
