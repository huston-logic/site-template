import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { registry } from "../../src/blocks/definitions";
import { blockFields } from "../../src/edit-mode/fields";
import { activate, assets, axeClean, headline, isTouch, openMore, openScreen, ownerSession, press, sheet, toReview } from "./edit-sheet-support";

// A new page is drawn as it will go live (Edit mode build 12): its name as the headline, and none of the example words its top part's
// design comes with. What the page file holds is pinned in worker/editor/edit-mode-new-page.test.ts.

const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode" });

test("a new page shows its name and no example words, and the check says only that the page is still empty", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName, undefined, { assets });
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await openScreen(page, await openMore(page, headline(page), touch), "New", touch);
  await press(sheet(page, "New").getByRole("button", { name: "Page", exact: true }), touch);
  const form = sheet(page, "New page");
  await form.getByLabel("What is the page about?").fill("Our classes");
  // Its two Google lines are filled in from the name: nothing more to type.
  await expect(form.getByLabel("Title on Google")).toHaveValue(/^Our classes/);
  await activate(page, form.getByRole("button", { name: "Make the page" }), touch);
  await expect(page).toHaveURL(/\/our-classes$/);
  const fresh = page.locator('[data-hl-page="/our-classes"]');
  await expect(fresh.getByRole("heading", { level: 1 })).toHaveText("Our classes");
  // Nothing but the name: no line, no button, no empty box in their place.
  expect((await fresh.innerText()).trim()).toBe("Our classes");
  await expect(fresh.locator("a")).toHaveCount(0);
  await expect(fresh.locator("[data-hl-f]")).toHaveCount(1);
  await axeClean(page);
  // One plain way on under the name: the list of sections to add to this page. It goes once the page has a second part.
  const more = fresh.getByRole("button", { name: "Add a part to this page", exact: true });
  await expect(more).toBeVisible();
  expect(await more.evaluate((node) => (node.getRootNode() as ShadowRoot).host.hasAttribute("data-hl-strip")), "in the editor's own host, which the measuring frames leave out").toBe(true);
  // New, from here: this page's rows first, and what goes on another page says where.
  await openScreen(page, await openMore(page, fresh.getByRole("heading", { level: 1 }), touch), "New", touch);
  const rows = await sheet(page, "New").locator(".sbody [data-act]").allInnerTexts();
  expect(rows.slice(0, 2)).toEqual(["Section", "Page"]);
  expect(rows.slice(2).length).toBeGreaterThan(0);
  for (const row of rows.slice(2)) expect(row).toMatch(/^\S.*, on \S/);
  await axeClean(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await activate(page, more, touch);
  const picker = sheet(page, "Add a section");
  await expect(picker.locator(":focus")).toHaveCount(1);
  await activate(page, picker.getByRole("button", { name: "Close" }), touch);
  await expect(more).toBeFocused();
  const next = await toReview(page, touch);
  await expect(next.getByText(/example/)).toHaveCount(0);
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
  await page.goto("/");
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  const again = await toReview(page, touch);
  await activate(page, again.getByRole("button", { name: /^Show me: Page/ }), touch);
  await expect(fresh.getByRole("heading", { level: 1 })).toHaveText("Our classes");
  await activate(page, more, touch);
  await activate(page, picker.locator(".pick:not([aria-disabled])").first(), touch);
  await expect(fresh.locator("[data-hl-b]")).toHaveCount(2);
  await expect(more).toHaveCount(0);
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
