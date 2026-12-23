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
  await form.getByLabel("What is the page about?").fill("Our classes");
  // Its two Google lines are filled in from the name: nothing more to type.
  await expect(form.getByLabel("Title on Google")).toHaveValue(/^Our classes/);
  await activate(page, form.getByRole("button", { name: "Make the page" }), touch);
  const fresh = page.locator('[data-hl-page="/our-classes"]');
  await expect(fresh.getByRole("heading", { level: 1 })).toHaveText("Our classes");
  expect((await fresh.innerText()).trim()).toBe("Our classes");
  await expect(fresh.locator("a")).toHaveCount(0);
  await expect(fresh.locator("[data-hl-f]")).toHaveCount(1);
  await axeClean(page);
  // The strip: the name on a line of its own with the ring round it alone, then the buttons under it.
  const strip = page.getByRole("group", { name: "New page, not published" });
  const named = strip.getByText("Our classes", { exact: true });
  await expect(named).toBeFocused();
  const [at, back] = [(await named.boundingBox())!, (await strip.getByRole("button", { name: "Back" }).boundingBox())!];
  expect(back.y - (at.y + at.height)).toBeGreaterThanOrEqual(8);
  const drop = strip.getByRole("button", { name: "Discard this page" });
  expect(await drop.evaluate((node) => { const r = node.getBoundingClientRect(); const top = document.elementFromPoint(r.right - 12, r.top + r.height / 2); return !!top && top === (node.getRootNode() as ShadowRoot).host; })).toBe(true);
  expect(await drop.evaluate((node) => Number(getComputedStyle((node.getRootNode() as ShadowRoot).host).zIndex))).toBeGreaterThan(0);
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
  await activate(page, more, touch);
  await activate(page, picker.locator(".pick:not([aria-disabled])").first(), touch);
  await expect(fresh.locator("[data-hl-b]")).toHaveCount(2);
  await expect(more).toHaveCount(0);
  expectNoWrites(seen);
});
