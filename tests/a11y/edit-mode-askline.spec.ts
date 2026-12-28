import { expect, test, type Locator, type Page } from "@playwright/test";
import { ABOVE_LAST, activate, assets, axeClean, changeWords, headline, HEADLINE_LABEL, isTouch, openSheet, order, ownerSession, SECOND_LINKED, SECOND_TEXT, sheet, tile, type OwnerRig, openAsk, startWords } from "./edit-sheet-support";

// Ask from anywhere (Edit mode, build 11): one line, on the Ask screen of whatever was tapped (build 12), signed in as the owner, at 390 wide on a
// phone and at 1280 on a desktop. The built site, every /owner/** request answered by the real Worker routes over the editor's fakes,
// with the rig's scripted fake AI ("shorter" changes the headline, "make over" is a medium ask that is said back first).
type Anthropic = { messages: { content: string }[]; system: { text: string }[] };

async function start(page: Page, context: Parameters<typeof ownerSession>[1], browserName: string, touch: boolean): Promise<{ bar: Locator; rig: OwnerRig & { requests: Anthropic[] } }> {
  if (touch) await page.setViewportSize({ width: 390, height: 844 });
  const rig = (await ownerSession(page, context, browserName, undefined, { ai: {}, assets })) as OwnerRig & { requests: Anthropic[] };
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No changes yet")).toBeVisible();
  return { bar, rig };
}

const credits = (page: Page): Promise<{ left: number; dailyLeft: number }> =>
  page.evaluate(async () => ((await (await fetch("/owner/edit/state?path=%2F")).json()) as { ask: { credits: { left: number; dailyLeft: number } } }).ask.credits);

/** The ask line: its box, its Send, its microphone and its chip, inside whatever the sheet is showing. */
const line = (page: Page) => {
  const dlg = sheet(page);
  return {
    box: dlg.getByRole("textbox", { name: "Ask for a change" }),
    send: dlg.getByRole("button", { name: "Ask AI", exact: true }),
    mic: dlg.getByRole("button", { name: "Speak your ask", exact: true }),
    clear: dlg.getByRole("button", { name: "Ask about the whole page instead", exact: true }),
    status: dlg.locator("#hl-line-status"),
  };
};

test("the line is on the Ask screen only, with the right words and sizes", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch);
  const dlg = await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  const l = line(page);
  await expect(l.box).toBeVisible();
  await expect(l.box).toHaveAttribute("placeholder", "Ask for a change…");
  await expect(dlg.getByText("About this headline", { exact: true })).toBeVisible();
  // On a touch screen the box waits for a tap: the keyboard would cover the screen.
  if (touch) await expect(l.box).not.toBeFocused();
  else await expect(l.box).toBeFocused();
  for (const control of [l.mic, l.send, l.clear]) {
    const box = (await control.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  expect((await l.box.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect((await dlg.boundingBox())!.height).toBeLessThanOrEqual(touch ? 844 * 0.56 : 720);
  await axeClean(page);
  await page.keyboard.press("Escape");
  await expect(dlg).toBeHidden();

  // More and its screens never show it.
  const more = await openSheet(page, headline(page), touch, HEADLINE_LABEL);
  await expect(l.box).toHaveCount(0);
  for (const name of ["New", "Style"]) {
    await activate(page, tile(more, name), touch);
    await expect(sheet(page, name)).toBeVisible();
    await expect(l.box).toHaveCount(0);
    await expect(l.mic).toHaveCount(0);
    await activate(page, sheet(page, name).getByRole("button", { name: "Back", exact: true }), touch);
    await expect(sheet(page, "More")).toBeVisible();
  }
});

test("the chip says what was tapped, the clear button asks about the whole page instead, and a page tap starts there", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch);
  const dlg = await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  const l = line(page);
  await activate(page, l.clear, touch);
  await expect(dlg.getByText("About the whole page", { exact: true })).toBeVisible();
  await expect(l.clear).toHaveCount(0);
  await expect(l.box).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dlg).toBeHidden();

  // The section the second text sits in is named by its own word.
  const second = page.locator(SECOND_TEXT.selector).first();
  await openAsk(page, second, touch);
  await expect(sheet(page).getByText(/^About this /)).toBeVisible();
  await expect(l.clear).toBeVisible();
});

