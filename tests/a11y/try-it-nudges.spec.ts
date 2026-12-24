import { expect, test, type Locator, type Page } from "@playwright/test";
import { siteConfig } from "../../site.config";
import { todayIn } from "../../src/settings/notice";
import { activate, axeClean, expectNoWrites, isTouch, sheet, watch, webkitHeaders } from "./edit-sheet-support";
import { announcement, dayAfter, SAMPLE, special } from "./hours-support";
import { answer, expectLineFits, question, shot, undoButton } from "./nudges-support";

// Edit mode build 12, PR 7 in the demo: the site's questions, worked out in the tab from the sample page's own data. Nothing is asked of
// /owner/ and nothing is written anywhere.
// The sample's offer always runs three weeks from the build, so on these days of March 2026 nothing has ended and no holiday is near.
const TODAY = todayIn(siteConfig.business.timeZone, new Date());
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode demo" });
const at = (day: string): Date => new Date(`${day}T18:00:00.000Z`);

let seen: ReturnType<typeof watch> = [];
async function open(page: Page, touch: boolean, day: string): Promise<void> {
  await page.setViewportSize(touch ? { width: 390, height: 844 } : { width: 1280, height: 800 });
  await page.clock.setFixedTime(at(day));
  await page.goto(`${SAMPLE}?try-it`);
  await expect(bar(page).getByRole("button", { name: "Quick changes" })).toBeVisible();
}
/** The build's facts with the questions on for the US, or off: a site may have its own switch (`editor.editMode.nudges`) either way. */
async function asks(page: Page, on: boolean): Promise<void> {
  await page.route(/\/_try-it\/.+\.json$/, async (route) => {
    const response = await route.fetch();
    const facts = (await response.json()) as Record<string, unknown>;
    if (!on) delete facts.nudges;
    else if (route.request().url().endsWith("/site.json")) facts.nudges = { country: "US" };
    await route.fulfill({ response, json: facts });
  });
}
test.beforeEach(async ({ page, browserName }) => {
  await webkitHeaders(page, browserName);
  await asks(page, true);
  seen = watch(page);
});
test.afterEach(() => {
  expectNoWrites(seen);
  expect(seen.filter((request) => new URL(request.url()).pathname.startsWith("/owner/"))).toEqual([]);
});

test("far from any holiday the next one is asked about; Yes changes the tab, with Undo", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, touch, "2026-03-10");
  await expect(question(page)).toContainText("Monday, May 25 is Memorial Day. Are you closed?");
  await expectLineFits(page);
  await axeClean(page);
  await shot(page, `f1-demo-${testInfo.project.name}`);
  await activate(page, answer(page, "Yes, closed"), touch);
  await expect(page.locator(".nsaved p")).toHaveText("Monday, May 25 now shows as closed in your hours. Saved, not published.");
  await expect(page.locator(".nsaved").getByRole("button")).toHaveText(["Show me", "Also say so at the top", "Undo"]);
  await expect(page.getByText("Saved. It goes on your site when you tap Publish.")).toHaveCount(0);
  await expect(page.locator("#hl-publish-hint")).toHaveCount(0);
  await expect(bar(page).getByRole("button", { name: "1 change", exact: true })).toBeVisible();
  await activate(page, page.getByRole("button", { name: "Show me" }), touch);
  await expect(page.locator("[data-hl-found]")).toContainText("Monday, May 25");
  await expect(special(page)).toContainText("Monday, May 25");
  await activate(page, undoButton(page), touch);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await expect(question(page)).toContainText("Memorial Day", { timeout: 20_000 });
});

test("one question a visit; an answer stays answered in this tab, and the next visit asks another", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, touch, "2026-03-10");
  const again = async (): Promise<void> => {
    await expect(question(page)).toBeHidden();
    await page.reload();
    await expect(bar(page).getByRole("button", { name: "Quick changes" })).toBeVisible();
    await page.waitForTimeout(800);
    await expect(question(page)).toBeHidden();
    // Another visit: the answers stay with the tab's draft.
    await page.evaluate(() => sessionStorage.removeItem("hl-nudge"));
    await page.reload();
    await expect(question(page)).toBeVisible();
  };
  await activate(page, answer(page, "No, open as usual"), touch);
  await expect(page.getByText("Your hours stay as they are.").first()).toBeVisible();
  await again();
  await expect(question(page)).toContainText("Juneteenth");
  await activate(page, answer(page, "Not now"), touch);
  await expect(page.getByText("We'll ask again in a month.").first()).toBeVisible();
  await again();
  await expect(question(page)).not.toContainText(/Memorial Day|Juneteenth/);
});

test("the sample's offer after its last day: Yes hides it here and opens the screen before publishing", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  // A holiday near that day is asked about first.
  await open(page, touch, dayAfter(TODAY, 25));
  for (let near = 0; near < 3; near++) {
    await expect(question(page)).toBeVisible();
    if ((await question(page).textContent())?.includes("offer")) break;
    await activate(page, answer(page, "No, open as usual"), touch);
    await expect(question(page)).toBeHidden();
    await page.evaluate(() => sessionStorage.removeItem("hl-nudge"));
    await page.reload();
    await expect(question(page)).toBeVisible();
  }
  await expect(question(page)).toContainText(/Your offer ended on .+ and still shows\. Publish to take it down\?/);
  await activate(page, answer(page, "Yes"), touch);
  const ready = sheet(page, /^(Ready to publish|Before you publish)$/);
  await expect(ready).toContainText("Hid this part of the page");
  await activate(page, ready.getByRole("button", { name: /^Publish( anyway)?$/ }), touch);
  await expect(sheet(page, "This is a demo")).toBeVisible();
  await activate(page, sheet(page, "This is a demo").getByRole("button", { name: "Keep trying things" }), touch);
  await expect(bar(page).getByRole("button", { name: "1 change", exact: true })).toBeVisible();
});

test("the sample's announcement after its last day: Take it down is one change with Undo", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, touch, "2026-03-10");
  await expect(question(page)).toBeVisible();
  await activate(page, bar(page).getByRole("button", { name: "Quick changes" }), touch);
  await activate(page, sheet(page).locator('[data-act="job-announcement"]'), touch);
  const view = sheet(page, "Announcement");
  await view.getByLabel("Show until").fill("2026-03-12");
  await activate(page, view.getByRole("button", { name: "Save", exact: true }), touch);
  await expect(view.locator("p").filter({ hasText: "Saved, not published." })).toBeVisible();
  await page.clock.setFixedTime(at("2026-03-14"));
  await page.evaluate(() => sessionStorage.removeItem("hl-nudge"));
  await page.reload();
  await expect(question(page)).toContainText("Your announcement ended on March 12 and still shows.");
  await activate(page, answer(page, "Take it down"), touch);
  await expect(undoButton(page)).toBeVisible();
  await expect(announcement(page)).toHaveText("This line will be removed");
  await axeClean(page);
});

test("a site with the questions switched off asks none in the demo", async ({ page }, testInfo) => {
  await asks(page, false);
  const facts = page.waitForResponse("**/_try-it/site.json");
  await open(page, isTouch(testInfo), "2026-03-10");
  await facts;
  await page.waitForTimeout(800);
  await expect(question(page)).toHaveCount(0);
});
