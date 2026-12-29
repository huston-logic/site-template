import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, assets, axeClean, headline, HEADLINE_LABEL, openAsk, ownerSession, askBox, editorHost, chat, holdBack, openOwnerDemo, sheet } from "./edit-sheet-support";

// Build it for me (docs/EDITING.md, that part) in a real browser at 390 wide, signed in as the owner. The Worker runs with
// the rig's scripted fake AI ("calculator" needs something new built) and a mock runner; the real one is worker/editor/big-runner.test.ts.
type State = { state: string; previewUrl?: string; head?: string };
type Runner = { calls: string[]; started: { ask: string }[]; script(states: State[]): void; status(id: string): Promise<unknown>; setup: { there: boolean } };
const RUNNER_PATH = "../../worker/editor/edit-mode/ask/big-build";
const PREVIEW = "https://preview.example.test/build-ask-1";
const WORDS = "add a calculator that works out my prices";

async function start(page: Page, context: Parameters<typeof ownerSession>[1], browserName: string, perMonth: number, script?: State[]): Promise<Runner> {
  const { mockRunner } = (await import(RUNNER_PATH)) as { mockRunner(options?: { script?: unknown[] }): Runner };
  const runner = mockRunner(script ? { script } : {});
  await page.setViewportSize({ width: 390, height: 844 });
  await ownerSession(page, context, browserName, undefined, { ai: { bigAsks: { perMonth } }, bigRunner: runner, assets });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
  return runner;
}

