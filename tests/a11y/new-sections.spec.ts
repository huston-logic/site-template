import { expect, test } from "@playwright/test";
import { isTouch, openOwnerDemo } from "./edit-sheet-support";

// Build 12, PR 4b: the price list, the before and after pairs and an ended offer in the narrowest and oddest cases the content check allows.
test("at 320 wide, the longest names, prices and words fit the page, and no price is cut", async ({ page }, testInfo) => {
  test.skip(!isTouch(testInfo), "One narrow width, checked once.");
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/blocks");
  const found = await page.evaluate(() => {
    const prices = ["from $1,200.00 per week!", "CALL US FOR A FREE QUOTE", `$${"8".repeat(23)}`, "$12"];
    const each = (selector: string, words: (i: number) => string) => document.querySelectorAll(selector).forEach((node, i) => (node.textContent = words(i)));
    each('[data-block="price-list"] [data-hl-f$="/name"]', (i) => (i % 2 === 0 ? "W".repeat(60) : "Full house deep clean with inside windows, oven and a fridge"));
    each('[data-block="price-list"] [data-hl-f$="/price"]', (i) => prices[i % prices.length] ?? "");
    each('[data-block="before-after"] [data-hl-f$="Word"]', (i) => (i % 2 === 0 ? "Before the big works" : "W".repeat(20)));
    const outside: string[] = [];
    document.querySelectorAll('[data-block="price-list"] [data-hl-f], [data-block="before-after"] [data-hl-f]').forEach((node) => {
      const box = node.getBoundingClientRect();
      if (box.left < 0 || box.right > window.innerWidth || node.scrollWidth > node.clientWidth) outside.push(`${node.getAttribute("data-hl-f")}: ${Math.round(box.left)} to ${Math.round(box.right)}`);
    });
    const lines = [...document.querySelectorAll('[data-block="price-list"][data-hl-b] [data-hl-f="/items/0/price"]')].map((node) => Math.round(node.getBoundingClientRect().height / parseFloat(getComputedStyle(node).lineHeight)));
    return { outside, lines, page: document.documentElement.scrollWidth };
  });
  expect(found.outside).toEqual([]);
  expect(found.lines).toEqual([1, 1]);
  expect(found.page).toBe(320);
});

test("an ended offer leaves no gap on the page in the editor", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "The gap does not depend on touch; checked once.");
  await openOwnerDemo(page, browserName, ["offer", "faq"], {
    fileBlocks: (blocks) => blocks.map((b) => (b.type === "offer" ? { ...b, content: { ...b.content, endsOn: "2020-01-31" } } : b)),
    // The section as the renderer leaves it once its last day has passed (goneMark in src/edit-mode/markers.ts).
    domTweak: (demo) =>
      demo.evaluate(() => {
        const stand = document.createElement("div");
        stand.setAttribute("data-hl-b", "1");
        stand.setAttribute("data-hl-gone", "Ended January 31, 2020: Special offer");
        stand.setAttribute("data-hl-ended", "2020-01-31");
        stand.hidden = true;
        document.querySelector('[data-block="offer"][data-hl-b]')!.replaceWith(stand);
      }),
  });
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible({ timeout: 20_000 });
  const stand = page.locator("[data-hl-ended]");
  // The editor has gathered the sections and given the stand-in its section's padding.
  await expect(stand).toHaveClass(/py-16/);
  expect((await stand.evaluate((node) => node.getBoundingClientRect().height))).toBe(0);
});