test("a tap, then an ask about it: the fake AI sees which field was tapped, and a cleared chip sends no field", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { bar, rig } = await start(page, context, browserName, touch);
  const posted: Record<string, unknown>[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/owner/edit/ask") posted.push(request.postDataJSON() as Record<string, unknown>);
  });
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  const l = line(page);
  await l.box.fill("make this shorter");
  await activate(page, l.send, touch);
  await expect(headline(page)).toHaveText("A shorter headline");
  await expect(bar.getByText(`Changed: ${HEADLINE_LABEL.toLowerCase()} on Home, not yet published.`)).toBeAttached();

  expect(posted).toHaveLength(1);
  expect(posted[0]).toMatchObject({ page: "/", block: 0, ask: "make this shorter", answering: false });
  expect(String(posted[0]!.tapped)).toMatch(/^\/blocks\/0\/content\//);
  const first = rig.requests[0]!;
  expect(first.messages[0]!.content).toContain('"tapped":true');
  expect(first.system[0]!.text).toContain('What is marked "tapped"');

  // The whole page instead: no block, no tapped field, nothing marked in the page data.
  const dlg = await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  await activate(page, line(page).clear, touch);
  await line(page).box.fill("make this shorter");
  await activate(page, line(page).send, touch);
  await expect(dlg).toBeHidden();
  await expect.poll(() => rig.requests.length).toBe(2);
  expect(posted).toHaveLength(2);
  expect(posted[1]).toMatchObject({ block: null });
  expect(posted[1]).not.toHaveProperty("tapped");
  expect(rig.requests[1]!.messages[0]!.content).not.toContain('"tapped"');
});

test("a small ask applies at once with the note, and Undo takes it back", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { bar } = await start(page, context, browserName, touch);
  const original = await headline(page).innerText();
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  await line(page).box.fill("make this shorter");
  if (touch) await line(page).send.tap();
  else await line(page).box.press("Enter");
  await expect(sheet(page)).toBeHidden();
  await expect(headline(page)).toHaveText("A shorter headline");
  await expect(bar.getByText(`Changed: ${HEADLINE_LABEL.toLowerCase()} on Home, not yet published.`)).toBeAttached();
  const undo = bar.getByRole("button", { name: `Undo: ${HEADLINE_LABEL.toLowerCase()} on Home`, exact: true });
  await expect(undo).toBeVisible();
  await activate(page, undo, touch);
  await expect(headline(page)).toHaveText(original);
  await axeClean(page);
});

test("a medium ask is said back first, the line waits read-only, and nothing changes until Build", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch);
  const original = await headline(page).innerText();
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  await line(page).box.fill("make over the home page");
  await activate(page, line(page).send, touch);
  const view = sheet(page);
  await expect(view.getByText("Here is what I think you want:")).toBeVisible();
  await expect(view.getByText("This uses 5 of your asks. Build it?")).toBeVisible();
  await expect(line(page).box).toHaveAttribute("readonly", "");
  await expect(line(page).status).toHaveText("Build, change or cancel this ask first.");
  await expect(headline(page)).toHaveText(original);
  await axeClean(page);
  await activate(page, view.getByRole("button", { name: "Cancel", exact: true }), touch);
  await expect(view).toBeHidden();
  await expect(headline(page)).toHaveText(original);
});

