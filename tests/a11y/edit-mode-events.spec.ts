import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, assets, axeClean, headline, HEADLINE, HEADLINE_LABEL, openScreen, openSheet, ownerSession, sheet } from "./edit-sheet-support";

// Edit mode build 10, PR D at 390 wide, signed in as the owner, with the rig's scripted fake AI: the events page ask (V3) with its
// two-part say-back and three choices, and the show-what-changed tour (A1) for an ask whose changes are far apart. Nothing is
// published; every /owner/** request is answered by the real Worker routes over the editor's fakes.
async function start(page: Page, context: Parameters<typeof ownerSession>[1], browserName: string): Promise<Locator> {
  await page.setViewportSize({ width: 390, height: 844 });
  await ownerSession(page, context, browserName, undefined, { ai: {}, assets });
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No unpublished changes")).toBeVisible();
  return bar;
}

async function send(page: Page, words: string, touch: boolean): Promise<Locator> {
  const dlg = await openSheet(page, headline(page), touch, HEADLINE_LABEL);
  const text = await openScreen(page, dlg, "Text", touch);
  await activate(page, text.getByRole("button", { name: "Rewrite it for me", exact: true }), touch);
  const view = sheet(page);
  await expect(view).toBeVisible();
  await view.getByLabel("Ask for a change").fill(words);
  await activate(page, view.getByRole("button", { name: "Send", exact: true }), touch);
  return view;
}

const touchOf = (testInfo: { project: { name: string } }): boolean => testInfo.project.name !== "desktop";
const note = (page: Page): Locator => page.getByRole("region", { name: "What changed" });

