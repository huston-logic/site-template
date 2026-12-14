import { expect, test } from "@playwright/test";
import { TRY_IT_STEPS } from "../../src/edit-mode/try-it-steps";
import { expectNoWrites, expectShortened, headline, HEADLINE_RAW, sheet, watch, webkitHeaders } from "./edit-sheet-support";

// `?try-it=<step>` (src/edit-mode/try-it-steps.ts): a link into the demo at one screen. Each one opens the demo, takes the value out of
// the address, and shows its screen; a value that is not a step is the plain demo. Nothing is sent or saved.
test.describe("?try-it=<step> links into the demo, at 390 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });

  test("the steps are headline, style and sample", () => {
    expect([...TRY_IT_STEPS]).toEqual(["headline", "style", "sample"]);
  });

  test("headline opens the page's headline on its Text screen, and the value leaves the address", async ({ page }) => {
    const seen = watch(page);
    await page.goto("/?try-it=headline");
    const text = sheet(page, "Text");
    await expect(text).toBeVisible({ timeout: 15_000 });
    await expect(text.getByRole("button", { name: "Change the words", exact: true })).toBeVisible();
    expect(new URL(page.url()).search).toBe("?try-it");
    await expect(page.locator("h1 [data-hl-f]").first()).toBeInViewport();
    expectNoWrites(seen);
  });

  test("style opens the Style screen", async ({ page }) => {
    const seen = watch(page);
    await page.goto("/?try-it=style");
    const style = sheet(page, "Style");
    await expect(style).toBeVisible({ timeout: 15_000 });
    await expect(style.getByRole("button", { name: /^(Logo|Headings|Body|Accent):/ }).first()).toBeVisible();
    expect(new URL(page.url()).search).toBe("?try-it");
    expectNoWrites(seen);
  });

  test("sample runs the first sample ask: the headline is scrolled to, changes in the tab and the note says so", async ({ page }) => {
    const seen = watch(page);
    await page.goto("/?try-it=sample");
    const hero = headline(page);
    await expect(page.getByText(/^Changed: /)).toBeVisible({ timeout: 15_000 });
    await expect(hero).toBeInViewport();
    await expectShortened(hero, HEADLINE_RAW);
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    expect(new URL(page.url()).search).toBe("?try-it");
    expectNoWrites(seen);
  });

  test("a value that is not a step is the plain demo: nothing opens", async ({ page }) => {
    await page.goto("/?try-it=whatever");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(1200);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});
