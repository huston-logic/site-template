import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, isTouch, order, press, sheet, watch, webkitHeaders } from "./edit-sheet-support";

// Sections in try-it mode (docs/superpowers/specs/2026-12-10-edit-mode-build-4-design.md, S11), at phone width, as the sheet shows
// them since build 5: add a section from the picker, move it, remove one and take it back, make a new page and go back, and Reset
// puts the page back. Nothing here is signed in, and the only requests besides the site's own are GETs of static files under /_try-it/.

const headingOf = (page: Page, block: string): Locator => page.locator(`[data-block="${block}"] [data-hl-f="/heading"]`).first();

/** Opens the sheet on a thing and the "This section" rows. */
async function sectionRows(page: Page, thing: Locator, touch: boolean): Promise<Locator> {
  await thing.scrollIntoViewIfNeeded();
  await activate(page, thing, touch);
  const dlg = sheet(page);
  await expect(dlg).toBeVisible();
  await expect(dlg.locator(":focus")).toHaveCount(1);
  const disclosure = dlg.getByRole("button", { name: /^This section:/ });
  if ((await disclosure.getAttribute("aria-expanded")) !== "true") await disclosure.click();
  await expect(disclosure).toHaveAttribute("aria-expanded", "true");
  return dlg;
}

/** Opens the sheet on a thing and the "This page" rows. */
async function pageRows(page: Page, thing: Locator, touch: boolean): Promise<Locator> {
  await thing.scrollIntoViewIfNeeded();
  await activate(page, thing, touch);
  const dlg = sheet(page);
  await expect(dlg).toBeVisible();
  await expect(dlg.locator(":focus")).toHaveCount(1);
  const disclosure = dlg.getByRole("button", { name: "This page", exact: true });
  if ((await disclosure.getAttribute("aria-expanded")) !== "true") await disclosure.click();
  await expect(disclosure).toHaveAttribute("aria-expanded", "true");
  return dlg;
}

