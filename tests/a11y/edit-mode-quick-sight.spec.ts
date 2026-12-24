// What a job shows once its sheet has closed (Edit mode build 12, the final round), signed in as the owner over the rig. Closing the sheet
// steps back in the browser's history, and the browser then puts the page back where it was: whatever is brought into view has to come
// after that. Every check is on the thing's box before anything is tapped. The demo's twin is try-it-quick-sight.spec.ts.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { registry } from "../../src/blocks/definitions";
import { activate, assets, backFromForm, comesIntoSight, isTouch, markInSight, midwayDownATallPart, openOwnerDemo, ownerSession, pageFiles, sheet, tile, watchMoves, whollySeen } from "./edit-sheet-support";

const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode" });
const list = (page: Page): Locator => sheet(page, "What do you want to do?");
const ready = (page: Page): Promise<void> => expect(bar(page).getByText("No changes yet")).toBeVisible();

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

async function openList(page: Page, touch: boolean): Promise<void> {
  await activate(page, bar(page).getByRole("button", { name: "Quick changes", exact: true }), touch);
  await expect(list(page).locator(":focus:not(.sclose)")).toHaveCount(1);
}
async function choose(page: Page, id: string, touch: boolean): Promise<void> {
  await openList(page, touch);
  const job = list(page).locator(`[data-act="job-${id}"]`);
  if (!(await job.isVisible())) await activate(page, list(page).getByRole("button", { name: "More things you can do" }), touch);
  await activate(page, job, touch);
}

for (const [id, says, things] of [["change-price", "Tap the price you want to change.", '[data-hl-f$="/price"]'], ["swap-photo", "Tap the photo you want to change.", '[data-hl-f="/image"]']] as const) {
  test(`from the top of the page, ${id} brings a thing to tap into sight`, async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await openOwnerDemo(page, browserName, ["highlights", "steps", "faq", "price-list", "photo-text"]);
    await ready(page);
    expect(await whollySeen(page, page.locator(things), bar(page)), "none is in sight at the start").toBe(0);
    await choose(page, id, touch);
    const line = page.getByText(says);
    await expect(line).toBeVisible();
    await comesIntoSight(page, page.locator("[data-hl-point]"), line);
    await expect(line).toBeVisible();
    // The keyboard is on a thing that is in sight.
    if (!touch) await comesIntoSight(page, page.locator("[data-hl-point]:focus"), line);
  });
}

test("a ringed thing already in sight: the page does not move", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await page.goto("/");
  await ready(page);
  const moves = await watchMoves(page);
  await choose(page, "fix-words", touch);
  const line = page.getByText("Tap the words you want to change.");
  await expect(line).toBeVisible();
  expect(await moves()).toBe(0);
  expect(await whollySeen(page, page.locator("[data-hl-point]"), line)).toBeGreaterThan(0);
});

test("a new part of the page is in sight once its screen has closed", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName, undefined, { assets });
  await page.goto("/");
  await ready(page);
  await openList(page, touch);
  await activate(page, tile(list(page), "New"), touch);
  await activate(page, tile(sheet(page, "New"), "Section"), touch);
  await activate(page, sheet(page, "Add a section").getByRole("button", { name: /^Questions and answers/ }), touch);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await comesIntoSight(page, page.locator('[data-hl-b^="@"] h2'), bar(page));
});

test("an item moved from the ask line is in sight where it went", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["highlights", "faq", "steps", "price-list"]);
  await ready(page);
  const question = page.locator('[data-hl-f="/items/0/question"]');
  const words = await question.innerText();
  // The item stands just above the bar, so one place down is out of sight.
  await question.evaluate((n, edge) => window.scrollBy({ top: n.getBoundingClientRect().bottom + 24 - edge, behavior: "instant" }), (await bar(page).boundingBox())!.y);
  await activate(page, page.getByRole("button", { name: `${words}: options`, exact: true }), touch);
  await activate(page, sheet(page).getByRole("button", { name: "Ask", exact: true }), touch);
  await sheet(page, "Ask").getByRole("textbox").first().fill("move this down");
  await page.keyboard.press("Enter");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await comesIntoSight(page, page.locator('[data-block="faq"] [data-hl-f$="/question"]').filter({ hasText: words }), bar(page));
});

test("hide a part, from midway down a tall one: the keyboard is on a mark that is in sight", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["highlights", "steps", "faq", "team"]);
  await ready(page);
  await midwayDownATallPart(page);
  await choose(page, "hide-and-show", touch);
  const line = page.getByText("Tap the part of the page you want to hide.");
  await expect(line).toBeVisible();
  await markInSight(page, line);
});

test("Back on a short form opened from the list does what it does on one opened from the page", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  // A site with a team list of its own sends the job there, so its pages with one are put away here: this page has the only one.
  const own = Object.entries(pageFiles()).filter(([path, text]) => path.endsWith(".json") && (JSON.parse(text) as { blocks: { type: string }[] }).blocks.some((block) => block.type === "team" || registry.find((def) => def.type === block.type)?.serves?.includes("team")));
  const files = Object.fromEntries(own.map(([path, text]) => [path, JSON.stringify({ ...(JSON.parse(text) as object), status: "archived" })]));
  await openOwnerDemo(page, browserName, ["highlights", "steps", "faq", "team"], { files });
  await ready(page);
  const form = sheet(page, "Add a team member");
  await activate(page, page.locator("main").getByRole("button", { name: /^Add a team member/ }), touch);
  await expect(form).toBeVisible();
  const fromPage = await backFromForm(page, form);
  if (fromPage.open) await page.keyboard.press("Escape");
  await expect(form).toBeHidden();
  await choose(page, "team-member", touch);
  await expect(form).toBeVisible();
  // The step back of the list's own sheet is over, and the form has its place in the history.
  await expect.poll(() => page.evaluate(() => (history.state as { hlSheet?: number } | null)?.hlSheet ?? 0)).toBe(1);
  expect(await backFromForm(page, form)).toEqual(fromPage);
});
