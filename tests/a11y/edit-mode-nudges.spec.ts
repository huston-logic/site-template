import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { sampleSite } from "../../src/content/sample-site";
import { moments } from "../../src/timed/moments";
import { activate, axeClean, headline, HEADLINE, isTouch, ownerSession, pageFiles, press, sheet, withHeadline, type OwnerRig } from "./edit-sheet-support";
import { announcement, SAMPLE, special } from "./hours-support";
import { answer, expectLineFits, question, shot, undoButton } from "./nudges-support";

// Edit mode build 12, PR 7, as the signed-in owner sees it: the site's questions in one quiet line above the bar, over the real Worker
// routes and the editor's fakes, with the Worker's clock held on a day. The rules are tested in src/nudges/ and the answers in
// worker/editor/nudges.test.ts; the demo's twin is try-it-nudges.spec.ts.
const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
const OFFER = { type: "offer", content: { heading: "Two rye loaves for one", body: "Say the word at the counter.", endsOn: "2026-03-08" } };
const visit = (blocks: unknown[] = []): string =>
  json({ path: "/visit", title: "Visit the shop", description: "Where the shop is and when it is open, all in one place.", status: "live", blocks: [{ type: "hero", content: { title: "Visit" } }, { type: "business-details", content: { heading: "Find us" } }, ...blocks] });
const files = (more: Record<string, string> = {}): Record<string, string> => ({
  ...pageFiles(),
  "src/content/business.json": json({ ...sampleSite.business, listings: [], staffedLocation: false }),
  "src/content/notice.json": json(sampleSite.notice),
  "src/content/pages/visit.json": visit(),
  ...more,
});
/** Christmas on Friday and New Year's Day twelve days off: two questions. */
const DECEMBER = "2026-12-20T18:00:00.000Z";
/** No holiday within 14 days. */
const QUIET = "2026-03-10T18:00:00.000Z";
const CHRISTMAS = "Friday is Christmas Day. Are you closed?";
const NEW_YEAR = "Friday, January 1 is New Year's Day. Are you closed?";
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode", exact: true });

/** The live build's own list of what it still waited for, so the Worker knows an ended thing still shows. */
const builtWith = (what: { notice?: unknown; blocks?: unknown[] }): OwnerRig["t"]["assets"]["fetch"] => {
  const next = moments({ notice: what.notice ?? null, specialHours: [], events: [], pages: [{ status: "live", blocks: what.blocks ?? [] }], registry: [{ type: "offer", endsOn: "endsOn" }], timeZone: "UTC" }, 0);
  return async (request) => (new URL(request.url).pathname === "/_timed.json" ? Response.json({ v: 1, zone: "UTC", next }) : new Response("", { status: 404 }));
};

async function start(page: Page, context: BrowserContext, browserName: string, touch: boolean, now: string, more: Record<string, string> = {}, built?: ReturnType<typeof builtWith>): Promise<OwnerRig> {
  await page.setViewportSize(touch ? { width: 390, height: 844 } : { width: 1280, height: 800 });
  const rig = await ownerSession(page, context, browserName, files(more), { nudges: {}, now });
  if (built) rig.t.assets.fetch = built;
  await page.goto(SAMPLE);
  await expect(bar(page).getByRole("button", { name: "Quick changes" })).toBeVisible();
  return rig;
}

test("a holiday: Yes makes one change with Undo beside it, the page shows the day off, then the second question", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, DECEMBER);
  await expect(question(page)).toContainText(CHRISTMAS);
  await expect(question(page).getByRole("button")).toHaveText(["Yes, closed", "No, open as usual", "Not now"]);
  await expectLineFits(page);
  await axeClean(page);
  await shot(page, `line-one-${testInfo.project.name}`);
  if (touch) {
    await page.setViewportSize({ width: 320, height: 844 });
    await expectLineFits(page);
    await shot(page, "line-one-320");
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await activate(page, answer(page, "Yes, closed"), touch);
  await expect(undoButton(page)).toBeVisible();
  await expect(page.getByText("Saved, not published.", { exact: true }).first()).toBeVisible();
  await expect(question(page)).toBeHidden();
  await expect(bar(page).getByRole("button", { name: "1 change", exact: true })).toBeVisible();
  await expect(special(page)).toContainText("Friday, December 25");
  await axeClean(page);
  await shot(page, `line-saved-${testInfo.project.name}`);
  if (!touch) await expect(undoButton(page)).toBeFocused();
  await bar(page).getByRole("button", { name: "Quick changes" }).focus();
  await expect(question(page)).toContainText(NEW_YEAR, { timeout: 20_000 });
  await expect(undoButton(page)).toHaveCount(0);
  await expectLineFits(page);
  await axeClean(page);
  await shot(page, `line-second-${testInfo.project.name}`);
  // Two a page load: after the second there is no third.
  await activate(page, answer(page, "No, open as usual"), touch);
  await expect(question(page)).toBeHidden();
  await expect(bar(page).getByRole("button", { name: "1 change", exact: true })).toBeVisible();
  await page.reload();
  await expect(bar(page).getByRole("button", { name: "1 change", exact: true })).toBeVisible();
  await page.waitForResponse((response) => response.url().endsWith("/owner/edit/nudges")).catch(() => undefined);
  await expect(question(page)).toBeHidden();
});

