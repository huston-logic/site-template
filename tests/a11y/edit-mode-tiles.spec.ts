import { expect, test, type Page } from "@playwright/test";
import { assets, axeClean, changeWords, headline, isTouch, openScreen, order, ownerSession, sheet, tile } from "./edit-sheet-support";

// Edit mode build 6, the tile sheet, as the owner sees it at 390 wide (docs/superpowers/specs/2026-12-12-edit-mode-build-6-design.md,
// the proof list): the tiles, each tile's screen, Back, the pages, the every-page line, Style and Send this to Huston Logic. Every
// /owner/** request is answered by the real Worker route code over the editor's fakes.
const EVERY = "This shows on every page. A change here changes them all.";

test.describe("the tile sheet for the owner, at 390 wide", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ownerSession(page, context, browserName, undefined, { assets });
  });
  const ready = async (page: Page, path = "/"): Promise<ReturnType<Page["getByRole"]>> => {
    await page.goto(path);
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText(/No unpublished changes|unpublished change/)).toBeVisible();
    return bar;
  };

  test("a headline opens the tiles: Text, the grid, the ask row; Text opens the top card", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    await headline(page).scrollIntoViewIfNeeded();
    await (touch ? headline(page).tap() : headline(page).click());
    const dlg = sheet(page, "Headline");
    await expect(dlg).toBeVisible();
    await expect(tile(dlg, "Text")).toBeFocused();
    for (const name of ["Section", "Page", "New", "Style"]) await expect(tile(dlg, name)).toBeVisible();
    await expect(tile(dlg, "Files")).toHaveCount(0);
    await expect(dlg.getByRole("button", { name: "Ask for something else" })).toBeVisible();
    await expect(dlg.getByText("This headline")).toHaveCount(0);
    // The tiles fit without scrolling, and the sheet is about half the screen at most.
    const fits = await dlg.locator(".sbody").evaluate((n) => n.scrollHeight <= n.clientHeight + 1);
    expect(fits).toBe(true);
    expect((await dlg.boundingBox())!.height).toBeLessThanOrEqual(844 * 0.52 + 1);
    for (const name of ["Text", "Section", "Page", "New", "Style"]) expect((await tile(dlg, name).boundingBox())!.height).toBeGreaterThanOrEqual(64);
    await axeClean(page);
    // With the ask box off, Text goes straight to typing.
    await (touch ? tile(dlg, "Text").tap() : tile(dlg, "Text").click());
    await expect(page.locator("dialog.sheet")).toBeHidden();
    if (touch) await expect(page.getByRole("dialog", { name: "Headline" }).getByRole("textbox")).toBeFocused();
    else await expect(page.locator("[contenteditable]")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
  });

  test("a button's words change, and where it goes is a draft change that shows on the page", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    const label = page.locator('[data-block="hero"] a [data-hl-f$="/label"]').first();
    await label.scrollIntoViewIfNeeded();
    const link = page.locator('[data-block="hero"] a:has([data-hl-f$="/label"])').first();
    const before = await link.getAttribute("href");
    await changeWords(page, label, touch, "Call me now");
    await expect(label).toContainText("Call me now");
    await expect(bar.getByText("1 unpublished change")).toBeVisible();

    await (touch ? label.tap() : label.click());
    const dlg = sheet(page, "Button");
    await expect(dlg).toBeVisible();
    const screen = await openScreen(page, dlg, "Button", touch);
    await (touch ? screen.getByRole("button", { name: "Change where it goes" }).tap() : screen.getByRole("button", { name: "Change where it goes" }).click());
    const goes = sheet(page, "Change where it goes");
    await expect(goes.getByText(`Goes to: ${before}`)).toBeVisible();
    await axeClean(page);
    // A bad address is refused in words; a page of the site is saved.
    await goes.getByLabel("Web address").fill("http://not-secure.example");
    await goes.getByRole("button", { name: "Use this address" }).click();
    await expect(goes.getByRole("alert")).toContainText("https://");
    const target = goes.getByRole("button", { name: /^(About|Contact)$/ }).first();
    const name = (await target.textContent())!.trim();
    await target.click();
    await expect(goes).toBeHidden();
    await expect(link).toHaveAttribute("href", name === "About" ? "/about" : "/contact");
    await expect(bar.getByText("2 unpublished changes")).toBeVisible();
  });

  test("Section: Move down from its own screen; Back returns to the tiles", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await ready(page);
    // The template's page cannot move its middle section, so one is added first (New, then Section).
    await (touch ? headline(page).tap() : headline(page).click());
    const add = await openScreen(page, sheet(page), "New", touch);
    await add.getByRole("button", { name: "Section", exact: true }).click();
    await sheet(page, "Add a section").getByRole("button", { name: /^Questions and answers/ }).click();
    const fresh = page.locator('[data-hl-sect="new"] [data-hl-f]').first();
    await fresh.scrollIntoViewIfNeeded();
    const before = await order(page);
    await (touch ? fresh.tap() : fresh.click());
    const screen = await openScreen(page, sheet(page), "Section", touch);
    await axeClean(page);
    await screen.getByRole("button", { name: "Move down" }).click();
    await expect.poll(() => order(page)).not.toEqual(before);
    await screen.getByRole("button", { name: "Back", exact: true }).click();
    await expect(tile(sheet(page), "Section")).toBeFocused();
  });

  test("Page: another page is one tap away and the draft count survives; This page's details are one form", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    await changeWords(page, headline(page), touch, "A headline for the tour");
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await (touch ? headline(page).tap() : headline(page).click());
    const pages = await openScreen(page, sheet(page), "Page", touch);
    await expect(pages.locator('[aria-current="page"]')).toHaveCount(1);
    await axeClean(page);

    // This page's name and search words: one form, saved through the draft route.
    await pages.getByRole("button", { name: /^Title for search:/ }).click();
    const form = sheet(page, "This page");
    await form.getByLabel("Title for search").fill("A fresh title for search");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(bar.getByText("2 unpublished changes")).toBeVisible();

    await (touch ? headline(page).tap() : headline(page).click());
    const again = await openScreen(page, sheet(page), "Page", touch);
    await again.getByRole("button", { name: "About", exact: true }).click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(bar.getByText("2 unpublished changes")).toBeVisible();
  });

  test("a footer phone says it shows on every page, and the review says so too", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    const phone = page.locator('footer [data-hl-doc="settings:business"] [data-hl-f="/phone"]');
    await phone.scrollIntoViewIfNeeded();
    const dlg = await (async () => {
      await (touch ? phone.tap() : phone.click());
      const d = sheet(page, "Phone number");
      await expect(d).toBeVisible();
      return d;
    })();
    await expect(dlg.getByText(EVERY)).toBeVisible();
    await axeClean(page);
    await page.keyboard.press("Escape");
    await changeWords(page, phone, touch, "555 0188");
    await bar.getByRole("button", { name: "Review and publish" }).click();
    const review = page.getByRole("dialog", { name: "Review your changes" });
    await expect(review).toContainText("Shows on every page:");
    await axeClean(page);
  });

  test("Style: a color changes the page at once, an unreadable one is refused in words, and the review shows the preview", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    await (touch ? headline(page).tap() : headline(page).click());
    const style = await openScreen(page, sheet(page), "Style", touch);
    await expect(style.getByText(EVERY)).toBeVisible();
    await axeClean(page);
    const var0 = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim());
    const swatch = style.locator('button.swatch[aria-label^="Brand color"][aria-pressed="false"]').first();
    await swatch.click();
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim())).not.toBe(var0);
    // Show before takes the draft's colors off; the owner's own color input is refused when it is hard to read.
    await style.getByLabel("Other brand color").fill("#f5e663");
    await style.getByRole("button", { name: "Use this color for brand color" }).click();
    await expect(style.getByRole("alert")).toContainText("not strong enough");
    await expect(style.getByText("New fonts show on the page once published.").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await bar.getByRole("button", { name: "Show before" }).click();
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim())).toBe(var0);
    await bar.getByRole("button", { name: "Show before" }).click();

    await bar.getByRole("button", { name: "Review and publish" }).click();
    const review = page.getByRole("dialog", { name: "Review your changes" });
    await expect(review.getByText("Brand changes show on a preview first.")).toBeVisible();
    await expect(review).toContainText("Shows on every page:");
    await axeClean(page);
    await review.getByRole("button", { name: "Publish" }).click();
    await expect(bar.getByText(/Change \d+: checking/)).toBeVisible();
  });

  test("a fixed image offers Send this to Huston Logic, and the answer shows", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await ready(page);
    await page.evaluate(() => {
      const wrap = document.querySelectorAll("[data-hl-page] > [data-hl-b]")[1]!;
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
    await (touch ? img.tap() : img.click());
    const dlg = sheet(page, "Photo");
    await expect(tile(dlg, "Image")).toHaveCount(0);
    const send = await openScreen(page, dlg, "Send this to Huston Logic", touch);
    await expect(send.getByText("Huston Logic reads it and replies. Nothing on your site changes.")).toBeVisible();
    await axeClean(page);
    await send.getByLabel("What would you like Huston Logic to do?").fill("Please change this picture to our shop front.");
    await send.getByRole("button", { name: "Send this to Huston Logic" }).click();
    await expect(send.getByRole("status")).not.toBeEmpty();
    await axeClean(page);
  });

  test("New: a section is added from the picker", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    const before = await order(page);
    await (touch ? headline(page).tap() : headline(page).click());
    const view = await openScreen(page, sheet(page), "New", touch);
    await axeClean(page);
    await view.getByRole("button", { name: "Section", exact: true }).click();
    await sheet(page, "Add a section").getByRole("button", { name: /^Questions and answers/ }).click();
    await expect(page.locator('[data-hl-sect="new"]')).toHaveCount(1);
    expect((await order(page)).length).toBe(before.length + 1);
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
  });
});