test.describe("the events page ask, signed in, at 390 wide", () => {
  test("the say-back has two parts, Build makes a new Events page, and the three choices work", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    const bar = await start(page, context, browserName);
    const view = await send(page, "Make me an events page tied to my calendar", touch);
    await expect(view.getByText("Here is what I think you want:")).toBeVisible();
    await expect(view.getByText("Connecting your calendar needs a one-time setup with Huston Logic.")).toBeVisible();
    await expect(view.getByText("This uses 5 of your credits. Build it?")).toBeVisible();
    await axeClean(page);
    await activate(page, view.getByRole("button", { name: "Build", exact: true }), touch);

    // The build lands on its own page: a new, unpublished Events page, with the note and the three choices.
    await expect(page).toHaveURL(/\/events$/);
    const changed = note(page);
    await expect(changed).toBeVisible();
    await expect(changed.getByText(/^Changed: /)).toBeVisible();
    for (const name of ["Add my events myself", "Ask Huston Logic to connect my calendar", "Drop it", "Undo", "Done"]) {
      await expect(changed.getByRole("button", { name, exact: true })).toBeVisible();
      expect((await changed.getByRole("button", { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(page.getByRole("heading", { name: "A short heading that introduces the events" })).toBeVisible();
    await expect(bar.getByText("4 unpublished changes")).toBeVisible();
    await axeClean(page);

    // Add my events myself opens New on the events list, where Add an event is.
    await activate(page, changed.getByRole("button", { name: "Add my events myself", exact: true }), touch);
    const news = sheet(page, "New");
    await expect(news).toBeVisible();
    await activate(page, news.getByRole("button", { name: "Add an event", exact: true }), touch);
    const form = sheet(page, "Add an event");
    await expect(form).toBeVisible();
    await form.getByLabel("Name").fill("Pottery night");
    await form.getByLabel("Day", { exact: true }).fill("2099-06-05");
    await form.getByLabel("Time (optional)", { exact: true }).fill("19:00");
    await form.getByLabel("A line about it", { exact: true }).fill("Bring a friend and make a bowl.");
    await axeClean(page);
    await activate(page, form.getByRole("button", { name: "Add this event", exact: true }), touch);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(bar.getByText("5 unpublished changes")).toBeVisible();

    // The write-up for the calendar goes to Huston Logic.
    await activate(page, changed.getByRole("button", { name: "Ask Huston Logic to connect my calendar", exact: true }), touch);
    await activate(page, sheet(page, "Send this to Huston Logic").getByRole("button", { name: "Skip", exact: true }), touch);
    await expect(changed.getByText(/^Recorded for Huston Logic/)).toBeVisible();

    // Drop it takes the whole build back in one step.
    await activate(page, changed.getByRole("button", { name: "Drop it", exact: true }), touch);
    await expect(note(page)).toHaveCount(0);
  });

  test("an ask with no part for Huston Logic has no choices, and a tour of one change has no Next change", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    await start(page, context, browserName);
    const view = await send(page, "Make me a tour of fresh words", touch);
    await expect(view.getByText(/needs a one-time setup with Huston Logic/)).toHaveCount(0);
    await activate(page, view.getByRole("button", { name: "Build", exact: true }), touch);
    const changed = note(page);
    await expect(changed).toBeVisible();
    await expect(changed.getByRole("button", { name: "Drop it" })).toHaveCount(0);
    await expect(changed.getByRole("button", { name: /^Next change/ })).toBeVisible();
  });
});

test.describe("show what changed, signed in, at 390 wide", () => {
  test("the first change is outlined and in view before the change, then the note steps through each with Next change, and Undo takes it all back", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    const bar = await start(page, context, browserName);
    const original = await headline(page).innerText();
    const view = await send(page, "Make me a tour of fresh words", touch);
    // The page is at the bottom when Build is pressed, so the first change (the headline) is off screen. The page records what happens to it.
    await page.evaluate((headlineSelector) => {
      window.scrollTo(0, document.body.scrollHeight);
      const node = document.querySelector(headlineSelector) as HTMLElement;
      const seen: string[] = ((window as unknown as { __order: string[] }).__order = []);
      new MutationObserver(() => {
        if (node.hasAttribute("data-hl-found") && !seen.includes("outlined")) seen.push("outlined");
        if (node.textContent === "A fresh headline" && !seen.includes("changed")) seen.push("changed");
      }).observe(node, { attributes: true, childList: true, characterData: true, subtree: true });
    }, HEADLINE.selector);
    await activate(page, view.getByRole("button", { name: "Build", exact: true }), touch);
    // The headline is outlined before its words change, and brought into view.
    await expect(headline(page)).toHaveText("A fresh headline");
    expect(await page.evaluate(() => (window as unknown as { __order: string[] }).__order.slice(0, 2))).toEqual(["outlined", "changed"]);
    await expect(headline(page)).toBeInViewport();
    // Then the change is made and the note says what changed, with Undo and Next change.
    await expect(headline(page)).toHaveText("A fresh headline");
    const changed = note(page);
    await expect(changed.getByText(/^Changed: .* \(1 of 2\)$/)).toBeVisible();
    await expect(headline(page)).toHaveAttribute("data-hl-found", "");
    const next = changed.getByRole("button", { name: "Next change (2 of 2)", exact: true });
    await expect(next).toBeVisible();
    await axeClean(page);
    await activate(page, next, touch);
    await expect(changed.getByText(/^Changed: .* \(2 of 2\)$/)).toBeVisible();
    await expect(changed.getByRole("button", { name: /^Next change/ })).toHaveCount(0);
    // The second change is far down the page: it is scrolled into view and outlined.
    const found = page.locator("[data-hl-found]");
    await expect(found).toHaveCount(1);
    await expect(found).toBeInViewport();
    await expect(found).toHaveText("A fresh last line");
    await activate(page, changed.getByRole("button", { name: "Undo", exact: true }), touch);
    await expect(headline(page)).toHaveText(original);
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    await expect(note(page)).toHaveCount(0);
  });

  test("with motion allowed the old words fade to the new; with reduced motion nothing fades, and the scroll, outline and note stay", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    for (const motion of ["no-preference", "reduce"] as const) {
      await page.emulateMedia({ reducedMotion: motion });
      await start(page, context, browserName);
      await page.evaluate((headlineSelector) => {
        const node = document.querySelector(headlineSelector);
        const seen: string[] = ((window as unknown as { __fades: string[] }).__fades = []);
        if (node) new MutationObserver(() => seen.push((node as HTMLElement).style.opacity)).observe(node, { attributes: true, attributeFilter: ["style"] });
      }, HEADLINE.selector);
      const view = await send(page, "Make me a tour of fresh words", touch);
      await activate(page, view.getByRole("button", { name: "Build", exact: true }), touch);
      await expect(headline(page)).toHaveText("A fresh headline");
      await expect(note(page).getByText(/^Changed: /)).toBeVisible();
      const fades = await page.evaluate(() => (window as unknown as { __fades: string[] }).__fades);
      if (motion === "reduce") expect(fades).toEqual([]);
      else expect(fades).toContain("0");
      await expect(headline(page)).toHaveAttribute("data-hl-found", "");
      await activate(page, note(page).getByRole("button", { name: "Undo", exact: true }), touch);
      await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No unpublished changes")).toBeVisible();
      await page.goto("/");
    }
  });
});
