import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, assets, axeClean, headline, HEADLINE_LABEL, openScreen, openSheet, ownerSession, sheet } from "./edit-sheet-support";

// Asks in three sizes (build 9, PR 2) in a real browser at 390 wide, signed in as the owner, with the rig's scripted fake AI: "make over"
// is a medium ask (said back, then Build), "calculator" is big and "payments" needs Huston Logic, "partial" makes the plan hold a step
// that is not allowed. The built site, every /owner/** request answered by the real Worker routes over the editor's fakes.
type RigAi = { monthlyCredits?: number; dailyCredits?: number };

async function start(page: Page, context: Parameters<typeof ownerSession>[1], browserName: string, ai: RigAi = {}): Promise<Locator> {
  await page.setViewportSize({ width: 390, height: 844 });
  await ownerSession(page, context, browserName, undefined, { ai, assets });
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No unpublished changes")).toBeVisible();
  return bar;
}

/** The ask view of the sheet, opened from the headline: tap or Enter on it, then the "Something else" row. */
async function openAskView(page: Page, touch: boolean): Promise<Locator> {
  const dlg = await openSheet(page, headline(page), touch, HEADLINE_LABEL);
  const text = await openScreen(page, dlg, "Text", touch);
  await activate(page, text.getByRole("button", { name: "Rewrite it for me", exact: true }), touch);
  const view = sheet(page, "Something else");
  await expect(view).toBeVisible();
  return view;
}

/** Opens the free ask view from the headline, types the words and presses Send. */
async function send(page: Page, words: string, touch: boolean): Promise<Locator> {
  const view = await openAskView(page, touch);
  await view.getByLabel("What would you like to change?").fill(words);
  await activate(page, view.getByRole("button", { name: "Send", exact: true }), touch);
  return view;
}

const touchOf = (testInfo: { project: { name: string } }): boolean => testInfo.project.name !== "desktop";

