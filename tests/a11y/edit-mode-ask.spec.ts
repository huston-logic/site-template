import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, assets, axeClean, headline, HEADLINE_LABEL, isTouch, ownerSession, sheet, openAsk, fromChanges } from "./edit-sheet-support";

// The ask box in a real browser (docs/superpowers/specs/2026-12-10-edit-mode-build-2-design.md, A12), as the sheet shows it since
// build 12: tap (or Enter on) the words, then Ask under them. The built site, every /owner/** request answered by
// the real Worker route code over the editor's fakes, with a scripted fake AI. The fake answers by keyword: "shorter" changes the
// headline, "away" changes two fields, "which" asks a question back (its answer changes the headline), "new page" or "add a
// section" needs Huston Logic, "break" is unusable.
type RigAi = { monthlyCredits?: number; dailyCredits?: number };

async function start(page: Page, context: Parameters<typeof ownerSession>[1], browserName: string, ai: RigAi = {}): Promise<Locator> {
  await ownerSession(page, context, browserName, undefined, { ai, assets });
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No changes yet")).toBeVisible();
  return bar;
}

/** The ask view of the sheet, opened from the headline: tap or Enter on it, then Ask under the words. */
async function openAskView(page: Page, touch: boolean): Promise<Locator> {
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  const view = sheet(page);
  return view;
}

/** Opens the view if it is not open, types the words and presses Send. */
async function ask(page: Page, words: string, touch: boolean, label = "Ask for a change"): Promise<Locator> {
  const view = sheet(page);
  if (!(await view.isVisible())) await openAskView(page, touch);
  await view.getByLabel(label).fill(words);
  await activate(page, view.getByRole("button", { name: "Ask AI", exact: true }), touch);
  return view;
}

/** The credits the Worker says are left, read the way the editor reads them (the state answer). */
const creditsOf = (page: Page): Promise<{ left: number; dailyLeft: number }> =>
  page.evaluate(async () => ((await (await fetch("/owner/edit/state?path=%2F")).json()) as { ask: { credits: { left: number; dailyLeft: number } } }).ask.credits);

