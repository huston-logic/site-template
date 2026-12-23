import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, expectNoWrites, headline, isTouch, openMore, openScreen, press, sheet, toReview, watch } from "./edit-sheet-support";

// The demo's new page holds and shows what the owner's does (tests/a11y/edit-mode-new-page.spec.ts): its name, and no example words.
const bar = (page: Page): Locator => page.getByRole("region", { name: /^Edit mode/ });

test("in the demo a new page shows its name and no example words, and the check says only that the page is still empty", async ({ page }, testInfo) => {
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
  // One line only: the page is still empty but for its name. Show me goes to it, and it never blocks.
  await expect(next.locator("[data-warn]")).toHaveCount(1);
  const row = next.locator('[data-warn="name-only"]');
  await expect(row).toContainText("Page \u201cOur classes\u201d");
  await expect(row).toContainText("This new page has only its name so far. Add a part to it, or it will look empty.");
  await expect(row.getByRole("button")).toHaveCount(1);
  await expect(next.getByRole("button", { name: "Publish anyway" })).toBeVisible();
  await activate(page, row.getByRole("button", { name: /^Show me: Page/ }), touch);
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await expect(fresh.locator("[data-hl-f]").first()).toHaveAttribute("data-hl-found", "");
  // From another page, Show me opens the new one.
  await press(page.getByRole("group", { name: "New page, not published" }).getByRole("button", { name: "Back" }), touch);
  await expect(fresh).toHaveCount(0);
  const again = await toReview(page, touch);
  await activate(page, again.getByRole("button", { name: /^Show me: Page/ }), touch);
  await expect(fresh.getByRole("heading", { level: 1 })).toHaveText("Our classes");
  expectNoWrites(seen);
});