test("a free command costs nothing: undo, hide this and show it again call no AI and use no credit", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { bar, rig } = await start(page, context, browserName, touch);
  const original = await headline(page).innerText();
  await changeWords(page, headline(page), touch, "A headline I typed");
  await expect(headline(page)).toHaveText("A headline I typed");
  const before = await credits(page);

  // Undo, from the line: the typed words go back.
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  await line(page).box.fill("undo");
  await activate(page, line(page).send, touch);
  await expect(headline(page)).toHaveText(original);
  // The page may have changed under the chip, so the sheet closes and the bar says what was undone, then that it was free.
  await expect(sheet(page)).toBeHidden();
  await expect(bar.getByText(/^Undid: .*\. This was free\. It didn't use one of your asks\.$/)).toBeVisible();
  // With nothing left to undo it says why, still free.
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  await line(page).box.fill("undo");
  await activate(page, line(page).send, touch);
  await expect(line(page).status).toHaveText("There is nothing to undo.");
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();

  // Hide this: the tapped section goes, the sheet closes and the bar says it was free.
  const second = page.locator(SECOND_TEXT.selector).first();
  await openAsk(page, second, touch);
  await line(page).box.fill("Please hide this.");
  await activate(page, line(page).send, touch);
  await expect(sheet(page)).toBeHidden();
  await expect(bar.getByText(/^Hid the section: .+\. This was free\. It didn't use one of your asks\.$/)).toBeVisible();
  await expect(page.getByRole("group", { name: /^Hidden, not published: / })).toBeVisible();

  // Show it again, from a sheet opened on something else: the last thing hidden comes back.
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  // The chip is the headline, which is not hidden: it says so. With the chip cleared, the last thing hidden comes back.
  await line(page).box.fill("show it again");
  await activate(page, line(page).send, touch);
  await expect(line(page).status).toHaveText("This isn't hidden.");
  await activate(page, line(page).clear, touch);
  await line(page).box.fill("show it again");
  await activate(page, line(page).send, touch);
  await expect(sheet(page)).toBeHidden();
  await expect(bar.getByText(/^Showed the section: .+ again\. This was free\. It didn't use one of your asks\.$/)).toBeVisible();
  await expect(page.getByRole("group", { name: /^Hidden, not published: / })).toHaveCount(0);

  expect(await credits(page)).toEqual(before);
  expect(rig.requests).toHaveLength(0);
  await axeClean(page);
});

test("a command that does not apply to the whole page falls through to the ask box, and 'switch to' needs a page the site has", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { rig } = await start(page, context, browserName, touch);
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  await activate(page, line(page).clear, touch);
  await line(page).box.fill("hide this");
  await activate(page, line(page).send, touch);
  // No section is meant, so it was a plain ask (the fake AI has no answer for it).
  await expect.poll(() => rig.requests.length).toBe(1);
  expect(rig.requests[0]!.messages[0]!.content).toContain("<owner_ask>\"hide this\"</owner_ask>");
  // And a page the site does not have is not a command either: the same words go to the ask box.
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  await line(page).box.fill("switch to a page that is not there");
  await activate(page, line(page).send, touch);
  await expect.poll(() => rig.requests.length).toBe(2);
});

test("the line is not in the way while words are typed, and Ask always starts with it empty", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch);
  // On a touch screen the words are typed in a card fixed to the top; with a mouse they are typed in place. Either way the line is not in the way.
  const dlg = await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  await expect(line(page).box).toBeVisible();
  await line(page).box.fill("half an ask");
  await activate(page, dlg.getByRole("button", { name: "Back", exact: true }), touch);
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await startWords(page, headline(page), touch);
  await expect(line(page).box).toBeHidden();
  if (touch) {
    const card = page.getByRole("dialog").filter({ has: page.locator("[contenteditable]") });
    await expect(card).toBeVisible();
    await expect(card.getByRole("textbox", { name: "Ask for a change" })).toHaveCount(0);
    await card.getByRole("button", { name: "Cancel", exact: true }).tap();
    await expect(card).toBeHidden();
  } else {
    await page.keyboard.press("Escape");
  }
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  await expect(line(page).box).toBeVisible();
  await expect(line(page).box).toHaveValue("");
});

test("with no way to listen the microphone says to use the keyboard's, and a real result fills the box", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch);
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  await page.evaluate(() => {
    Object.defineProperty(window, "SpeechRecognition", { value: undefined, configurable: true });
    Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined, configurable: true });
  });
  await activate(page, line(page).mic, touch);
  await expect(line(page).status).toHaveText("Use the microphone key on your keyboard to speak.");
  await expect(line(page).box).toBeFocused();

  // A recognizer that hears something: the words land in the box, the button shows it is listening, and nothing is sent.
  await page.evaluate(() => {
    class Fake {
      lang = "";
      interimResults = false;
      continuous = false;
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      start(): void {
        window.setTimeout(() => this.onresult?.({ results: [[{ transcript: "make this shorter" }]] }), 30);
      }
      stop(): void {
        this.onend?.();
      }
      abort(): void {}
    }
    Object.defineProperty(window, "SpeechRecognition", { value: Fake, configurable: true });
  });
  await line(page).box.fill("");
  await activate(page, line(page).mic, touch);
  await expect(line(page).mic).toHaveAttribute("aria-pressed", "true");
  await expect(line(page).box).toHaveValue("make this shorter");
  await activate(page, line(page).mic, touch);
  await expect(line(page).mic).toHaveAttribute("aria-pressed", "false");
  await expect(headline(page)).not.toHaveText("A shorter headline");
});