test.describe("asks in three sizes, signed in, at 390 wide", () => {
  test("a medium ask is said back with its price, and Build lands the changes as one step", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    const bar = await start(page, context, browserName);
    const original = await headline(page).innerText();
    const view = await send(page, "make over the home page", touch);

    await expect(view.getByText("Here is what I think you want:")).toBeVisible();
    await expect(view.getByRole("listitem").filter({ hasText: "You want fresh words on the home page." })).toBeVisible();
    await expect(view.getByText("This uses 5 of your credits. Build it?")).toBeVisible();
    const build = view.getByRole("button", { name: "Build", exact: true });
    await expect(build).toBeVisible();
    await expect(view.getByRole("button", { name: "Change my ask", exact: true })).toBeVisible();
    await expect(view.getByRole("button", { name: "Cancel", exact: true })).toBeVisible();
    // Nothing is spent or changed yet, and the first thing in the say-back has the focus.
    await expect(headline(page)).toHaveText(original);
    await expect(view.getByText("Here is what I think you want:")).toBeFocused();
    // The typed words are read-only while the say-back is up, and the hint that describes the box says what to do.
    await expect(view.getByLabel("What would you like to change?")).toHaveAttribute("readonly", "");
    await expect(view.getByLabel("What would you like to change?")).toHaveAccessibleDescription(/Build, change or cancel this ask first\./);
    // Targets are 44 px tall and the sheet is at most about half the phone screen.
    for (const name of ["Build", "Change my ask", "Cancel"]) expect((await view.getByRole("button", { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await view.boundingBox())!.height).toBeLessThanOrEqual(844 * 0.6);
    await axeClean(page);

    await activate(page, build, touch);
    await expect(view).toBeHidden();
    await expect(headline(page)).toHaveText("A fresh second line");
    await expect(bar.getByText("Done: 2 changes, not yet published.")).toBeAttached();
    const undo = bar.getByRole("button", { name: /^Undo: your ask: make over the home page/ });
    await expect(undo).toBeVisible();
    await activate(page, undo, touch);
    await expect(headline(page)).toHaveText(original);
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    await axeClean(page);
  });

  test("Change my ask returns to the box with the words, Cancel closes the sheet, and the keyboard reaches Build", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    await start(page, context, browserName);
    const view = await send(page, "make over the home page", touch);
    await expect(view.getByText("Here is what I think you want:")).toBeVisible();
    if (!touch) {
      await page.keyboard.press("Tab");
      await expect(view.getByRole("button", { name: "Switch to the whole site", exact: true })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(view.getByRole("button", { name: "Build", exact: true })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(view.getByRole("button", { name: "Change my ask", exact: true })).toBeFocused();
    }
    await activate(page, view.getByRole("button", { name: "Change my ask", exact: true }), touch);
    await expect(view.getByText("Here is what I think you want:")).toBeHidden();
    await expect(view.getByLabel("What would you like to change?")).toBeFocused();
    await expect(view.getByLabel("What would you like to change?")).not.toHaveAttribute("readonly", "");
    await expect(view.getByLabel("What would you like to change?")).toHaveValue("make over the home page");
    await activate(page, view.getByRole("button", { name: "Send", exact: true }), touch);
    await expect(view.getByText("Here is what I think you want:")).toBeVisible();
    await activate(page, view.getByRole("button", { name: "Cancel", exact: true }), touch);
    await expect(view).toBeHidden();
  });

  test("with too few credits Build is off and says how many are needed", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    await start(page, context, browserName, { monthlyCredits: 4, dailyCredits: 4 });
    const view = await send(page, "make over the home page", touch);
    const build = view.getByRole("button", { name: "Build", exact: true });
    await expect(build).toHaveAttribute("aria-disabled", "true");
    await expect(view.getByText("Build needs 4 more asks, and you have 3 left.")).toBeVisible();
    await expect(build).toHaveAccessibleDescription("Build needs 4 more asks, and you have 3 left.");
    // An off Build keeps its place and does nothing (Playwright's own click waits on aria-disabled, so the click is sent as an event).
    await build.dispatchEvent("click");
    await expect(view.getByText("Here is what I think you want:")).toBeVisible();
    await expect(build).toBeVisible();
    await axeClean(page);
  });

  test("a plan with a part that is not allowed lands the rest and says what was left, in words", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    const bar = await start(page, context, browserName);
    const view = await send(page, "make over the home page, partial please", touch);
    await activate(page, view.getByRole("button", { name: "Build", exact: true }), touch);
    await expect(view.getByText("I couldn't do 2 parts:")).toBeVisible();
    await expect(view.getByRole("listitem").filter({ hasText: "a link to Instagram" })).toBeVisible();
    await expect(view.getByRole("listitem").filter({ hasText: "a step I did not understand" })).toBeVisible();
    await expect(headline(page)).toHaveText("A fresh second line");
    await expect(bar.getByText("2 unpublished changes")).toBeVisible();
    await axeClean(page);
    await activate(page, view.getByRole("button", { name: "Done", exact: true }), touch);
    await expect(view).toBeHidden();
  });

  test("a big ask is said back and sent to Huston Logic as a write-up", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    await start(page, context, browserName);
    const view = await send(page, "add a calculator that works out my prices", touch);
    await expect(view.getByText("Here is what I think you want:")).toBeVisible();
    await expect(view.getByRole("listitem").filter({ hasText: "You want a price calculator." })).toBeVisible();
    await expect(view.getByText("This needs Huston Logic to build.")).toBeVisible();
    await expect(view.getByRole("button", { name: "Send this to Huston Logic" })).toHaveCount(1);
    expect((await view.boundingBox())!.height).toBeLessThanOrEqual(844 * 0.6);
    await axeClean(page);
    await activate(page, view.getByRole("button", { name: "Send this to Huston Logic" }), touch);
    await activate(page, view.getByRole("button", { name: "Skip", exact: true }), touch);
    await expect(view.getByText(/Recorded for Huston Logic as request 1/)).toBeVisible();
  });

  test("an ask that needs Huston Logic is sent the same way, and the sheet fits and stays accessible", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    await start(page, context, browserName);
    const view = await send(page, "take card payments", touch);
    await expect(view.getByRole("listitem").filter({ hasText: "You want to take card payments." })).toBeVisible();
    await expect(view.getByText("This needs Huston Logic to build.")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await axeClean(page);
    await page.keyboard.press("Escape");
    await expect(sheet(page, "Something else")).toBeHidden();
  });
});
