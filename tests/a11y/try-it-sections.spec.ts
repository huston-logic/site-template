import { expect, test, type Locator, type Page } from "@playwright/test";
import { ADD, axeClean, HEADLINE, HOME_LAST, isTouch, NEW_PAGE_HEADLINE, openScreen, order, OTHER_PAGE, press, SECOND_INDEX, SECOND_TEXT, sheet, watch, webkitHeaders, openMore, asText, fromChanges } from "./edit-sheet-support";

// Sections in try-it mode (docs/superpowers/specs/2026-12-10-edit-mode-build-4-design.md, S11), at phone width, as the sheet shows
// them since build 5: add a section from the picker, move it, remove one and take it back, make a new page and go back, and Reset
// puts the page back. Nothing here is signed in, and the only requests besides the site's own are GETs of static files under /_try-it/.

const secondOf = (page: Page): Locator => page.locator(SECOND_TEXT.selector).first();

async function openOn(page: Page, thing: Locator, touch: boolean, tileName: string): Promise<Locator> {
  const dlg = await openMore(page, thing, touch);
  return openScreen(page, dlg, tileName, touch);
}
/** Opens More on a thing: it starts with the part of the page the thing is in (Move up, Move down, Hide, Remove). */
const sectionRows = openMore;
/** Opens the sheet on a thing and its New screen (Section, Page). */
const newRows = (page: Page, thing: Locator, touch: boolean): Promise<Locator> => openOn(page, thing, touch, "New");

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
    expect(before[0]).toBe(HEADLINE.block);
    expect(before.filter((type) => type !== "").at(-1)).toBe(HOME_LAST);

    // The top section cannot move or go, and says why.
    const heroHeading = page.locator(HEADLINE.selector).first();
    let dlg = await sectionRows(page, heroHeading, touch);
    await expect(dlg.getByRole("button", { name: "Remove", exact: true })).toHaveAttribute("aria-disabled", "true");
    await expect(dlg.getByText("This is the top of the page.", { exact: false }).first()).toBeVisible();
    await axeClean(page);
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();

    // Add a section after the second one.
    dlg = await sectionRows(page, secondOf(page), touch);
    const secondName = (await dlg.locator(".partsub").innerText()).trim();
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();
    dlg = await newRows(page, secondOf(page), touch);
    await press(dlg.getByRole("button", { name: "Section", exact: true }), touch);
    const picker = sheet(page, "Add a section");
    await expect(picker).toBeVisible();
    await expect(picker.getByRole("button", { name: new RegExp(`^${ADD.title}`) })).toBeVisible();
    await axeClean(page);
    await press(picker.getByRole("button", { name: new RegExp(`^${ADD.title}`) }), touch);
    await expect(picker).toBeHidden();

    const faqMark = page.getByRole("button", { name: new RegExp(`^Section ${SECOND_INDEX + 2} of \\d+: ${asText(ADD.part)}, new, not published$`) });
    await expect(faqMark).toBeAttached();
    await expect(faqMark).toBeFocused();
    await expect(bar.getByText(`Added ${ADD.part}, not published`)).toBeAttached();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    expect(await order(page)).toEqual([...before.slice(0, SECOND_INDEX + 1), ADD.type, ...before.slice(SECOND_INDEX + 1)]);
    await expect(page.locator('[data-hl-sect="new"]')).toHaveCount(1);
    await axeClean(page);

    // Move it up: focus stays on its Move up control, and the move is announced.
    const faqHeading = page.locator('[data-hl-sect="new"] [data-hl-f="/heading"]').first();
    dlg = await sectionRows(page, faqHeading, touch);
    await press(dlg.getByRole("button", { name: "Move up", exact: true }), touch);
    await expect(bar.getByText(new RegExp(`^Moved ${asText(ADD.part)} up, now section ${SECOND_INDEX + 1} of \\d+$`))).toBeAttached();
    await expect(dlg.getByRole("button", { name: "Move up", exact: true })).toBeFocused();
    expect(await order(page)).toEqual([...before.slice(0, SECOND_INDEX), ADD.type, ...before.slice(SECOND_INDEX)]);
    // A section added in this draft and then moved is still one change.
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await axeClean(page);

    // The section under the top one cannot go higher, and says why instead of doing nothing.
    if (SECOND_INDEX === 1) {
      const faqUp = dlg.getByRole("button", { name: "Move up", exact: true });
      await expect(faqUp).toHaveAttribute("aria-disabled", "true");
      await expect(dlg.getByText("Nothing can go above the top section.")).toBeVisible();
      await faqUp.click({ force: true });
      await expect(bar.getByText("Nothing can go above the top section.")).toBeAttached();
    }
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();

    // Remove one, then take it back.
    dlg = await sectionRows(page, secondOf(page), touch);
    await press(dlg.getByRole("button", { name: "Remove", exact: true }), touch);
    await expect(dlg).toBeHidden();
    const gone = page.getByRole("group", { name: `Section removed, not published: ${secondName}` });
    await expect(gone).toBeVisible();
    await expect(gone.getByRole("button", { name: `Take back: ${secondName}` })).toBeFocused();
    await expect(page.locator('[data-hl-sect="removed"]')).toHaveCount(1);
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
    expect(await order(page)).not.toContain(before[1]);
    // The new part clear of the site's own header, which stays at the top: a button that has half scrolled under it is not there to press.
    await page.locator('[data-hl-b^="@"]').first().evaluate((node) => window.scrollBy({ top: node.getBoundingClientRect().top - 90, behavior: "instant" }));
    await axeClean(page);
    await press(gone.getByRole("button", { name: `Take back: ${secondName}` }), touch);
    await expect(page.locator('[data-hl-sect="removed"]')).toHaveCount(0);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    expect(await order(page)).toContain(before[1]);

    // Reset reloads the page as it was.
    await Promise.all([page.waitForEvent("load"), fromChanges(page, "Reset", touch)]);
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

  test("a new page made far down a page opens at its top, with its name and its buttons in view", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const low = page.locator("main h2[data-hl-f]").last();
    await low.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
    const rows = await newRows(page, low, touch);
    await press(rows.getByRole("button", { name: "Page", exact: true }), touch);
    const dialog = sheet(page, "New page");
    await dialog.getByLabel("What is the page about?").fill("Our process");
    await dialog.getByLabel("Title on Google").fill("Our process");
    await dialog.getByLabel("The line under the title").fill("A page about the way we work together, with the steps from the first call to the finished job.");
    await press(dialog.getByRole("button", { name: "Make the page" }), touch);
    await expect(page.locator(`[data-hl-page="/our-process"] ${NEW_PAGE_HEADLINE.selector}`)).toBeInViewport();
    await expect(page.getByRole("group", { name: "New page, not published" }).getByRole("button", { name: "Back" })).toBeInViewport();
    // The sheet's step back in the browser's history comes a moment later, and must not move the page again.
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("a new page is drawn in place with a Back button, and takes a section", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const heroHeading = page.locator(HEADLINE.selector).first();
    const rows = await newRows(page, heroHeading, touch);
    await press(rows.getByRole("button", { name: "Page", exact: true }), touch);
    const dialog = sheet(page, "New page");
    await expect(dialog).toBeVisible();
    await axeClean(page);

    // A name that is the site's own address, and a bad description, are refused in words.
    await dialog.getByLabel("What is the page about?").fill("Owner");
    await dialog.getByLabel("Title on Google").fill("Owner page");
    await dialog.getByLabel("The line under the title").fill("Too short");
    await press(dialog.getByRole("button", { name: "Make the page" }), touch);
    await expect(dialog.getByRole("alert")).toContainText("50 to 160");
    await dialog.getByLabel("The line under the title").fill("A page about the way we work together, with the steps from the first call to the finished job.");
    await press(dialog.getByRole("button", { name: "Make the page" }), touch);
    await expect(dialog.getByRole("alert")).toContainText("used by the site already");

    // An address that is already a page is refused too.
    await dialog.getByLabel("What is the page about?").fill(OTHER_PAGE.path.slice(1));
    await press(dialog.getByRole("button", { name: "Make the page" }), touch);
    await expect(dialog.getByRole("alert")).toContainText("already have a page with that address");

    await dialog.getByLabel("What is the page about?").fill("Our process");
    await expect(dialog.getByLabel("Show it in the menu")).toHaveCount(0);
    await press(dialog.getByRole("button", { name: "Make the page" }), touch);
    await expect(dialog).toBeHidden();

    const note = page.getByRole("group", { name: "New page, not published" });
    await expect(note).toBeVisible();
    await expect(note.getByRole("button", { name: "Back" })).toBeVisible();
    const newHero = page.locator(`[data-hl-page="/our-process"] ${NEW_PAGE_HEADLINE.selector}`);
    await expect(newHero).toBeVisible();
    await expect(newHero).toHaveText("Our process");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();

    const newScreen = await newRows(page, newHero, touch);
    await press(newScreen.getByRole("button", { name: "Section", exact: true }), touch);
    const picker = sheet(page, "Add a section");
    await press(picker.getByRole("button", { name: new RegExp(`^${ADD.title}`) }), touch);
    await expect(page.getByRole("button", { name: new RegExp(`^Section 2 of 2: ${asText(ADD.part)}, new, not published$`) })).toBeAttached();
    await expect(page.locator('[data-hl-page="/our-process"] [data-block="faq"]')).toBeVisible();
    await axeClean(page);

    await press(note.getByRole("button", { name: "Back" }), touch);
    await expect(page.locator('[data-hl-page="/our-process"]')).toHaveCount(0);
    await expect(page.locator(`[data-hl-page="/"] [data-block="${HEADLINE.block}"]`)).toBeVisible();
    // A new page counts as one change, with its sections, as the Worker counts it (spec S7); the sheet offers the way back to it.
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    const home = await openOn(page, heroHeading, touch, "Switch page");
    await expect(home.getByRole("button", { name: /^Our process/ })).toBeVisible();
  });

  test("a new part taken out again leaves nothing behind: a line says Undo brings it back, and the keyboard is on the part after it", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const before = await order(page);
    let dlg = await newRows(page, secondOf(page), touch);
    await press(dlg.getByRole("button", { name: "Section", exact: true }), touch);
    await press(sheet(page, "Add a section").getByRole("button", { name: new RegExp(`^${ADD.title}`) }), touch);
    const heading = page.locator('[data-hl-sect="new"] [data-hl-f="/heading"]').first();
    await expect(heading).toHaveAttribute("tabindex", "0");
    dlg = await sectionRows(page, heading, touch);
    await press(dlg.getByRole("button", { name: "Remove", exact: true }), touch);
    await expect(dlg).toBeHidden();
    await expect(bar.getByRole("status").filter({ hasText: "Taken out. Undo brings it back." })).toBeVisible();
    await expect(bar.getByText(`Removed ${ADD.part}, not published. Undo brings it back.`)).toBeAttached();
    await expect(page.getByRole("group", { name: /^Section removed/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: new RegExp(`^Section ${SECOND_INDEX + 2} of ${before.filter((type) => type !== "").length}: `) })).toBeFocused();
    expect(await order(page)).toEqual(before);
    await expect(bar.getByText("No changes yet")).toBeAttached();
    await axeClean(page);
    await press(bar.getByRole("button", { name: `Undo: removed this part of the page: ${ADD.part} from Home` }), touch);
    await expect(page.locator('[data-hl-sect="new"]')).toHaveCount(1);
    await expect(bar.getByText("1 change", { exact: true })).toBeAttached();
  });
});