test("Move this down from the line says why when the section cannot move (the closing section stays last), and costs nothing", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { rig } = await start(page, context, browserName, touch);
  const before = await order(page);
  await openAsk(page, page.locator(ABOVE_LAST.selector).first(), touch);
  await line(page).box.fill("move this down");
  await activate(page, line(page).send, touch);
  // The reason is the Section screen's own for its Move down button, said in the line; no AI is asked and nothing moves.
  await expect(line(page).status).toHaveText(/\S/);
  await expect(line(page).status).not.toHaveText("Done. This was free. It didn't use one of your asks.");
  await expect(line(page).box).toHaveValue("move this down");
  expect(await order(page)).toEqual(before);
  expect(rig.requests).toHaveLength(0);
});

test("the box is described by its chip and its Enter hint, and a free take-out names what it took out", async ({ page, context, browserName }, testInfo) => {
  test.skip(SECOND_LINKED, "every part of Home the specs know is linked to, so none can be taken out");
  const touch = isTouch(testInfo);
  const { bar, rig } = await start(page, context, browserName, touch);
  const second = page.locator(SECOND_TEXT.selector).first();
  await openAsk(page, second, touch);
  await expect(line(page).box).toHaveAccessibleDescription(/About .*Enter sends\. Shift\+Enter starts a new line\./);
  await line(page).box.fill("take this out");
  await activate(page, line(page).send, touch);
  await expect(sheet(page)).toBeHidden();
  await expect(bar.getByText(/^Took out the section: .+\. This was free\. It didn't use one of your asks\.$/)).toBeVisible();
  expect(rig.requests).toHaveLength(0);
});

test("while a question back waits the chip cannot be cleared, and says why", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch);
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  await line(page).box.fill("which days");
  await activate(page, line(page).send, touch);
  await expect(sheet(page).getByText("Which days are you closed?")).toBeVisible();
  await expect(line(page).clear).toHaveAttribute("aria-disabled", "true");
  // A button that is switched off in words (aria-disabled) is still pressed: Playwright's own tap would wait for it to be enabled.
  if (touch) await line(page).clear.tap({ force: true });
  else await activate(page, line(page).clear, touch);
  await expect(line(page).status).toHaveText("Answer the question first, then change what the ask is about.");
  await expect(sheet(page).getByText("About this headline", { exact: true })).toBeVisible();
});

test("a microphone that is still starting when the sheet closes never listens afterwards", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch);
  await page.evaluate(() => {
    (window as unknown as { started: number }).started = 0;
    class Slow {
      static available(): Promise<string> { return new Promise((resolve) => window.setTimeout(() => resolve("available"), 400)); }
      onresult: unknown = null;
      start(): void { (window as unknown as { started: number }).started += 1; }
      stop(): void {}
      abort(): void {}
    }
    Object.defineProperty(window, "SpeechRecognition", { value: Slow, configurable: true });
  });
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  await activate(page, line(page).mic, touch);
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => (window as unknown as { started: number }).started)).toBe(0);
});
