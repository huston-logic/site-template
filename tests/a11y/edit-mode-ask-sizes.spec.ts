import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, askAbout, askBox, assets, axeClean, chat, headline, HEADLINE_LABEL, newestTurn, ownerSession, sheet } from "./edit-sheet-support";

// Asks in three sizes (build 9, PR 2) in a real browser at 390 wide, signed in as the owner, with the rig's scripted fake AI: "make over"
// is a medium ask (said back, then Build), "calculator" is big and "payments" needs Huston Logic, "partial" makes the plan hold a step
// that is not allowed. The built site, every /owner/** request answered by the real Worker routes over the editor's fakes.
type RigAi = { monthlyCredits?: number; dailyCredits?: number };

async function start(page: Page, context: Parameters<typeof ownerSession>[1], browserName: string, ai: RigAi = {}): Promise<Locator> {
  await page.setViewportSize({ width: 390, height: 844 });
  await ownerSession(page, context, browserName, undefined, { ai, assets });
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No changes yet")).toBeVisible();
  return bar;
}

/** Taps the headline, asks about it, and gives back the conversation. */
async function send(page: Page, words: string, touch: boolean): Promise<Locator> {
  await askAbout(page, headline(page), touch, words, HEADLINE_LABEL);
  return chat(page);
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
    await expect(view.getByText("This uses 5 of your asks. Build it?")).toBeVisible();
    const build = view.getByRole("button", { name: "Build", exact: true });
    await expect(build).toBeVisible();
    await expect(view.getByRole("button", { name: "Change my ask", exact: true })).toBeVisible();
    await expect(view.getByRole("button", { name: "Cancel", exact: true })).toBeVisible();
    // Nothing is spent or changed yet, and the first thing in the say-back has the focus.
    await expect(headline(page)).toHaveText(original);
    await expect(view.getByText("Here is what I think you want:")).toBeFocused();
    // The box stands under it for the next message, and leaves the say-back and its button in view.
    await expect(askBox(page)).toBeInViewport({ ratio: 1 });
    await expect(build).toBeInViewport({ ratio: 1 });
    // Targets are 44 px tall, and the page still shows over the conversation on a phone.
    for (const name of ["Build", "Change my ask", "Cancel"]) expect((await view.getByRole("button", { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    if (touch) expect((await view.boundingBox())!.height).toBeLessThanOrEqual(844 * 0.8);
    await axeClean(page);

    await activate(page, build, touch);
    await expect(view).toBeHidden();
    await expect(headline(page)).toHaveText("A fresh second line");
    await expect(page.getByRole("region", { name: "What changed" })).toContainText("Changed: ");
    const undo = bar.getByRole("button", { name: /^Undo: 2 changes you asked for$/ });
    await expect(undo).toBeVisible();
    await activate(page, undo, touch);
    await expect(headline(page)).toHaveText(original);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await axeClean(page);
  });

  test("Change my ask puts the words in the box, Cancel says nothing was changed, and the keyboard reaches Build", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    await start(page, context, browserName);
    const view = await send(page, "make over the home page", touch);
    await expect(view.getByText("Here is what I think you want:")).toBeVisible();
    if (!touch) {
      for (const name of ["Build", "Switch to the whole site", "Change my ask"]) {
        await page.keyboard.press("Tab");
        await expect(view.getByRole("button", { name, exact: true })).toBeFocused();
      }
    }
    await activate(page, view.getByRole("button", { name: "Change my ask", exact: true }), touch);
    await expect(askBox(page)).toBeFocused();
    await expect(askBox(page)).toHaveValue("make over the home page");
    await activate(page, view.getByRole("button", { name: "Cancel", exact: true }), touch);
    await expect(newestTurn(page)).toContainText("Nothing was changed.");
    await expect(newestTurn(page).getByRole("button")).toHaveCount(0);
    // What is in the box is not lost by it.
    await expect(askBox(page)).toHaveValue("make over the home page");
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
    await expect(view.getByText("I couldn't do 1 part:")).toBeVisible();
    await expect(view.getByRole("listitem").filter({ hasText: "a link to Instagram" })).toBeVisible();
    await expect(headline(page)).toHaveText("A fresh second line");
    await expect(bar.getByText("2 changes", { exact: true })).toBeAttached();
    await axeClean(page);
    await page.keyboard.press("Escape");
    await expect(view).toBeHidden();
    await expect(headline(page)).toHaveText("A fresh second line");
  });

  test("a big ask is said back and sent to Huston Logic as a write-up", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    await start(page, context, browserName);
    const view = await send(page, "add a calculator that works out my prices", touch);
    await expect(view.getByText("Here is what I think you want:")).toBeVisible();
    await expect(view.getByRole("listitem").filter({ hasText: "You want a price calculator." })).toBeVisible();
    await expect(view.getByText("This needs Huston Logic to build.")).toBeVisible();
    await expect(view.getByRole("button", { name: "Send to a person" })).toHaveCount(1);
    await expect(view.getByRole("button", { name: "Send to a person" })).toBeInViewport({ ratio: 1 });
    await axeClean(page);
    await activate(page, view.getByRole("button", { name: "Send to a person" }), touch);
    const person = sheet(page, "Send to a person");
    await activate(page, person.getByRole("button", { name: "Send to a person", exact: true }), touch);
    await expect(person.getByRole("status").filter({ hasText: "Sent to Huston Logic. Grant replies within two business days." })).toBeVisible();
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
    await expect(sheet(page)).toBeHidden();
  });
});
