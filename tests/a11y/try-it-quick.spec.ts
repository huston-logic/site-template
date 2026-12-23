import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, comesBack, expectNoWrites, isTouch, sheet, watch, webkitHeaders } from "./edit-sheet-support";

// Edit mode build 12, PR 3, in try-it mode: Quick changes on the sample business page. Nothing is sent, and no job is a dead end.
const TITLE = "What do you want to do?";
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode demo" });
const list = (page: Page): Locator => sheet(page, TITLE);
const job = (page: Page, id: string): Locator => list(page).locator(`[data-act="job-${id}"]`);

test.beforeEach(async ({ page, browserName }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
  await webkitHeaders(page, browserName);
});

async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(bar(page)).toContainText(/No changes yet|\d+ changes?/);
}
async function openList(page: Page, touch: boolean): Promise<void> {
  await activate(page, bar(page).getByRole("button", { name: "Quick changes", exact: true }), touch);
  await expect(list(page).locator(":focus:not(.sclose)")).toHaveCount(1);
}
async function choose(page: Page, id: string, touch: boolean): Promise<void> {
  if (!(await job(page, id).isVisible())) await activate(page, list(page).getByRole("button", { name: "More things you can do" }), touch);
  await activate(page, job(page, id), touch);
}

test("every job on the sample page goes somewhere, and none sends anything", async ({ page }, testInfo) => {
  test.slow();
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await open(page, "/blocks/sample?try-it");
  await openList(page, touch);
  await expect(list(page).locator('[data-act^="job-"]')).toHaveCount(8);
  await activate(page, list(page).getByRole("button", { name: "More things you can do" }), touch);
  const ids = await list(page).locator('[data-act^="job-"]').evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-act")!.slice(4)));
  for (const id of ["swap-photo", "gallery-photos", "team-member", "write-post", "add-review", "change-price", "special-offer", "before-and-after", "hiring", "price-list-item"]) expect(ids).toContain(id);
  for (const id of ["booking-days", "catalog-piece", "gift-card-amounts"]) expect(ids).not.toContain(id);
  await axeClean(page);
  await page.keyboard.press("Escape");
  for (const id of ids) {
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await openList(page, touch);
    await choose(page, id, touch);
    await expect(list(page)).toBeHidden();
    const pointing = page.getByText(/^Tap the .* you want to (change|hide)\.$/);
    await expect(sheet(page).or(pointing).first()).toBeVisible();
    if ((await page.locator("dialog[open]").count()) > 0) {
      await page.keyboard.press("Escape");
    } else {
      /* The next round's tap on the bar's button ends the pointing. */
      await expect(page.locator("[data-hl-point]").first()).toBeAttached();
    }
  }
  expectNoWrites(seen);
});

