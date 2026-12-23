import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, expectNoWrites, headline, isTouch, openMore, openScreen, press, sheet, toReview, watch } from "./edit-sheet-support";

// The demo's new page holds and shows what the owner's does (tests/a11y/edit-mode-new-page.spec.ts): its name, and no example words.
const bar = (page: Page): Locator => page.getByRole("region", { name: /^Edit mode/ });

test("in the demo a new page shows its name and no example words, and the check is quiet about it", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await page.goto("/?try-it");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await openScreen(page, await openMore(page, headline(page), touch), "New", touch);
  await press(sheet(page, "New").getByRole("button", { name: "Page", exact: true }), touch);
  const form = sheet(page, "New page");
  await form.getByLabel("Page name").fill("Our classes");
  await form.getByLabel(/^Title for search/).fill("Classes for beginners");
  await form.getByLabel(/^Description for search/).fill("Evening classes for beginners and for people who have made something here before.");
  await activate(page, form.getByRole("button", { name: "Make the page" }), touch);
  const fresh = page.locator('[data-hl-page="/our-classes"]');
  await expect(fresh.getByRole("heading", { level: 1 })).toHaveText("Our classes");
  expect((await fresh.innerText()).trim()).toBe("Our classes");
  await expect(fresh.locator("a")).toHaveCount(0);
  await expect(fresh.locator("[data-hl-f]")).toHaveCount(1);
  await axeClean(page);
  const next = await toReview(page, touch);
  await expect(next.locator("[data-warn]")).toHaveCount(0);
  expectNoWrites(seen);
});
