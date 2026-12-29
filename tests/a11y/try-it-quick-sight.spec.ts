// What a job shows once its sheet has closed (Edit mode build 12, the final round), in the demo on the sample page. See
// edit-mode-quick-sight.spec.ts; here the page is long, so a thing left where it was is thousands of pixels away.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, backFromForm, comesIntoSight, expectNoWrites, isTouch, markInSight, midwayDownATallPart, sheet, tile, watch, watchMoves, webkitHeaders, whollySeen, newestTurn, openSamples } from "./edit-sheet-support";
import { demoReady, openSample } from "./taps/driver";

const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode demo" });
const list = (page: Page): Locator => sheet(page, "What do you want to do?");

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
  // The page glides there for those who have not asked for less motion, and jumps for those who have.
  for (const motion of ["reduce", "no-preference"] as const) {
    test(`from the top of the page, ${id} brings a thing to tap into sight (motion: ${motion})`, async ({ page, browserName }, testInfo) => {
      const touch = isTouch(testInfo);
      const seen = watch(page);
      await page.emulateMedia({ reducedMotion: motion });
      await openSample(page, browserName);
      expect(await whollySeen(page, page.locator(things), bar(page)), "none is in sight at the start").toBe(0);
      await choose(page, id, touch);
      const line = page.getByText(says);
      await expect(line).toBeVisible();
      await comesIntoSight(page, page.locator("[data-hl-point]"), line);
      await expect(line).toBeVisible();
      if (!touch) await comesIntoSight(page, page.locator("[data-hl-point]:focus"), line);
      expectNoWrites(seen);
    });
  }
}

test("a ringed thing already in sight: the page does not move", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  const moves = await watchMoves(page);
  await choose(page, "fix-words", touch);
  const line = page.getByText("Tap the words you want to change.");
  await expect(line).toBeVisible();
  expect(await moves()).toBe(0);
});

for (const [id, title, add] of [["team-member", "Add a team member", /^Add a team member/], ["add-event", "Add an event", /^Add an event/]] as const) {
  test(`a short form opened from the list shows its part of the page beside or above it: ${id}`, async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await openSample(page, browserName);
    await choose(page, id, touch);
    const form = sheet(page, title);
    await expect(form).toBeVisible();
    await comesIntoSight(page, page.locator("main").getByRole("button", { name: add, includeHidden: true }), touch ? form : bar(page));
  });
}

test("a new part of the page is in sight once its screen has closed", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await webkitHeaders(page, browserName);
  await page.goto("/?try-it");
  await demoReady(page);
  await openList(page, touch);
  await activate(page, tile(list(page), "New"), touch);
  await activate(page, tile(sheet(page, "New"), "Section"), touch);
  await activate(page, sheet(page, "Add a section").getByRole("button", { name: /^Questions and answers/ }), touch);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await comesIntoSight(page, page.locator('[data-hl-b^="@"] h2'), bar(page));
});

test("an ask's first change is in sight before its words change", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await webkitHeaders(page, browserName);
  await page.goto("/?try-it");
  await demoReady(page);
  const title = page.locator('[data-block="hero"] [data-hl-f="/title"]');
  const ask = await openSamples(page, page.locator('[data-block="closing-cta"] [data-hl-f]').first(), touch);
  await activate(page, ask.getByRole("button", { name: /^Make the whole page friendlier/ }), touch);
  await title.evaluate((n) => {
    const old = n.textContent;
    const w = window as unknown as { hlChangedAt?: number };
    new MutationObserver(() => { if (w.hlChangedAt === undefined && n.textContent !== old) w.hlChangedAt = n.getBoundingClientRect().top; }).observe(n, { childList: true, characterData: true, subtree: true });
  });
  await activate(page, newestTurn(page).getByRole("button", { name: /^Build/ }), touch);
  const at = await page.waitForFunction(() => (window as unknown as { hlChangedAt?: number }).hlChangedAt !== undefined && { top: (window as unknown as { hlChangedAt: number }).hlChangedAt });
  expect(((await at.jsonValue()) as { top: number }).top).toBeGreaterThanOrEqual(0);
});

test("hide a part, from midway down a tall one: the keyboard is on a mark that is in sight", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  await midwayDownATallPart(page);
  await choose(page, "hide-and-show", touch);
  const line = page.getByText("Tap the part of the page you want to hide.");
  await expect(line).toBeVisible();
  await markInSight(page, line);
});

test("Back on a short form opened from the list does what it does on one opened from the page", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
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
