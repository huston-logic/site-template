import { expect, test, type Request } from "@playwright/test";
import { activate, expectNoWrites, isTouch, SITE, sheet, watch, webkitHeaders } from "./edit-sheet-support";
import { menuCases, menuSheet } from "./menu-cases";
import { openSample } from "./taps/driver";

// A menu link is renamed where it is, in the demo: kept in the tab, nothing asked of /owner/ and nothing sent.
test.describe("a menu link", () => {
  let seen: Request[] = [];
  test.beforeEach(async ({ page, browserName }) => {
    seen = watch(page);
    await webkitHeaders(page, browserName);
  });
  menuCases({
    open: async (page, path) => {
      await page.goto(`${path}?try-it`);
      await expect(page.getByRole("region", { name: "Edit mode demo" })).toContainText("No changes yet");
    },
    after: () => expectNoWrites(seen),
  });
});

test("on the sample page the one menu link is the page itself: it is renamed, and there is nowhere to go", async ({ page, browserName }, testInfo) => {
  test.skip(SITE.fixedMenu, "this site's menu is code");
  const touch = isTouch(testInfo);
  await page.setViewportSize(touch ? { width: 390, height: 844 } : { width: 1280, height: 800 });
  await openSample(page, browserName);
  const link = page.locator("footer nav a").first();
  await link.scrollIntoViewIfNeeded();
  await activate(page, link, touch);
  await expect(menuSheet(page, "Home").locator(".sbody button")).toHaveText(["Change its name in the menu", "More"]);
  await activate(page, menuSheet(page, "Home").getByRole("button", { name: "Change its name in the menu" }), touch);
  await sheet(page, "Name in the menu").getByRole("textbox").first().fill("Our bakery");
  await activate(page, sheet(page, "Name in the menu").getByRole("button", { name: "Save", exact: true }), touch);
  await expect(link).toHaveText("Our bakery");
});
