import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, askAbout, askBox, assets, axeClean, chat, editorHost, fromChanges, headline, HEADLINE_LABEL, isTouch, newestTurn, ownerSession, say, seeChat, sheet } from "./edit-sheet-support";

// The ask box in a real browser (docs/superpowers/specs/2026-12-10-edit-mode-build-2-design.md, A12): tap the words
// (or not) and type in the one box. The built site, every /owner/** request answered by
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

/** Taps the headline and asks about it. */
const ask = (page: Page, words: string, touch: boolean): Promise<void> => askAbout(page, headline(page), touch, words, HEADLINE_LABEL);
const send = (page: Page): Locator => editorHost(page).getByRole("button", { name: "Send", exact: true });

/** On a phone the conversation closed when the change landed; beside a desktop's page it stays. */
async function seeChatOf(page: Page, touch: boolean): Promise<void> {
  if (!(await chat(page).isVisible())) await seeChat(page, touch);
}
/** The credits the Worker says are left, read the way the editor reads them (the state answer). */
const creditsOf = (page: Page): Promise<{ left: number; dailyLeft: number }> =>
  page.evaluate(async () => ((await (await fetch("/owner/edit/state?path=%2F")).json()) as { ask: { credits: { left: number; dailyLeft: number } } }).ask.credits);

