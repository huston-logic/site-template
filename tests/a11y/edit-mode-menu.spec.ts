import { expect, test } from "@playwright/test";
import { activate, isTouch, MENU_PAGE, ownerSession, press, sheet, toReview } from "./edit-sheet-support";
import { menuCases } from "./menu-cases";

// A menu link is renamed where it is, in the owner's editor.
test.describe("a menu link", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    await ownerSession(page, context, browserName);
  });
  menuCases({
    open: async (page, path) => {
      await page.goto(path);
      await expect(page.getByRole("region", { name: "Edit mode" })).toContainText("No changes yet");
    },
    after: () => undefined,
  });
});

test("a renamed menu link of another page keeps its new name on screen right after Publish", async ({ page, context, browserName }, testInfo) => {
  test.skip(MENU_PAGE === null, "this site has no page in both menus that an owner may rename");
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Edit mode" })).toContainText("No changes yet");
  const link = page.locator(`footer nav a[href="${MENU_PAGE!.path}"]`);
  await link.scrollIntoViewIfNeeded();
  await activate(page, link, touch);
  await activate(page, sheet(page).getByRole("button", { name: "Change its name in the menu" }), touch);
  await sheet(page, "Name in the menu").getByRole("textbox").first().fill("What we do");
  await activate(page, sheet(page).getByRole("button", { name: "Save", exact: true }), touch);
  await expect(link).toHaveText("What we do");
  const ready = await toReview(page, touch);
  // Nothing the site answers after this puts the name back: it must stay by itself.
  await page.route(/\/owner\/edit\/(state|status)/, () => undefined);
  await activate(page, ready.locator('[data-act="publish"]'), touch);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.getByText("Going live. About five minutes. You can close this.")).toBeVisible();
  await expect(link).toHaveText("What we do");
});

test("on a site whose menu is code a menu link is what it was: Huston Logic's to change, by a tap or by Enter", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName, undefined, { site: { fixedMenu: true } });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Edit mode" })).toContainText("No changes yet");
  const link = page.locator('footer nav a[href^="/"]').first();
  const path = (await link.getAttribute("href"))!;
  await link.scrollIntoViewIfNeeded();
  await press(link, touch);
  await expect(sheet(page, "Link").getByText("This is part of every page. Huston Logic can change it for you.")).toBeVisible();
  await expect(sheet(page, "Link").getByRole("button", { name: "Change its name in the menu" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(sheet(page, "Link").getByRole("button", { name: "Change its name in the menu" })).toHaveCount(0);
  await activate(page, sheet(page, "Link").getByRole("button", { name: "Go to this page" }), touch);
  await expect.poll(() => new URL(page.url()).pathname.replace(/(.)\/$/, "$1")).toBe(path);
});
