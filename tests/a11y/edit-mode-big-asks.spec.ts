import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, assets, axeClean, headline, HEADLINE_LABEL, openScreen, openSheet, ownerSession, sheet } from "./edit-sheet-support";

// Big builds (design 2026-12-13-edit-mode-big-asks-design.md, B9), off by default, in a real browser at 390 wide, signed in as the owner.
// The Worker runs with the rig's scripted fake AI ("calculator" is a big ask) and a mock build runner: no real build exists yet.
type Runner = {
  calls: string[];
  started: { ask: string }[];
  script(states: { state: string; previewUrl?: string }[]): void;
};
const RUNNER_PATH = "../../worker/editor/edit-mode/ask/big-build";
const PREVIEW = "https://preview.example.test/build-ask-1";

async function start(page: Page, context: Parameters<typeof ownerSession>[1], browserName: string, perMonth: number, script?: { state: string; previewUrl?: string }[], selfServe = false): Promise<Runner> {
  const { mockRunner } = (await import(RUNNER_PATH)) as { mockRunner(options?: { script?: unknown[] }): Runner };
  const runner = mockRunner(script ? { script } : {});
  await page.setViewportSize({ width: 390, height: 844 });
  await ownerSession(page, context, browserName, undefined, { ai: { bigAsks: { perMonth, selfServe } }, bigRunner: runner, assets });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No unpublished changes")).toBeVisible();
  return runner;
}

async function bigAsk(page: Page, touch: boolean): Promise<Locator> {
  const dlg = await openSheet(page, headline(page), touch, HEADLINE_LABEL);
  const text = await openScreen(page, dlg, "Text", touch);
  await activate(page, text.getByRole("button", { name: "Rewrite it for me", exact: true }), touch);
  const view = sheet(page, "Something else");
  await expect(view).toBeVisible();
  await view.getByLabel("What would you like to change?").fill("add a calculator that works out my prices");
  await activate(page, view.getByRole("button", { name: "Send", exact: true }), touch);
  await expect(view.getByText("This needs Huston Logic to build.")).toBeVisible();
  return view;
}

const touchOf = (testInfo: { project: { name: string } }): boolean => testInfo.project.name !== "desktop";
const SLOW = { timeout: 15_000 };