test("Undo beside the saved line takes the day off back and asks again", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, DECEMBER);
  await activate(page, answer(page, "Yes, closed"), touch);
  await activate(page, undoButton(page), touch);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await expect(special(page).filter({ hasText: "December 25" })).toHaveCount(0);
  await expect(question(page)).toContainText(CHRISTMAS, { timeout: 20_000 });
});

test("Not now hides it, after a reload too, and the next one shows", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, DECEMBER);
  await activate(page, answer(page, "Not now"), touch);
  await expect(question(page)).toContainText(NEW_YEAR);
  if (!touch) await expect(answer(page, "Yes, closed")).toBeFocused();
  await page.reload();
  await expect(question(page)).toContainText(NEW_YEAR);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});

test("it is reached by Tab before the bar, and never shows with a sheet, the typing card or another line", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, DECEMBER);
  await answer(page, "Not now").focus();
  await page.keyboard.press("Tab");
  await expect(bar(page).getByRole("button", { name: "Quick changes" })).toBeFocused();
  await activate(page, bar(page).getByRole("button", { name: "Quick changes" }), touch);
  await expect(sheet(page, "What do you want to do?")).toBeVisible();
  await expect(question(page)).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(question(page)).toBeVisible();
  // The announcement is typed over: the card, then the saved line, then the question again.
  await activate(page, announcement(page), touch);
  await expect(question(page)).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(question(page)).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const clear = await question(page).evaluate((box) => document.querySelector("footer, main")!.ownerDocument.body.getBoundingClientRect().bottom - parseFloat(getComputedStyle(document.body).paddingBottom) <= box.getBoundingClientRect().top + 1);
  expect(clear, "the page's end can be scrolled clear of the line").toBe(true);
});

test("an announcement that ended: Take it down is one change with Undo, and it leaves the page", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const notice = { text: "Closed for the week", endsOn: "2026-03-08" };
  await start(page, context, browserName, touch, QUIET, { "src/content/notice.json": json(notice) }, builtWith({ notice }));
  await expect(question(page)).toContainText("Your announcement ended on March 8 and still shows.");
  await expectLineFits(page);
  await shot(page, `line-announcement-${testInfo.project.name}`);
  await activate(page, answer(page, "Take it down"), touch);
  await expect(undoButton(page)).toBeVisible();
  await expect(bar(page).getByRole("button", { name: "1 change", exact: true })).toBeVisible();
  await press(undoButton(page), touch);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});

test("an offer that ended: Yes opens the review before publishing", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, QUIET, { "src/content/pages/visit.json": visit([OFFER]) }, builtWith({ blocks: [OFFER] }));
  await expect(question(page)).toContainText("Your offer ended on March 8 and still shows. Publish to take it down?");
  await expect(question(page).getByRole("button")).toHaveText(["Yes", "Not now"]);
  await expectLineFits(page);
  await shot(page, `line-offer-${testInfo.project.name}`);
  await activate(page, answer(page, "Yes"), touch);
  const review = page.getByRole("dialog", { name: "Review your changes" });
  await expect(review.getByRole("button", { name: "Publish", exact: true })).toBeVisible();
  await axeClean(page);
  await shot(page, `offer-review-${testInfo.project.name}`);
});

test("a date that passed on another page: Show me goes there and outlines the words", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, QUIET, withHeadline(pageFiles(), "Open house March 3, 2026"));
  await expect(question(page)).toContainText("page says 'Open house March 3, 2026'. That date has passed.");
  await activate(page, answer(page, "Show me"), touch);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator(HEADLINE.selector).first()).toHaveAttribute("data-hl-found", "");
  await expect(headline(page)).toBeInViewport();
});

test("the owner home's links: publish opens the review, and the switch off asks nothing at all", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, QUIET, { "src/content/pages/visit.json": visit([OFFER]) }, builtWith({ blocks: [OFFER] }));
  await activate(page, answer(page, "Yes"), touch);
  await expect(page.getByRole("dialog", { name: "Review your changes" })).toBeVisible();
  await page.goto("about:blank");
  await page.goto(`${SAMPLE}#hl-job=publish`);
  await expect(page.getByRole("dialog", { name: "Review your changes" })).toBeVisible();

  const asked: string[] = [];
  page.on("request", (request) => void (request.url().includes("/owner/edit/nudge") && asked.push(request.url())));
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await ownerSession(page, context, browserName, files(), { now: DECEMBER });
  await page.goto("about:blank");
  await page.goto(SAMPLE);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await page.waitForTimeout(500);
  await expect(question(page)).toBeHidden();
  expect(asked).toEqual([]);
});
