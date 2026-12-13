import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { assets, axeClean, brandFixedRefusal, headline, HEADLINE_LABEL, isTouch, openScreen, OTHER_PAGE, otherPageUrl, ownerSession, pageFiles, press, sheet } from "./edit-sheet-support";

// Edit mode build 8, looks (docs/superpowers/specs/2026-12-13-edit-mode-build-8-design.md, L1 to L5), as the owner sees them at 390
// wide: the Looks group on the Style screen, a look trying on every page, Take it back, and the review's one "New look:" line.
// Every /owner/** request is answered by the real Worker route code over the editor's fakes.
const PALE = "#f5e663";
const hex = (rgb: string): string => "#" + (rgb.match(/\d+/g) ?? []).slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("");
const green = (page: Page): Promise<string> => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim());
const headingFont = (page: Page): Promise<string> => page.locator("h1").first().evaluate((h) => getComputedStyle(h).fontFamily);

// The brand file with an unreadable pale yellow among the approved brand colors: it must never be offered.
function brandWithPale(): string {
  const brand = JSON.parse(readFileSync("src/content/brand.json", "utf8")) as { approved: { brand: string[] } };
  brand.approved.brand.push(PALE);
  return JSON.stringify(brand);
}

async function expectTargets(scope: Locator, minimum = 44): Promise<void> {
  const boxes = await scope.locator("button:visible").evaluateAll((nodes) => nodes.map((n) => ({ name: (n.getAttribute("aria-label") ?? n.textContent ?? n.tagName).trim().slice(0, 40), h: n.getBoundingClientRect().height })));
  for (const box of boxes) expect(box.h, `${box.name} is tall enough`).toBeGreaterThanOrEqual(minimum);
}

test.describe("Edit mode build 8: Looks for the owner, at 390 wide", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ownerSession(page, context, browserName, { ...pageFiles(), "src/content/brand.json": brandWithPale() }, { assets });
  });
  const toStyle = async (page: Page, touch: boolean): Promise<{ bar: Locator; style: Locator }> => {
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText(/No unpublished changes|unpublished change/)).toBeVisible();
    await headline(page).scrollIntoViewIfNeeded();
    await press(headline(page), touch);
    const style = await openScreen(page, sheet(page, HEADLINE_LABEL), "Style", touch);
    return { bar, style };
  };

  test("Looks shows Your look now first and at least three offers, never an unreadable approved color", async ({ page }, testInfo) => {
    const { style } = await toStyle(page, isTouch(testInfo));
    if (await brandFixedRefusal(style)) return;
    const group = style.getByRole("group", { name: "Looks" });
    await expect(group).toBeVisible();
    const cards = group.locator("button.look");
    expect(await cards.count()).toBeGreaterThanOrEqual(4);
    await expect(cards.first()).toHaveAccessibleName(/^Your look now/);
    const offers = group.getByRole("button", { name: /^Try the look / });
    expect(await offers.count()).toBeGreaterThanOrEqual(3);
    for (const card of await offers.all()) {
      const name = (await card.getAttribute("aria-label")) ?? "";
      expect(name.toLowerCase()).not.toContain("yellow");
      expect(await card.evaluate((n) => n.outerHTML.toLowerCase())).not.toContain(PALE);
      expect(hex(await card.locator(".lk-eye").evaluate((n) => getComputedStyle(n).color))).not.toBe(PALE);
    }
    await expect(cards.first()).toHaveAttribute("aria-pressed", "true");
    await axeClean(page);
    await expectTargets(group);
    await press(group.getByRole("button", { name: "Ask for a new look" }), isTouch(testInfo));
    await expect(sheet(page, "Send this to Huston Logic").getByLabel("What would you like Huston Logic to do?")).toHaveValue("A new look: ");
  });

  test("trying a look changes the colors and fonts on every page, and Take it back puts them back", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const { bar, style } = await toStyle(page, touch);
    if (await brandFixedRefusal(style)) return;
    const original = await green(page);
    const group = style.getByRole("group", { name: "Looks" });
    const offer = group.getByRole("button", { name: /^Try the look / }).first();
    const brand = hex(await offer.locator(".lk-eye").evaluate((n) => getComputedStyle(n).color));
    const family = /HL Edit ([^",]+)/.exec(await offer.locator(".lk-head").evaluate((n) => getComputedStyle(n).fontFamily))?.[1] ?? "";
    expect(family).not.toBe("");
    await press(offer, touch);
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await expect(sheet(page, "Style").locator("p.snote", { hasText: /is on every page, not published\./ })).toBeVisible();
    await expect.poll(() => green(page)).toBe(brand);
    await expect.poll(() => headingFont(page)).toContain("HL Edit " + family);
    // The tried look is the look now: its card is pressed and has the focus, and exactly one card is pressed.
    const nowCard = group.getByRole("button", { name: /^Your look now/ });
    await expect(nowCard).toHaveAttribute("aria-pressed", "true");
    if (!touch) await expect(nowCard).toBeFocused();
    await expect(group.locator('button.look[aria-pressed="true"]')).toHaveCount(1);
    await page.keyboard.press("Escape");
    await bar.getByRole("button", { name: "Show before" }).click();
    await expect.poll(() => green(page)).toBe(original);
    await bar.getByRole("button", { name: "Show before" }).click();
    await expect.poll(() => green(page)).toBe(brand);

    await press(headline(page), touch);
    const pages = await openScreen(page, sheet(page, HEADLINE_LABEL), "Switch page", touch);
    await press(pages.getByRole("button", { name: OTHER_PAGE.name, exact: true }), touch);
    await expect(page).toHaveURL(otherPageUrl());
    await expect.poll(() => green(page)).toBe(brand);
    await expect.poll(() => headingFont(page)).toContain("HL Edit " + family);

    await page.goto("/");
    // The editor is ready (and has read the draft) once the bar shows the count; a tap before that opens no sheet.
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await headline(page).scrollIntoViewIfNeeded();
    await press(headline(page), touch);
    const again = await openScreen(page, sheet(page, HEADLINE_LABEL), "Style", touch);
    if (await brandFixedRefusal(again)) return;
    await press(again.getByRole("button", { name: "Take it back" }), touch);
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    await expect.poll(() => green(page)).toBe(original);
    await expect.poll(() => headingFont(page)).not.toContain("HL Edit");
  });

  test("the review names the new look once, as one change", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const { bar, style } = await toStyle(page, touch);
    if (await brandFixedRefusal(style)) return;
    await press(style.getByRole("group", { name: "Looks" }).getByRole("button", { name: /^Try the look / }).first(), touch);
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await page.keyboard.press("Escape");
    await press(bar.getByRole("button", { name: "Review and publish" }), touch);
    const review = page.getByRole("dialog", { name: "Review your changes" });
    await expect(review).toContainText("New look: ");
    expect(((await review.innerText()).match(/New look: /g) ?? []).length).toBe(1);
    await axeClean(page);
  });
});