async function bigAsk(page: Page, touch: boolean): Promise<Locator> {
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  const view = chat(page);
  await askBox(page).fill(WORDS);
  await activate(page, editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
  await expect(view.locator(".sayhead")).toBeFocused();
  return view;
}
const button = (view: Locator, name: string): Locator => view.getByRole("button", { name, exact: true });
const touchOf = (testInfo: { project: { name: string } }): boolean => testInfo.project.name !== "desktop";
/** The bar's one line about the build. */
const barLine = (page: Page): Locator => page.getByRole("region", { name: "Edit mode" }).getByRole("button", { name: /^Your build: / });

test.describe("Build it for me, signed in, at 390 wide", () => {
  test("off: a big ask only offers a person, and the bar says nothing", async ({ page, context, browserName }, testInfo) => {
    const runner = await start(page, context, browserName, 0);
    const view = await bigAsk(page, touchOf(testInfo));
    await expect(view.getByText("This needs Huston Logic to build.")).toBeVisible();
    await expect(button(view, "Build it for me")).toHaveCount(0);
    await expect(view.getByText(/this month/)).toHaveCount(0);
    await expect(barLine(page)).toHaveCount(0);
    expect(runner.calls).toEqual([]);
  });

  test("GitHub not set up: nothing about builds shows; and one that stops being set up says so once, and the offer goes", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    const runner = await start(page, context, browserName, 2);
    runner.setup.there = false;
    const view = await bigAsk(page, touch);
    await expect(view.getByText("This needs Huston Logic to build.")).toBeVisible();
    await expect(button(view, "Build it for me")).toHaveCount(0);
    await expect(view.getByText(/this month|aren't available/)).toHaveCount(0);
    await expect(barLine(page)).toHaveCount(0);

    runner.setup.there = true;
    await activate(page, button(view, "Close"), touch);
    await bigAsk(page, touch);
    runner.setup.there = false;
    await activate(page, button(view, "Build it for me"), touch);
    await expect(view.getByRole("alert").filter({ hasText: "Builds aren't available on this site right now. Nothing was counted. Use Send to a person instead." })).toBeVisible();
    await expect(button(view, "Build it for me")).toHaveCount(0);
    await expect(view.getByText(/this month/)).toHaveCount(0);
    await expect(button(view, "Send to a person")).toBeFocused();
    await axeClean(page);
    expect(runner.calls).toEqual([]);
  });

  test("the offer, each button with its line; then close, carry on, come back to the preview, and Accept", async ({ page, context, browserName }, testInfo) => {
    test.setTimeout(60_000);
    const touch = touchOf(testInfo);
    const runner = await start(page, context, browserName, 2, [{ state: "building" }]);
    const view = await bigAsk(page, touch);
    const build = button(view, "Build it for me");
    const person = button(view, "Send to a person");
    await expect(build).toHaveAccessibleDescription("This uses 1 of your 2 this month and takes about 40 minutes.");
    await expect(person).toHaveAccessibleDescription("Goes to Grant at Huston Logic. He replies by email within two business days.");
    await expect(view.getByText("This uses 1 of your 2 this month and takes about 40 minutes.")).toBeVisible();
    const [first, second] = [(await build.boundingBox())!, (await person.boundingBox())!];
    expect(first.y).toBeLessThan(second.y);
    for (const box of [first, second]) expect(box.height).toBeGreaterThanOrEqual(44);
    await axeClean(page);

    await activate(page, build, touch);
    const panel = view.getByRole("group", { name: "Your build" });
    await expect(panel.getByRole("status")).toHaveText("Building");
    await expect(panel.getByRole("heading", { name: "Your build" })).toBeFocused();
    expect(runner.started[0]?.ask).toBe(WORDS);
    await axeClean(page);

    // Close it and carry on: the bar has the one line, and it opens the build again.
    await activate(page, button(view, "Close"), touch);
    await expect(barLine(page)).toHaveText("Your build: building");
    expect((await barLine(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await axeClean(page);
    runner.script([{ state: "ready", previewUrl: PREVIEW }]);
    await activate(page, barLine(page), touch);
    await expect(panel.getByRole("status")).toHaveText("Ready: open the preview");
    const link = panel.getByRole("link", { name: /Open the preview/ });
    await expect(link).toHaveAttribute("href", PREVIEW);
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    for (const name of ["Accept", "Drop"]) expect((await button(panel, name).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await axeClean(page);

    // A page load later it is still there, from the state answer alone.
    await page.reload();
    await expect(barLine(page)).toHaveText("Your build: ready to look at");
    await activate(page, barLine(page), touch);
    await activate(page, button(panel, "Accept"), touch);
    await expect(panel.getByRole("status")).toHaveText("Sent to Huston Logic for a final look");
    expect(runner.calls.filter((call) => call.startsWith("accept:"))).toHaveLength(1);
    await axeClean(page);
    await activate(page, button(panel, "Done"), touch);
    await expect(panel).toHaveCount(0);
    await expect(askBox(page)).toBeFocused();
    await activate(page, button(view, "Close"), touch);
    await expect(barLine(page)).toHaveCount(0);
  });

  test("Drop asks once, Keep it goes back, and Drop it says nothing changed; with none left the offer says when they renew", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    const runner = await start(page, context, browserName, 1, [{ state: "ready", previewUrl: PREVIEW }]);
    const original = await headline(page).innerText();
    const view = await bigAsk(page, touch);
    await activate(page, button(view, "Build it for me"), touch);
    const panel = view.getByRole("group", { name: "Your build" });
    await activate(page, button(panel, "Drop"), touch);
    await expect(panel.getByText("Drop this build? It still counts as one of this month's.")).toBeVisible();
    await expect(button(panel, "Keep it")).toBeFocused();
    await axeClean(page);
    await activate(page, button(panel, "Keep it"), touch);
    await expect(button(panel, "Accept")).toBeVisible();
    expect(runner.calls.some((call) => call.startsWith("drop:"))).toBe(false);
    await activate(page, button(panel, "Drop"), touch);
    await activate(page, button(panel, "Drop it"), touch);
    await expect(panel.getByRole("status")).toHaveText("Dropped. Nothing changed on your site.");
    await activate(page, button(panel, "Done"), touch);
    await expect(headline(page)).toHaveText(original);
    await askBox(page).fill(WORDS);
    await activate(page, editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
    await expect(view.getByText(/^You have used this month's build\. It renews on [A-Z][a-z]+ 1\.$/)).toBeVisible();
    await expect(button(view, "Build it for me")).toHaveAttribute("aria-disabled", "true");
  });

  test("a look that lands while the keyboard is on Drop leaves it on Drop; on Accept it goes to the heading, so a new preview is looked at first", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    await page.clock.install();
    const runner = await start(page, context, browserName, 2, [{ state: "building" }]);
    // The panel's first look is held back until Drop has the keyboard.
    let release = (): void => {};
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/owner/edit/ask/big/status", async (route) => {
      await held;
      await route.fallback();
    });
    const view = await bigAsk(page, touch);
    await activate(page, button(view, "Build it for me"), touch);
    const panel = view.getByRole("group", { name: "Your build" });
    await button(panel, "Drop").focus();
    runner.script([{ state: "ready", previewUrl: PREVIEW, head: "one" }]);
    release();
    await expect(panel.getByRole("status")).toHaveText("Ready: open the preview");
    await expect(button(panel, "Drop")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(panel.getByText("Drop this build? It still counts as one of this month's.")).toBeVisible();

    await page.keyboard.press("Enter");
    await expect(button(panel, "Accept")).toBeFocused();
    runner.script([{ state: "ready", previewUrl: PREVIEW, head: "two" }]);
    await page.clock.runFor(31_000);
    await expect(panel.getByRole("status")).toHaveText("Ready, and changed since the last preview. Open the new one before you accept.");
    await expect(panel.getByRole("heading", { name: "Your build" })).toBeFocused();
  });

  test("a preview replaced while its screen was open cannot be accepted from there: the owner is told, and offered the new one", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    await page.clock.install();
    const runner = await start(page, context, browserName, 2, [{ state: "ready", previewUrl: PREVIEW, head: "one" }]);
    const view = await bigAsk(page, touch);
    await activate(page, button(view, "Build it for me"), touch);
    const panel = view.getByRole("group", { name: "Your build" });
    await expect(panel.getByRole("status")).toHaveText("Ready: open the preview");
    // Another commit is ready before the screen has looked again.
    runner.script([{ state: "ready", previewUrl: PREVIEW, head: "two" }]);
    await runner.status("mock-1");
    await activate(page, button(panel, "Accept"), touch);
    await expect(panel.getByRole("status")).toHaveText("The preview changed after you opened it. Look at the new one before you accept.");
    await expect(button(panel, "Accept")).toHaveCount(0);
    await page.clock.runFor(31_000);
    await expect(panel.getByRole("status")).toHaveText("Ready, and changed since the last preview. Open the new one before you accept.");
    await axeClean(page);
    await activate(page, button(panel, "Accept"), touch);
    await expect(panel.getByRole("status")).toHaveText("Sent to Huston Logic for a final look");
  });

  test("a look that finds a newer preview ready puts its commit behind Accept, so one press is enough", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    await page.clock.install();
    const runner = await start(page, context, browserName, 2, [{ state: "ready", previewUrl: PREVIEW, head: "one" }]);
    const view = await bigAsk(page, touch);
    await activate(page, button(view, "Build it for me"), touch);
    const panel = view.getByRole("group", { name: "Your build" });
    await expect(panel.getByRole("status")).toHaveText("Ready: open the preview");
    runner.script([{ state: "ready", previewUrl: PREVIEW, head: "two" }]);
    await page.clock.runFor(31_000);
    await expect(panel.getByRole("status")).toHaveText("Ready, and changed since the last preview. Open the new one before you accept.");
    await activate(page, button(panel, "Accept"), touch);
    await expect(panel.getByRole("status")).toHaveText("Sent to Huston Logic for a final look");
  });

  test("after builds that couldn't finish, the offer says how many can still be started", async ({ page, context, browserName }, testInfo) => {
    test.setTimeout(60_000);
    const touch = touchOf(testInfo);
    await start(page, context, browserName, 2, [{ state: "failed" }]);
    for (let i = 0; i < 3; i += 1) {
      const view = await bigAsk(page, touch);
      await expect(view.getByText("This uses 1 of your 2 this month and takes about 40 minutes.")).toBeVisible();
      await activate(page, button(view, "Build it for me"), touch);
      const panel = view.getByRole("group", { name: "Your build" });
      await expect(panel.getByRole("status")).toHaveText("Couldn't finish. Nothing changed and it wasn't counted.");
      await activate(page, button(panel, "Done"), touch);
      await activate(page, button(view, "Close"), touch);
    }
    const view = await bigAsk(page, touch);
    await expect(button(view, "Build it for me")).toHaveAccessibleDescription("This is the last build you can start this month, because some couldn't finish. It takes about 40 minutes.");
  });

  test("looks every 30 seconds while it is open, not at all once closed; one build at a time, and a build that fails says so", async ({ page, context, browserName }, testInfo) => {
    test.setTimeout(60_000);
    const touch = touchOf(testInfo);
    await page.clock.install();
    const runner = await start(page, context, browserName, 1, [{ state: "building" }]);
    const looks = (): number => runner.calls.filter((call) => call.startsWith("status:")).length;
    const view = await bigAsk(page, touch);
    await expect(view.getByText("This uses your 1 build this month and takes about 40 minutes.")).toBeVisible();
    await activate(page, button(view, "Build it for me"), touch);
    const panel = view.getByRole("group", { name: "Your build" });
    await expect(panel.getByRole("status")).toHaveText("Building");
    await expect.poll(looks).toBe(1);
    await page.clock.runFor(31_000);
    await expect.poll(looks).toBe(2);
    await activate(page, button(view, "Close"), touch);
    await page.clock.runFor(120_000);
    expect(looks()).toBe(2);
    // With a build going, a second is not offered.
    await bigAsk(page, touch);
    await expect(button(view, "Build it for me")).toHaveAttribute("aria-disabled", "true");
    await expect(view.getByText("You already have a build. Accept or drop it first.")).toBeVisible();
    await activate(page, button(view, "Close"), touch);
    runner.script([{ state: "failed" }]);
    await activate(page, barLine(page), touch);
    await expect(panel.getByRole("status")).toHaveText("Couldn't finish. Nothing changed and it wasn't counted.");
    await axeClean(page);
    await activate(page, button(panel, "Done"), touch);
    await activate(page, button(view, "Close"), touch);
    await expect(barLine(page)).toHaveCount(0);
  });

  for (const there of [true, false]) {
    test(`a full list: nothing moves under the finger when the answer comes that a build ${there ? "could" : "could not"} start`, async ({ page, browserName }, testInfo) => {
      const touch = touchOf(testInfo);
      const { mockRunner } = (await import(RUNNER_PATH)) as { mockRunner(options?: { script?: unknown[] }): Runner };
      const runner = mockRunner({});
      runner.setup.there = there;
      await page.setViewportSize(touch ? { width: 390, height: 844 } : { width: 1280, height: 800 });
      await openOwnerDemo(page, browserName, ["highlights", "faq"], { ai: { bigAsks: { perMonth: 2 } }, bigRunner: runner } as Parameters<typeof openOwnerDemo>[3]);
      const part = page.locator('[data-block="highlights"]');
      await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
      const items = await part.getByRole("button", { name: /: options$/ }).count();
      // Copies until nothing holds more.
      for (let n = 0; n < 6 && (await part.getByRole("button", { name: /^Need more / }).count()) === 0; n += 1) {
        await activate(page, part.getByRole("button", { name: /: options$/ }).first(), touch);
        await activate(page, sheet(page).getByRole("button", { name: "Duplicate", exact: true }), touch);
        await expect(part.getByRole("button", { name: /: options$/ })).toHaveCount(items + n + 1);
        // The page slides to the copy; a finger waits until it is still.
        await expect.poll(async () => { const y = await page.evaluate(() => window.scrollY); await page.waitForTimeout(150); return (await page.evaluate(() => window.scrollY)) - y; }).toBe(0);
      }
      const held = await holdBack(page, "**/owner/edit/ask/offer");
      await activate(page, part.getByRole("button", { name: /^Need more / }), touch);
      const full = sheet(page, "Room for more");
      const person = button(full, "Send to a person");
      await expect(person).toBeVisible();
      // The sheet has stopped moving.
      await expect.poll(async () => { const a = (await full.boundingBox())!.y; await page.waitForTimeout(120); return (await full.boundingBox())!.y - a; }).toBe(0);
      const at = async (): Promise<number[]> => [(await full.boundingBox())!.y, (await button(full, "Duplicate this part").boundingBox())!.y, (await person.boundingBox())!.y];
      const before = await at();
      await expect(button(full, "Build it for me")).toHaveCount(0);
      if (there) await axeClean(page);
      const heard = page.waitForResponse("**/owner/edit/ask/offer");
      held.letGo();
      await heard;
      await expect(button(full, "Build it for me")).toHaveCount(there ? 1 : 0);
      await page.waitForTimeout(400);
      expect(await at()).toEqual(before);
      if (there) {
        const build = button(full, "Build it for me");
        expect((await build.boundingBox())!.y).toBeGreaterThan((await person.boundingBox())!.y);
        await build.scrollIntoViewIfNeeded();
        await expect(build).toBeInViewport({ ratio: 1 });
      }
      await axeClean(page);
    });
  }
});
