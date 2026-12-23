import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, asText, axeClean, isTouch, MENU_PAGE, press, sheet } from "./edit-sheet-support";

// A menu link is renamed where it is (Edit mode build 12, the last round): the same cases in the owner's editor (edit-mode-menu.spec.ts)
// and in the demo (try-it-menu.spec.ts), on a phone and at 1280 wide.
const bar = (page: Page): Locator => page.getByRole("region", { name: /^Edit mode/ });
const CHANGE = "Change its name in the menu";
export const menuSheet = (page: Page, name: string): Locator => sheet(page, `Menu link: ${name}`);
const closed = async (page: Page): Promise<void> => expect(page.locator("dialog[open]")).toHaveCount(0);

/** The link in the header: on a phone the site's own Menu button opens the menu first. */
export async function headerLink(page: Page, path: string, touch: boolean): Promise<Locator> {
  if (!touch) return page.locator(`header nav[aria-label="Main"] a[href="${path}"]`);
  const button = page.locator('header button[aria-controls="mobile-menu"]');
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.tap();
  return page.locator(`#mobile-menu a[href="${path}"]`);
}

export function menuCases(mode: { open: (page: Page, path: string) => Promise<void>; after: () => void }): void {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(MENU_PAGE === null, "this site has no page in both menus that an owner may rename");
    await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
  });

  test("a menu link opens its own small sheet; a new name shows at once in the header and the footer, and Undo takes it back", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const { path, label } = MENU_PAGE!;
    await mode.open(page, "/");
    const link = await headerLink(page, path, touch);
    const everywhere = page.locator(`header a[href="${path}"], footer nav a[href="${path}"]`);
    const count = await everywhere.count();
    expect(count).toBeGreaterThan(1);
    await activate(page, link, touch);
    const small = menuSheet(page, label);
    await expect(small).toBeVisible();
    await expect(small.locator(".sbody button")).toHaveText(["Go to this page", CHANGE, "Ask", "More"]);
    for (const button of await small.locator(".sbody button").all()) expect((await button.boundingBox())!.height).toBeLessThanOrEqual(56);
    await axeClean(page);
    await activate(page, small.getByRole("button", { name: CHANGE }), touch);
    const form = sheet(page, "Name in the menu");
    const box = form.getByRole("textbox");
    await expect(box).toHaveCount(1);
    await expect(box).toBeFocused();
    await expect(box).toHaveAccessibleName("Name in the menu");
    await expect(box).toHaveValue(label);
    await expect(form.getByRole("button", { name: "Save", exact: true })).toHaveCount(1);
    await axeClean(page);
    // Back is the link's own sheet, with nothing saved.
    await activate(page, form.getByRole("button", { name: "Back", exact: true }), touch);
    await expect(small.getByRole("button", { name: CHANGE })).toBeFocused();
    await activate(page, small.getByRole("button", { name: CHANGE }), touch);
    await box.fill("");
    await activate(page, form.getByRole("button", { name: "Save", exact: true }), touch);
    await expect(form.getByRole("alert")).toContainText("Name in the menu needs 1 to 24 characters.");
    await box.fill("What we make");
    await activate(page, form.getByRole("button", { name: "Save", exact: true }), touch);
    await closed(page);
    await expect(everywhere).toHaveText(Array.from({ length: count }, () => "What we make"));
    await expect(link).toBeFocused();
    await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
    // The sheet has the new name too, and the draft is there after a reload.
    await activate(page, link, touch);
    await expect(menuSheet(page, "What we make")).toBeVisible();
    await page.keyboard.press("Escape");
    await closed(page);
    await page.reload();
    await expect(everywhere).toHaveText(Array.from({ length: count }, () => "What we make"));
    await activate(page, bar(page).getByRole("button", { name: /^Undo/ }), touch);
    await expect(everywhere).toHaveText(Array.from({ length: count }, () => label));
    mode.after();
  });

  test("Go to this page stays in Edit mode, and the page the owner is on has no such row", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const { path, label } = MENU_PAGE!;
    await mode.open(page, "/");
    const link = page.locator(`footer nav a[href="${path}"]`);
    await link.scrollIntoViewIfNeeded();
    // The other way in: a click with the mouse, and Enter on a phone's keyboard.
    if (touch) {
      await link.focus();
      await page.keyboard.press("Enter");
    } else await press(link, false);
    await activate(page, menuSheet(page, label).getByRole("button", { name: "Go to this page" }), touch);
    await expect(page).toHaveURL(new RegExp(`${asText(path)}/?(\\?|$)`));
    await expect(bar(page)).toContainText("No changes yet");
    await link.scrollIntoViewIfNeeded();
    await activate(page, link, touch);
    await expect(menuSheet(page, label).locator(".sbody button")).toHaveText([CHANGE, "Ask", "More"]);
    // Closed with Escape, the keyboard is back on the link.
    await page.keyboard.press("Escape");
    await closed(page);
    await expect(link).toBeFocused();
    mode.after();
  });
}