test("the ask view in the sheet is accessible, and the keyboard alone can open, close and return", async ({ page, context, browserName }) => {
  const bar = await start(page, context, browserName);
  // The bar no longer has an Ask button or a credits line: asking is in the sheet.
  await expect(bar.getByRole("button", { name: "Ask", exact: true })).toHaveCount(0);
  expect((await creditsOf(page)).left).toBeGreaterThan(0);
  await axeClean(page);

  await headline(page).focus();
  await page.keyboard.press("Enter");
  // The words are ready to type; Ask is one of the buttons that go with them.
  const askButton = page.getByRole("button", { name: "Ask", exact: true });
  await askButton.focus();
  await page.keyboard.press("Enter");
  const view = sheet(page);
  await expect(view).toBeVisible();
  await expect(view.getByText(`About this ${HEADLINE_LABEL.toLowerCase()}`)).toBeVisible();
  await view.getByLabel("Ask for a change").focus();
  await expect(view.getByRole("button", { name: "Speak your ask", exact: true })).toBeVisible();
  await expect(view.locator("#hl-line-status")).toHaveAttribute("role", "status");
  await axeClean(page);

  await page.keyboard.type("make the headline shorter");
  await page.keyboard.press("Escape");
  await expect(view).toBeHidden();
  await expect(headline(page)).toBeFocused();
  // The sheet's own clean-up follows the dialog's close event; it has finished when the tapped thing is no longer marked.
  await expect(headline(page)).not.toHaveAttribute("data-hl-target", /.*/);

  // Reopening starts clean, and Send and Close are reachable by keyboard.
  await page.keyboard.press("Enter");
  await askButton.focus();
  await page.keyboard.press("Enter");
  await expect(view.getByLabel("Ask for a change")).toHaveValue("");
  await view.getByLabel("Ask for a change").focus();
  await page.keyboard.press("Tab");
  await expect(view.getByRole("button", { name: "Speak your ask", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(view.getByRole("button", { name: "Ask AI", exact: true })).toBeFocused();
  await view.getByRole("button", { name: "Close", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(view).toBeHidden();
  await expect(headline(page)).toBeFocused();
});

test("the bar and the ask view fit a 390 wide phone", async ({ page, context, browserName }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const bar = await start(page, context, browserName);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const barBox = (await bar.boundingBox())!;
  expect(barBox.x).toBeGreaterThanOrEqual(0);
  expect(barBox.x + barBox.width).toBeLessThanOrEqual(390);

  const view = await openAskView(page, isTouch(testInfo));
  const box = (await view.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  for (const control of [view.getByRole("button", { name: "Ask AI", exact: true }), view.getByRole("button", { name: "Close", exact: true }), view.getByRole("button", { name: "Back", exact: true })]) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await axeClean(page);
});

test("a change comes back as a draft on the page, and Drop last ask puts the original back", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const bar = await start(page, context, browserName);
  const original = await headline(page).innerText();
  const view = await ask(page, "make the headline shorter", touch);
  await expect(view).toBeHidden();
  await expect(headline(page)).toHaveText("A shorter headline");
  await expect(headline(page)).toHaveAttribute("data-hl-changed", "draft");
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await expect(headline(page)).toBeFocused();
  await expect(bar.getByText(`Changed: ${HEADLINE_LABEL.toLowerCase()} on Home, not yet published.`)).toBeAttached();
  await axeClean(page);

  await fromChanges(page, "Drop last ask", touch);
  await expect(headline(page)).toHaveText(original);
  await expect(bar.getByText("No changes yet")).toBeVisible();
  await expect(bar.getByRole("button", { name: "Drop last ask" })).toBeHidden();
  await expect(bar.getByRole("button", { name: "Quick changes", exact: true })).toBeFocused();
  await axeClean(page);
});

test("an ask that changes two fields says so", async ({ page, context, browserName }, testInfo) => {
  const bar = await start(page, context, browserName);
  await ask(page, "say I am away over Christmas", isTouch(testInfo));
  await expect(headline(page)).toHaveText("Closed December 24 and 25");
  await expect(page.getByText("We reopen on the 26th.")).toBeVisible();
  await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
  await expect(bar.getByText(/^Changed: [^.]+ and [^.]+ on Home, not yet published\.$/)).toBeAttached();
});

test("a question back keeps the view open and the answer finishes the job", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const bar = await start(page, context, browserName);
  const view = await ask(page, "which days should it say?", touch);
  await expect(view.getByRole("status")).toContainText("Which days are you closed?");
  await expect(view.getByLabel("Your answer")).toBeFocused();
  await expect(view.getByLabel("Your answer")).toHaveValue("");
  await expect(view.getByLabel("Your answer")).toHaveAccessibleDescription(/Which days are you closed\?/);
  await axeClean(page);

  await view.getByLabel("Your answer").fill("Christmas Eve and Christmas Day");
  await activate(page, view.getByRole("button", { name: "Ask AI", exact: true }), touch);
  await expect(view).toBeHidden();
  await expect(headline(page)).toHaveText("Closed on the days you named");
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
});

test("something Edit mode cannot do can be sent to Huston Logic", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName);
  const view = await ask(page, "add a section about our team", touch);
  const status = view.locator("#hl-ask-status");
  await expect(status).toContainText("That needs something Edit mode can't do yet.");
  await expect(status).toContainText("Adding a section is not something Edit mode can do yet.");
  const sendUs = view.getByRole("button", { name: "Send to a person" });
  await expect(sendUs).toBeVisible();
  // Never two ways to a person on one screen (build 13, F3): the ask's button and this one, each with its line.
  await expect(view.getByRole("button", { name: /person|Huston Logic/ })).toHaveCount(1);
  await expect(view.getByText("The AI changes your draft. Nothing is live until you publish.")).toBeVisible();
  await expect(view.getByText("Goes to Grant at Huston Logic. He replies by email within two business days.").filter({ visible: true })).toBeVisible();
  // Focus lands on the button that acts on the reason, which describes it, and the button sits right under the reason.
  await expect(sendUs).toBeFocused();
  await expect(sendUs).toHaveAccessibleDescription(/not something Edit mode can do yet/);
  const under = await sendUs.evaluate((node) => node.parentElement?.previousElementSibling?.id === "hl-ask-status");
  expect(under).toBe(true);
  await axeClean(page);

  await activate(page, sendUs, touch);
  const person = sheet(page, "Send to a person");
  await expect(person.getByLabel("What do you need? Say it in your own words.")).toHaveValue("add a section about our team");
  await activate(page, person.getByRole("button", { name: "Send to a person", exact: true }), touch);
  await expect(person.getByRole("status")).toContainText("Sent to Huston Logic. Grant replies within two business days.");
  await expect(person.getByRole("status")).toBeFocused();
  await expect(person.getByRole("button", { name: "Send to a person", exact: true })).toHaveCount(0);
  await axeClean(page);
});

test("an answer that cannot be used keeps the words so they can be changed", async ({ page, context, browserName }, testInfo) => {
  const bar = await start(page, context, browserName);
  const view = await ask(page, "break this please", isTouch(testInfo));
  await expect(view.locator("#hl-ask-status")).not.toBeEmpty();
  await expect(view.getByLabel("Ask for a change")).toHaveValue("break this please");
  await expect(view.getByRole("button", { name: "Ask AI", exact: true })).toBeEnabled();
  await expect(bar.getByText("No changes yet")).toBeVisible();
  await axeClean(page);
});

test("out of credits: the sheet says when asks are back and offers no ask or suggestion", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const bar = await start(page, context, browserName, { monthlyCredits: 1 });
  await ask(page, "make the headline shorter", touch);
  await expect(headline(page)).toHaveText("A shorter headline");
  expect((await creditsOf(page)).left).toBe(0);

  // Typing is free, so the tap still types at once; only Ask says when asks are back.
  const dlg = await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  await expect(dlg.getByText(/^Asks are back /)).toBeVisible();
  // No suggestions and no ask: the line says the same when it is sent (free commands still work there).
  await expect(dlg.getByRole("group", { name: /^Or pick one/ })).toHaveCount(0);
  await dlg.getByLabel("Ask for a change").fill("make the headline shorter again");
  await activate(page, dlg.getByRole("button", { name: "Ask AI", exact: true }), touch);
  await expect(dlg.locator("#hl-line-status")).toHaveText(/^Asks are back /);
  await expect(sheet(page, "Ask")).toBeVisible();
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await axeClean(page);
});

test("credits used up while the view is open: the Worker's answer is shown and Send turns off", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, { monthlyCredits: 1 });
  // The view is opened while one ask is left; the ask is then used elsewhere, so the next Send is the one that finds out.
  const view = await openAskView(page, touch);
  const used = await page.evaluate(async () => (await (await fetch("/owner/edit/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ page: "/", block: null, ask: "make the headline shorter", answering: false }) })).json()) as { ok: boolean });
  expect(used.ok).toBe(true);

  await view.getByLabel("Ask for a change").fill("make the headline shorter again");
  await activate(page, view.getByRole("button", { name: "Ask AI", exact: true }), touch);
  await expect(view.locator("#hl-ask-status")).not.toBeEmpty();
  await expect(view.getByRole("button", { name: "Ask AI", exact: true })).toHaveAttribute("aria-disabled", "true");
  await expect(view.getByRole("button", { name: "Ask AI", exact: true })).toHaveAccessibleDescription(/used up/);
  await expect(view.getByLabel("Ask for a change")).toHaveValue("make the headline shorter again");
  await axeClean(page);
});
