import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { registry } from "../../src/blocks/definitions";
import { blockFields } from "../../src/edit-mode/fields";
import { activate, assets, axeClean, headline, isTouch, openMore, openScreen, ownerSession, press, sheet, toReview } from "./edit-sheet-support";

// A new page is drawn as it will go live (Edit mode build 12): its name as the headline, and none of the example words its top part's
// design comes with. What the page file holds is pinned in worker/editor/edit-mode-new-page.test.ts.

const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode" });

test("a new page shows its name and no example words, and the check before publishing is quiet about it", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName, undefined, { assets });
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await openScreen(page, await openMore(page, headline(page), touch), "New", touch);
  await press(sheet(page, "New").getByRole("button", { name: "Page", exact: true }), touch);
  const form = sheet(page, "New page");
  await form.getByLabel("Page name").fill("Our classes");
  await form.getByLabel(/^Title for search/).fill("Classes for beginners");
  await form.getByLabel(/^Description for search/).fill("Evening classes for beginners and for people who have made something here before.");
  await activate(page, form.getByRole("button", { name: "Make the page" }), touch);
  await expect(page).toHaveURL(/\/our-classes$/);
  const fresh = page.locator('[data-hl-page="/our-classes"]');
  await expect(fresh.getByRole("heading", { level: 1 })).toHaveText("Our classes");
  // Nothing but the name: no line, no button, no empty box in their place.
  expect((await fresh.innerText()).trim()).toBe("Our classes");
  await expect(fresh.locator("a")).toHaveCount(0);
  await expect(fresh.locator("[data-hl-f]")).toHaveCount(1);
  await axeClean(page);
  const next = await toReview(page, touch);
  await expect(next.getByText(/example/)).toHaveCount(0);
  await expect(next.locator("[data-warn]")).toHaveCount(0);
});

test("every design the owner can add draws no field its draft does not hold", async ({ page }) => {
  const { sections } = JSON.parse(readFileSync("out/_sections/pieces.json", "utf8")) as { sections: { type: string; variant: string; html: string }[] };
  await page.goto("/");
  for (const piece of sections) {
    const definition = registry.find((entry) => entry.type === piece.type)!;
    const held = blockFields(definition.type, definition.fields, definition.example).map((field) => field.pointer);
    const drawn = await page.evaluate((html) => [...new DOMParser().parseFromString(html, "text/html").querySelectorAll("[data-hl-f]")].filter((n) => !n.closest("[data-hl-doc]")).map((n) => n.getAttribute("data-hl-f")!), piece.html);
    expect(drawn.filter((pointer) => !held.includes(pointer)), `${piece.type}, ${piece.variant}`).toEqual([]);
  }
});