test("each kind of job lands on its thing", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await open(page, "/blocks/sample?try-it");

  // A photo, a pair: the list's own Add, scrolled into view, and its walk.
  for (const [id, block] of [["gallery-photos", "gallery"], ["before-and-after", "before-after"]] as const) {
    await openList(page, touch);
    await choose(page, id, touch);
    await expect(page.locator("dialog.card[open]"), id).toBeVisible();
    await expect(page.locator(`[data-block="${block}"] [data-hl-item="new"]`), id).toHaveCount(1);
    await axeClean(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  }

  await openList(page, touch);
  await choose(page, "team-member", touch);
  await expect(sheet(page, "Add a team member")).toBeVisible();
  await activate(page, sheet(page, "Add a team member").getByRole("button", { name: "Back", exact: true }), touch);
  await expect(job(page, "team-member")).toBeFocused();
  await page.keyboard.press("Escape");

  // The sample's new sections: an offer's words and its last day, a price list's prices, and "We're hiring".
  for (const [id, line, block] of [["special-offer", "Tap the words you want to change.", "offer"], ["price-list-item", "Tap the price you want to change.", "price-list"], ["hiring", "Tap the part of the page you want to hide.", "hiring"]] as const) {
    await openList(page, touch);
    await choose(page, id, touch);
    await expect(page.getByText(line), id).toBeVisible();
    const inside = await page.locator(`[data-block="${block}"] [data-hl-point], [data-block="${block}"][data-hl-point]`).count();
    expect(inside, id).toBeGreaterThan(0);
    await expect(page.locator("[data-hl-point]"), id).toHaveCount(inside);
    if (id === "special-offer") await expect(page.locator('[data-block="offer"] [data-hl-f="/endsOn"][data-hl-point]')).toHaveCount(1);
  }

  await openList(page, touch);
  await choose(page, "swap-photo", touch);
  await expect(page.getByText("Tap the photo you want to change.")).toBeVisible();
  expect(await page.locator("[data-hl-point]").count()).toBeGreaterThan(1);
  await axeClean(page);
  await activate(page, page.locator('[data-block="photo-text"] [data-hl-f="/image"]'), touch);
  await expect(sheet(page, "Photo")).toBeVisible();
  await expect(page.locator("[data-hl-point]")).toHaveCount(0);
  await page.keyboard.press("Escape");

  await openList(page, touch);
  await choose(page, "button-words", touch);
  await expect(page.getByText("Tap the button you want to change.")).toBeVisible();
  // A tap on the bar ends the pointing too.
  await activate(page, bar(page).getByRole("button", { name: "Quick changes", exact: true }), touch);
  await expect(page.getByText("Tap the button you want to change.")).toBeHidden();
  await expect(page.locator("[data-hl-point]")).toHaveCount(0);
  expectNoWrites(seen);
});

test("on the site's own pages a job goes to the page that has its thing", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await open(page, "/?try-it");
  await openList(page, touch);
  await choose(page, "question-answer", touch);
  await expect(page).toHaveURL(/\/services\/?(\?|$)/);
  await expect(page.locator("dialog.card[open]")).toBeVisible();
  expectNoWrites(seen);
});

test("a typed sentence the demo cannot run offers the job it names, or says plainly it asks the AI", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await open(page, "/blocks/sample?try-it");
  await openList(page, touch);
  const box = list(page).getByRole("textbox", { name: "Say it in a sentence", exact: true });
  const send = list(page).getByRole("button", { name: "Send", exact: true });
  // Nothing matches: no samples are on this screen, so none are promised.
  await box.fill("make everything feel like spring");
  await activate(page, send, touch);
  await expect(list(page).locator("#hl-line-status")).toHaveText("On your own site, this asks the AI.");
  await expect(list(page).locator('[data-act="own-job"]')).toHaveCount(0);
  // The bare word "page" asks for nothing new.
  await box.fill("make the whole page friendlier");
  await activate(page, send, touch);
  await expect(list(page).locator('[data-act="own-job"]')).toHaveCount(0);
  for (const [said, words] of [["I want a new page about catering", "Make a new page"], ["can you add a page", "Make a new page"], ["we need another page", "Make a new page"]] as const) {
    await box.fill(said);
    await activate(page, send, touch);
    await expect(list(page).locator('[data-act="own-job"]'), said).toHaveText(words);
  }
  await box.fill("We have a new Instagram page");
  await activate(page, send, touch);
  await expect(list(page).locator("#hl-line-status")).toHaveText("You can do that yourself:");
  const own = list(page).getByRole("button", { name: "Change our social media links", exact: true }).first();
  await expect(list(page).locator('[data-act="own-job"]')).toHaveText("Change our social media links");
  await expect(own).toBeVisible();
  await axeClean(page);
  await activate(page, list(page).locator('[data-act="own-job"]'), touch);
  await expect(sheet(page, "Social media links").getByRole("textbox", { name: "Instagram", exact: true })).toBeVisible();
  expectNoWrites(seen);
});

test("in the demo too, a job's address that comes back is cleaned again and never run again", async ({ page }) => {
  test.slow();
  const seen = watch(page);
  await comesBack(page, "/?try-it#hl-job=list", TITLE);
  expectNoWrites(seen);
});
