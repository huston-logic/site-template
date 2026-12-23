import { expect, test } from "@playwright/test";
import { isTouch, ownerSession, press, sheet } from "./edit-sheet-support";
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

test("on a site whose menu is code a menu link is what it was: Huston Logic's to change, and Enter follows it", async ({ page, context, browserName }, testInfo) => {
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
  await expect.poll(() => new URL(page.url()).pathname.replace(/(.)\/$/, "$1")).toBe(path);
});