test.describe("sections in try-it mode, at 390 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });

  test("add a section from the picker, move it, remove one and take it back, then Reset", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const before = await order(page);
    expect(before[0]).toBe("hero");
    expect(before[before.length - 1]).toBe("closing-cta");

    // The top section cannot move or go, and says why.
    const heroHeading = page.locator('[data-block="hero"] [data-hl-f="/title"]').first();
    let dlg = await sectionRows(page, heroHeading, touch);
    await expect(dlg.getByRole("button", { name: "Remove", exact: true })).toHaveAttribute("aria-disabled", "true");
    await expect(dlg.getByText("This is the top of the page.", { exact: false }).first()).toBeVisible();
    await axeClean(page);
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();

    // Add a section after the second one.
    const second = before[1]!;
    dlg = await sectionRows(page, headingOf(page, second), touch);
    const secondName = ((await dlg.getByRole("button", { name: /^This section:/ }).locator("span").first().innerText()) ?? "").replace(/^This section:\s*/, "").trim();
    await press(dlg.getByRole("button", { name: "Add a section below", exact: true }), touch);
    const picker = sheet(page, "Add a section");
    await expect(picker).toBeVisible();
    await expect(picker.getByRole("button", { name: /^Questions and answers/ })).toBeVisible();
    await axeClean(page);
    await press(picker.getByRole("button", { name: /^Questions and answers/ }), touch);
    await expect(picker).toBeHidden();

    const faqMark = page.getByRole("button", { name: /^Section 3 of \d+: Questions and answers, new, not published$/ });
    await expect(faqMark).toBeAttached();
    await expect(faqMark).toBeFocused();
    await expect(bar.getByText("Added Questions and answers, not published")).toBeAttached();
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    expect(await order(page)).toEqual([...before.slice(0, 2), "faq", ...before.slice(2)]);
    await expect(page.locator('[data-hl-sect="new"]')).toHaveCount(1);
    await axeClean(page);

    // Move it up: focus stays on its Move up control, and the move is announced.
    const faqHeading = page.locator('[data-hl-sect="new"] [data-hl-f="/heading"]').first();
    dlg = await sectionRows(page, faqHeading, touch);
    await press(dlg.getByRole("button", { name: "Move up", exact: true }), touch);
    await expect(bar.getByText(/^Moved Questions and answers up, now section 2 of \d+$/)).toBeAttached();
    await expect(dlg.getByRole("button", { name: "Move up", exact: true })).toBeFocused();
    expect(await order(page)).toEqual([before[0], "faq", ...before.slice(1)]);
    // A section added in this draft and then moved is still one change.
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await axeClean(page);

    // The section under the top one cannot go higher, and says why instead of doing nothing.
    const faqUp = dlg.getByRole("button", { name: "Move up", exact: true });
    await expect(faqUp).toHaveAttribute("aria-disabled", "true");
    await expect(dlg.getByText("Nothing can go above the top section.")).toBeVisible();
    await faqUp.click({ force: true });
    await expect(bar.getByText("Nothing can go above the top section.")).toBeAttached();
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();

    // Remove one, then take it back.
    dlg = await sectionRows(page, headingOf(page, second), touch);
    await press(dlg.getByRole("button", { name: "Remove", exact: true }), touch);
    await expect(dlg).toBeHidden();
    const gone = page.getByRole("group", { name: `Section removed, not published: ${secondName}` });
    await expect(gone).toBeVisible();
    await expect(gone.getByRole("button", { name: `Take back: ${secondName}` })).toBeFocused();
    await expect(page.locator('[data-hl-sect="removed"]')).toHaveCount(1);
    await expect(bar.getByText("2 changes, only in this tab")).toBeVisible();
    expect(await order(page)).not.toContain(before[1]);
    await axeClean(page);
    await press(gone.getByRole("button", { name: `Take back: ${secondName}` }), touch);
    await expect(page.locator('[data-hl-sect="removed"]')).toHaveCount(0);
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    expect(await order(page)).toContain(before[1]);

    // Reset reloads the page as it was.
    await Promise.all([page.waitForEvent("load"), activate(page, bar.getByRole("button", { name: "Reset" }), touch)]);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    expect(await order(page)).toEqual(before);
    await expect(page.locator("[data-hl-sect]")).toHaveCount(0);

    const outside = seen.filter((r) => {
      const url = new URL(r.url());
      return url.origin !== new URL(page.url()).origin || url.pathname.startsWith("/owner/") || url.pathname.startsWith("/api/");
    });
    expect(outside.map((r) => r.url())).toEqual([]);
    expect(seen.filter((r) => r.method() !== "GET" && r.method() !== "HEAD").map((r) => `${r.method()} ${r.url()}`)).toEqual([]);
    expect(seen.some((r) => new URL(r.url()).pathname === "/_try-it/sections.json")).toBe(true);
  });

  test("a new page is drawn in place with a Back button, and takes a section", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const heroHeading = page.locator('[data-block="hero"] [data-hl-f="/title"]').first();
    const rows = await pageRows(page, heroHeading, touch);
    await press(rows.getByRole("button", { name: "New page", exact: true }), touch);
    const dialog = sheet(page, "New page");
    await expect(dialog).toBeVisible();
    await axeClean(page);

    // A name that is the site's own address, and a bad description, are refused in words.
    await dialog.getByLabel("Page name").fill("Owner");
    await dialog.getByLabel("Title for search (max 60)").fill("Owner page");
    await dialog.getByLabel("Description for search (50 to 160)").fill("Too short");
    await press(dialog.getByRole("button", { name: "Make the page" }), touch);
    await expect(dialog.getByRole("alert")).toContainText("50 to 160");
    await dialog.getByLabel("Description for search (50 to 160)").fill("A page about the way we work together, with the steps from the first call to the finished job.");
    await press(dialog.getByRole("button", { name: "Make the page" }), touch);
    await expect(dialog.getByRole("alert")).toContainText("used by the site already");

    // An address that is already a page is refused too.
    await dialog.getByLabel("Page name").fill("About");
    await press(dialog.getByRole("button", { name: "Make the page" }), touch);
    await expect(dialog.getByRole("alert")).toContainText("already have a page with that address");

    await dialog.getByLabel("Page name").fill("Our process");
    await dialog.getByLabel("Show it in the menu").check();
    await press(dialog.getByRole("button", { name: "Make the page" }), touch);
    await expect(dialog).toBeHidden();

    const note = page.getByRole("group", { name: "New page, not published" });
    await expect(note).toBeVisible();
    await expect(note.getByRole("button", { name: "Back" })).toBeVisible();
    const newHero = page.locator('[data-hl-page="/our-process"] [data-block="hero"] [data-hl-f="/title"]');
    await expect(newHero).toBeVisible();
    await expect(newHero).toHaveText("Our process");
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();

    const newRows = await pageRows(page, newHero, touch);
    await press(newRows.getByRole("button", { name: "Add a section", exact: true }), touch);
    const picker = sheet(page, "Add a section");
    await press(picker.getByRole("button", { name: /^Questions and answers/ }), touch);
    await expect(page.getByRole("button", { name: /^Section 2 of 2: Questions and answers, new, not published$/ })).toBeAttached();
    await expect(page.locator('[data-hl-page="/our-process"] [data-block="faq"]')).toBeVisible();
    await axeClean(page);

    await press(note.getByRole("button", { name: "Back" }), touch);
    await expect(page.locator('[data-hl-page="/our-process"]')).toHaveCount(0);
    await expect(page.locator('[data-hl-page="/"] [data-block="hero"]')).toBeVisible();
    // A new page counts as one change, with its sections, as the Worker counts it (spec S7); the sheet offers the way back to it.
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    const home = await pageRows(page, heroHeading, touch);
    await expect(home.getByRole("button", { name: "Go to: Our process" })).toBeVisible();
  });
});