test.describe("big builds, signed in, at 390 wide", () => {
  test("off: the big say-back only offers Send this to Huston Logic", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    const runner = await start(page, context, browserName, 0);
    const view = await bigAsk(page, touch);
    await expect(view.getByRole("button", { name: "Build a preview" })).toHaveCount(0);
    await expect(view.getByText(/big builds this month/)).toHaveCount(0);
    await expect(view.getByRole("button", { name: "Send this to Huston Logic" })).toHaveCount(1);
    expect(runner.calls).toEqual([]);
  });

  test("on: the allowance, the progress lines, the preview link, then Accept", async ({ page, context, browserName }, testInfo) => {
    test.setTimeout(60_000);
    const touch = touchOf(testInfo);
    const runner = await start(page, context, browserName, 2);
    const view = await bigAsk(page, touch);
    await expect(view.getByText("This uses 1 of your 2 big builds this month. You have 2 left.")).toBeVisible();
    await expect(view.getByRole("button", { name: "Send this to Huston Logic" })).toHaveCount(1);
    for (const name of ["Build a preview", "Send this to Huston Logic", "Change my ask"]) expect((await view.getByRole("button", { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await view.boundingBox())!.height).toBeLessThanOrEqual(844 * 0.7);
    await axeClean(page);

    await activate(page, view.getByRole("button", { name: "Build a preview", exact: true }), touch);
    const live = view.getByRole("status");
    await expect(live).toHaveText("Queued");
    await expect(live).toHaveText("Building", SLOW);
    await expect(live).toHaveText("Checks running", SLOW);
    const link = view.getByRole("link", { name: /Open the preview/ });
    await expect(link).toBeVisible(SLOW);
    await expect(link).toHaveAttribute("href", PREVIEW);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await expect(view.locator(".sayhead")).toBeFocused();
    await expect(view.locator(".sayhead")).toHaveText("Ready: open the preview");
    await expect(view.getByRole("button", { name: "Accept", exact: true })).toBeVisible();
    await expect(view.getByRole("button", { name: "Drop", exact: true })).toBeVisible();
    for (const name of ["Accept", "Drop"]) expect((await view.getByRole("button", { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await axeClean(page);

    await activate(page, view.getByRole("button", { name: "Accept", exact: true }), touch);
    await expect(view.getByRole("status")).toHaveText("Sent to Huston Logic for a final look");
    await axeClean(page);
    expect(runner.calls.some((call) => call.startsWith("accept:"))).toBe(true);
    expect(runner.started[0]?.ask).toBe("add a calculator that works out my prices");
    await activate(page, view.getByRole("button", { name: "Done", exact: true }), touch);
    await expect(view.getByRole("button", { name: "Send", exact: true })).toBeVisible();
  });

  test("selfServe on: Accept says it goes live once every check passes", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    await start(page, context, browserName, 1, [{ state: "ready", previewUrl: PREVIEW }], true);
    const view = await bigAsk(page, touch);
    await expect(view.getByText("This uses 1 of your 1 big builds this month. You have 1 left.")).toBeVisible();
    await activate(page, view.getByRole("button", { name: "Build a preview", exact: true }), touch);
    await expect(view.getByRole("button", { name: "Accept", exact: true })).toBeVisible(SLOW);
    await activate(page, view.getByRole("button", { name: "Accept", exact: true }), touch);
    await expect(view.getByRole("status")).toHaveText("Will go live once every check passes");
  });

  test("Drop says nothing changed on the site", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    const original = await (async () => { await start(page, context, browserName, 2, [{ state: "ready", previewUrl: PREVIEW }]); return headline(page).innerText(); })();
    const view = await bigAsk(page, touch);
    await activate(page, view.getByRole("button", { name: "Build a preview", exact: true }), touch);
    await expect(view.getByRole("button", { name: "Drop", exact: true })).toBeVisible(SLOW);
    await activate(page, view.getByRole("button", { name: "Drop", exact: true }), touch);
    await expect(view.getByRole("status")).toHaveText("Dropped. Nothing changed on your site.");
    await expect(headline(page)).toHaveText(original);
  });

  test("a build that cannot finish says so and the owner can ask again", async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    await start(page, context, browserName, 1, [{ state: "failed" }]);
    const view = await bigAsk(page, touch);
    await activate(page, view.getByRole("button", { name: "Build a preview", exact: true }), touch);
    await expect(view.getByRole("status")).toHaveText("Couldn't finish: nothing was changed", SLOW);
    await expect(view.getByRole("link", { name: /Open the preview/ })).toHaveCount(0);
    await axeClean(page);
    await activate(page, view.getByRole("button", { name: "Done", exact: true }), touch);
    await expect(view.getByRole("button", { name: "Send", exact: true })).toBeVisible();
  });

  test("with no big builds left the say-back says when they renew and Build a preview stays described and aria-disabled", async ({ page, context, browserName }, testInfo) => {
    test.setTimeout(60_000);
    const touch = touchOf(testInfo);
    await start(page, context, browserName, 1, [{ state: "ready", previewUrl: PREVIEW }]);
    const view = await bigAsk(page, touch);
    await activate(page, view.getByRole("button", { name: "Build a preview", exact: true }), touch);
    await activate(page, view.getByRole("button", { name: "Drop", exact: true }), touch);
    await activate(page, view.getByRole("button", { name: "Done", exact: true }), touch);
    await view.getByLabel("What would you like to change?").fill("add a calculator that works out my prices");
    await activate(page, view.getByRole("button", { name: "Send", exact: true }), touch);
    await expect(view.getByText(/^You have used all 1 big builds this month\. They renew on [A-Z][a-z]+ 1\.$/)).toBeVisible(SLOW);
    const build = view.getByRole("button", { name: "Build a preview", exact: true });
    await expect(build).toHaveAttribute("aria-disabled", "true");
    await expect(build).toHaveAttribute("aria-describedby", "hl-big-uses");
    await axeClean(page);
  });
});