test("the box and the conversation are accessible, and the keyboard alone can ask, close and come back", async ({ page, context, browserName }) => {
  await start(page, context, browserName);
  expect((await creditsOf(page)).left).toBeGreaterThan(0);
  await expect(askBox(page)).toHaveAccessibleName("Ask for a change");
  await expect(editorHost(page).locator("#hl-line-status")).toHaveAttribute("aria-live", "polite");
  await axeClean(page);

  // The parts of the box follow each other: the photo, the words, the microphone, Send.
  await editorHost(page).getByRole("button", { name: "Add photo", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(askBox(page)).toBeFocused();
  await page.keyboard.type("which days should it say?");
  await page.keyboard.press("Tab");
  await expect(editorHost(page).getByRole("button", { name: "Microphone", exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(send(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(newestTurn(page).getByText("Which days are you closed?")).toBeVisible();
  await axeClean(page);

  // Closed, the question waits over the bar, and the way back to it is a button.
  await page.keyboard.press("Escape");
  await expect(chat(page)).toBeHidden();
  // While the conversation closes the bar's own See chat shows for a moment, until the line over the bar has it: the line's is the one meant.
  const see = editorHost(page).locator(".chatline").getByRole("button", { name: "See chat", exact: true });
  await see.focus();
  await expect(see).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(newestTurn(page).getByText("Which days are you closed?")).toBeVisible();
  await expect(askBox(page)).toHaveAccessibleName("Your answer");
});

test("the bar and the conversation fit a 390 wide phone", async ({ page, context, browserName }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const bar = await start(page, context, browserName);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const inside = async (thing: Locator): Promise<void> => {
    const box = (await thing.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  };
  await inside(bar);
  await say(page, "which days should it say?", isTouch(testInfo));
  await expect(newestTurn(page).getByText("Which days are you closed?")).toBeVisible();
  await inside(chat(page));
  for (const name of ["Add photo", "Microphone", "Send", "Close", "Start over"]) {
    const control = chat(page).getByRole("button", { name, exact: true });
    await inside(control);
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await axeClean(page);
});

test("a change comes back as a draft on the page, and Take back the AI's last change puts the original back", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const bar = await start(page, context, browserName);
  const original = await headline(page).innerText();
  await ask(page, "make the headline shorter", touch);
  await expect(headline(page)).toHaveText("A shorter headline");
  await expect(headline(page)).toHaveAttribute("data-hl-changed", "draft");
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await axeClean(page);
  // The conversation has it too, with its own Undo.
  await seeChatOf(page, touch);
  await expect(newestTurn(page)).toContainText(`Changed: ${HEADLINE_LABEL} on Home is now “A shorter headline”, not yet published.`);
  await expect(newestTurn(page).getByRole("button", { name: "Undo", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");

  await fromChanges(page, "Take back the AI's last change", touch);
  await expect(headline(page)).toHaveText(original);
  await expect(bar.getByText("No changes yet")).toBeVisible();
  await expect(bar.getByRole("button", { name: "Take back the AI's last change" })).toBeHidden();
  await expect(bar.getByRole("button", { name: "Quick changes", exact: true })).toBeFocused();
  await axeClean(page);
});

test("an ask that changes two fields says so", async ({ page, context, browserName }, testInfo) => {
  const bar = await start(page, context, browserName);
  const touch = isTouch(testInfo);
  await ask(page, "say I am away over Christmas", touch);
  await expect(headline(page)).toHaveText("Closed December 24 and 25");
  await expect(page.getByText("We reopen on the 26th.", { exact: true })).toBeVisible();
  await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
  await seeChatOf(page, touch);
  await expect(newestTurn(page).getByText(/^Changed: [^.]+ and [^.]+ on Home, not yet published\.$/)).toBeVisible();
  await expect(newestTurn(page).getByRole("listitem")).toHaveText([`${HEADLINE_LABEL} on Home is now “Closed December 24 and 25”`, "Paragraph on Home is now “We reopen on the 26th.”"]);
});

test("a question back keeps the conversation open, and the answer finishes the job", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const bar = await start(page, context, browserName);
  await ask(page, "which days should it say?", touch);
  // The question's own heading is read first (build 13): its answers are chips under it, and the box still takes a typed one.
  const turn = newestTurn(page);
  await expect(turn.locator("#hl-ask-question")).toHaveText("Which days are you closed?");
  await expect(turn.locator("#hl-ask-question")).toBeFocused();
  await expect(turn.getByRole("group", { name: "Which days are you closed?" }).getByRole("button")).toHaveCount(2);
  await expect(askBox(page)).toHaveAccessibleName("Your answer");
  await expect(askBox(page)).toHaveValue("");
  await axeClean(page);

  await say(page, "Christmas Eve and Christmas Day", touch);
  await expect(headline(page)).toHaveText("Closed on the days you named");
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
});

test("something Edit mode cannot do can be sent to Huston Logic", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName);
  await ask(page, "let people book online", touch);
  const view = chat(page);
  const head = view.locator(".sayhead");
  await expect(head).toHaveText("I couldn't do 1 part:");
  await expect(head).toBeFocused();
  await expect(view.getByText("Booking online needs to be set up by a person.")).toBeVisible();
  const sendUs = view.getByRole("button", { name: "Send to a person" });
  await expect(sendUs).toBeVisible();
  // Never two ways to a person on one screen (build 13, F3): this one, with its line.
  await expect(view.getByRole("button", { name: /person|Huston Logic/ })).toHaveCount(1);
  await expect(sendUs).toHaveAccessibleDescription("Goes to Grant at Huston Logic. He replies by email within two business days.");
  await axeClean(page);

  await activate(page, sendUs, touch);
  const person = sheet(page, "Send to a person");
  await expect(person.getByLabel("What do you need? Say it in your own words.")).toHaveValue("let people book online");
  await activate(page, person.getByRole("button", { name: "Send to a person", exact: true }), touch);
  const sentLine = person.getByRole("status").filter({ hasText: "Sent to Huston Logic. Grant replies within two business days." });
  await expect(sentLine).toBeVisible();
  await expect(sentLine).toBeFocused();
  await expect(person.getByRole("button", { name: "Send to a person", exact: true })).toHaveCount(0);
  await axeClean(page);
});

test("an answer that cannot be used says so, and Change my ask puts the words back in the box", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const bar = await start(page, context, browserName);
  await ask(page, "break this please", touch);
  await expect(newestTurn(page).getByRole("button", { name: "Try again", exact: true })).toBeVisible();
  await expect(askBox(page)).toHaveValue("");
  await activate(page, newestTurn(page).getByRole("button", { name: "Change my ask", exact: true }), touch);
  await expect(askBox(page)).toHaveValue("break this please");
  await expect(askBox(page)).toBeFocused();
  await expect(send(page)).toBeEnabled();
  await expect(bar.getByText("No changes yet")).toBeAttached();
  await axeClean(page);
});

test("out of credits: the box says when asks are back and keeps the words, and More offers no suggestion", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, { monthlyCredits: 1 });
  await ask(page, "make the headline shorter", touch);
  await expect(headline(page)).toHaveText("A shorter headline");
  await expect.poll(async () => (await creditsOf(page)).left).toBe(0);
  await expect(editorHost(page).getByRole("group", { name: /^Have the AI write it/ })).toHaveCount(0);

  // Plain commands still work without one, so the box stays; an ask says when they are back, and nothing typed is lost.
  await say(page, "make the headline shorter again", touch);
  await expect(editorHost(page).locator("#hl-line-status")).toHaveText(/^Asks are back /);
  await expect(askBox(page)).toHaveValue("make the headline shorter again");
  await axeClean(page);
});

test("credits used up elsewhere: the Worker's answer is the reply, and the words can be put back", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, { monthlyCredits: 1 });
  // The page was read while one ask was left; it is used in another window, so this Send is the one that finds out.
  const used = await page.evaluate(async () => (await (await fetch("/owner/edit/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ page: "/", block: null, ask: "make the headline shorter", answering: false }) })).json()) as { ok: boolean });
  expect(used.ok).toBe(true);
  await say(page, "make the headline shorter again", touch);
  await expect(newestTurn(page)).toContainText("That didn't go through.");
  await expect(newestTurn(page)).toContainText(/used up|used all/);
  await activate(page, newestTurn(page).getByRole("button", { name: "Change my ask", exact: true }), touch);
  await expect(askBox(page)).toHaveValue("make the headline shorter again");
  await axeClean(page);
});
