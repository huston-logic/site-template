import { expect, test, type Locator, type Page } from "@playwright/test";
import { axeClean, brandFixedRefusal, headline, HEADLINE_LABEL, isTouch, openScreen, OTHER_PAGE, otherPageUrl, press, sheet, webkitHeaders } from "./edit-sheet-support";

// Edit mode build 8, looks, in try-it mode (the demo), at 390 wide with no sign-in: the same Looks group, a look kept in the tab.
const hex = (rgb: string): string => "#" + (rgb.match(/\d+/g) ?? []).slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("");
const green = (page: Page): Promise<string> => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim());
const headingFont = (page: Page): Promise<string> => page.locator("h1").first().evaluate((h) => getComputedStyle(h).fontFamily);

test.describe("Edit mode build 8: Looks in try-it mode, at 390 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });
  const toStyle = async (page: Page, touch: boolean): Promise<{ bar: Locator; style: Locator }> => {
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await headline(page).scrollIntoViewIfNeeded();
    await press(headline(page), touch);
    const style = await openScreen(page, sheet(page, HEADLINE_LABEL), "Style", touch);
    return { bar, style };
  };

  test("a look changes the colors and fonts, a second page keeps it, and Take it back undoes it", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const { bar, style } = await toStyle(page, touch);
    if (await brandFixedRefusal(style)) return;
    const original = await green(page);
    const group = style.getByRole("group", { name: "Looks" });
    await expect(group.locator("button.look").first()).toHaveAccessibleName(/^Your look now/);
    const offer = group.getByRole("button", { name: /^Try the look / }).first();
    const brand = hex(await offer.locator(".lk-eye").evaluate((n) => getComputedStyle(n).color));
    const family = /HL Edit ([^",]+)/.exec(await offer.locator(".lk-head").evaluate((n) => getComputedStyle(n).fontFamily))?.[1] ?? "";
    expect(family).not.toBe("");
    await press(offer, touch);
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await expect.poll(() => green(page)).toBe(brand);
    await expect.poll(() => headingFont(page)).toContain("HL Edit " + family);
    await page.keyboard.press("Escape");

    await press(headline(page), touch);
    const pages = await openScreen(page, sheet(page, HEADLINE_LABEL), "Switch page", touch);
    await press(pages.getByRole("button", { name: OTHER_PAGE.name, exact: true }), touch);
    await expect(page).toHaveURL(otherPageUrl("(\\?try-it)?"));
    // The demo is ready on the new page once the bar shows the tab's count; a tap before that opens no sheet.
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await expect.poll(() => green(page)).toBe(brand);
    await expect.poll(() => headingFont(page)).toContain("HL Edit " + family);
    await page.keyboard.press("Escape");

    await press(headline(page), touch);
    const again = await openScreen(page, sheet(page, HEADLINE_LABEL), "Style", touch);
    if (await brandFixedRefusal(again)) return;
    await press(again.getByRole("button", { name: "Take it back" }), touch);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await expect.poll(() => green(page)).toBe(original);
  });

  test("the Style screen with Looks is axe clean and a look counts as one change", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const { bar, style } = await toStyle(page, touch);
    if (await brandFixedRefusal(style)) return;
    await axeClean(page);
    await press(style.getByRole("group", { name: "Looks" }).getByRole("button", { name: /^Try the look / }).first(), touch);
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await axeClean(page);
  });
});
