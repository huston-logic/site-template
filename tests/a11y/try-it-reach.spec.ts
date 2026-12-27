import { expect, test, type Request } from "@playwright/test";
import { activate, axeClean, expectNoWrites, isTouch, openTryDemo, sheet, typingBox, watch } from "./edit-sheet-support";
import { editBar, inSight, reachCases, TYPES, wideCases } from "./reach-cases";
import { openSample } from "./taps/driver";

// Where focus goes, what covers it and what Enter does, in the demo (reach-cases.ts), and on the sample page's own header.
test.describe("the demo", () => {
  let seen: Request[] = [];
  test.afterEach(() => expectNoWrites(seen));
  reachCases({
    open: async (page, browserName) => {
      seen = watch(page);
      await openTryDemo(page, browserName, TYPES);
    },
    // Publish is still there: nothing was published.
    lands: "Publish",
    changed: /Changed in this demo$/,
    publish: async (page) => {
      await expect(sheet(page, /^(Ready to publish|Before you publish)$/)).toBeVisible();
      await sheet(page).locator('[data-act="publish"]').focus();
      await page.keyboard.press("Enter");
      await sheet(page).getByRole("button", { name: "Keep trying things" }).focus();
      await page.keyboard.press("Enter");
    },
  });
});

test("the sample page: Enter on a post's title opens what a tap on it opens, and a changed thing's row brings it below the site's bar", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.setViewportSize(touch ? { width: 390, height: 844 } : { width: 1280, height: 800 });
  await openSample(page, browserName);
  const title = page.locator('[data-block="latest-posts"] h3 a[href]').first();
  const at = page.url();
  await title.focus();
  await page.keyboard.press("Enter");
  // The title is typed where it is listed (build 13, design 5.5); the link's own action is under More.
  await expect(page.getByText("This changes the post's title everywhere it shows. Its address stays the same.")).toBeVisible();
  expect(page.url()).toBe(at);
  await page.keyboard.press("Escape");
  await expect(title).toBeFocused();
  const line = page.locator('[data-block="faq"] [data-hl-f="/items/0/question"]');
  await line.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("[contenteditable=true]")).toBeFocused();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Do you bake for parties?");
  await page.keyboard.press("Enter");
  await expect(editBar(page).getByRole("button", { name: "1 change", exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await activate(page, editBar(page).getByRole("button", { name: "1 change", exact: true }), touch);
  await activate(page, sheet(page, "Your changes").getByRole("link").first(), touch);
  await expect(page.locator("[data-hl-found]")).toHaveCount(1);
  await inSight(page, page.locator("[data-hl-found]"), "the changed question");
});

test("a changed business name is read on the links that carry it, and Undo puts the old one back", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  const home = page.locator("header a[aria-label]").first();
  const before = (await home.getAttribute("aria-label"))!;
  const was = (await home.innerText()).trim();
  expect(before).toContain(was);
  await home.focus();
  await page.keyboard.press("Enter");
  await typingBox(page, touch);
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Corner Bakery");
  await page.keyboard.press("Enter");
  await expect(home).toHaveText("Corner Bakery");
  await expect(home).toHaveAttribute("aria-label", before.replace(was, "Corner Bakery"));
  await expect(page.locator("footer a[aria-label]").first()).toHaveAttribute("aria-label", before.replace(was, "Corner Bakery"));
  await axeClean(page);
  await activate(page, editBar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect(home).toHaveAttribute("aria-label", before);
});

test("a last day's line is there before the day is picked, so it is read when it comes", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  await activate(page, page.locator('[data-block="offer"] [data-hl-f="/endsOn"]').first(), touch);
  const line = sheet(page).locator("#hl-day-line");
  await sheet(page).getByLabel("Day", { exact: true }).fill("");
  await expect(line).toHaveText("");
  await expect(line).not.toHaveAttribute("hidden", "");
  expect(await line.evaluate((node) => getComputedStyle(node).display)).not.toBe("none");
});

wideCases(openSample);
