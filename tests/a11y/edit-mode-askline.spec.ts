import { expect, test, type Locator, type Page } from "@playwright/test";
import { ABOVE_LAST, activate, askAbout, askBox, assets, axeClean, changeWords, chat, editorHost, headline, HEADLINE_LABEL, isTouch, newestTurn, openAsk, order, ownerSession, say, SECOND_LINKED, SECOND_TEXT, seeChat, sheet, type OwnerRig } from "./edit-sheet-support";

// What the one ask box is about, the plain commands it runs without the AI, and its microphone (Edit mode, builds 11 and 13), signed in as
// the owner, at 390 wide on a phone and at 1280 on a desktop. The built site, every /owner/** request answered by the real Worker routes over the editor's fakes,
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

/** The ask box where it stands: its words, its Send and its microphone, and in the conversation the way to ask about the whole page instead. */
const line = (page: Page) => {
  const editor = editorHost(page);
  return {
    box: askBox(page),
    send: editor.getByRole("button", { name: "Send", exact: true }),
    mic: editor.getByRole("button", { name: "Microphone", exact: true }),
    photo: editor.getByRole("button", { name: "Add photo", exact: true }),
    clear: chat(page).getByRole("button", { name: "Ask about the whole page instead", exact: true }),
    status: editor.locator("#hl-line-status"),
  };
};

test("the box is about what was tapped, in its own name, and each of its parts is big enough to tap", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch);
  const l = line(page);
  await expect(l.box).toHaveAccessibleName("Ask for a change");
  await expect(l.box).toHaveAttribute("placeholder", "Ask for a change…");
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  await expect(l.box).toHaveAccessibleName(`Ask about this ${HEADLINE_LABEL.toLowerCase()}`);
  await expect(l.box).toHaveAttribute("placeholder", "Ask about this…");
  for (const control of [l.box, l.photo, l.mic, l.send]) {
    const box = (await control.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  // The words that were tapped are what is being typed; the box waits.
  await expect(page.locator("[contenteditable]")).toBeFocused();
  await axeClean(page);
  // Left without an ask, it is about the page again.
  await page.keyboard.press("Escape");
  await expect(l.box).toHaveAccessibleName("Ask for a change");
});

test("in the conversation a chip says what the next ask is about, and its button asks about the whole page instead", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch);
  await askAbout(page, headline(page), touch, "make over the home page", HEADLINE_LABEL);
  const l = line(page);
  await expect(chat(page).getByText(`About this ${HEADLINE_LABEL.toLowerCase()}`, { exact: true })).toBeVisible();
  const size = (await l.clear.boundingBox())!;
  expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
  await activate(page, l.clear, touch);
  await expect(l.clear).toHaveCount(0);
  await expect(l.box).toHaveAccessibleName("Ask for a change");
  await expect(l.box).toBeFocused();
});

test("a tap, then an ask about it: the fake AI sees which field was tapped, and a cleared chip sends no field", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { rig } = await start(page, context, browserName, touch);
  const posted: Record<string, unknown>[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/owner/edit/ask") posted.push(request.postDataJSON() as Record<string, unknown>);
  });
  await askAbout(page, headline(page), touch, "make this shorter", HEADLINE_LABEL);
  await expect(headline(page)).toHaveText("A shorter headline");

  expect(posted).toHaveLength(1);
  expect(posted[0]).toMatchObject({ page: "/", block: 0, ask: "make this shorter", tappedNow: true });
  expect(String(posted[0]!.tapped)).toMatch(/^\/blocks\/0\/content\//);
  const first = rig.requests[0]!;
  expect(first.messages[0]!.content).toContain('"tapped":true');
  expect(first.system[0]!.text).toContain('What was tapped before asking is what "this", "it" and "here" mean.');

  // The whole page instead: no block, no tapped field, nothing marked in the page data.
  if (touch) await seeChat(page, touch);
  if (await line(page).clear.count()) await activate(page, line(page).clear, touch);
  await say(page, "make this shorter", touch);
  await expect.poll(() => rig.requests.length).toBe(2);
  expect(posted).toHaveLength(2);
  expect(posted[1]).toMatchObject({ block: null });
  expect(posted[1]).not.toHaveProperty("tapped");
  expect(posted[1]!.tappedNow).toBe(false);
  expect(rig.requests[1]!.messages[0]!.content).not.toContain('"tapped"');
});

test("a small ask applies at once with the note, and Undo takes it back", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { bar } = await start(page, context, browserName, touch);
  const original = await headline(page).innerText();
  await askAbout(page, headline(page), touch, "make this shorter", HEADLINE_LABEL);
  if (touch) await expect(sheet(page)).toBeHidden();
  await expect(headline(page)).toHaveText("A shorter headline");
  // On a phone a note on the page says what changed; beside a desktop's page the reply does.
  if (touch) await expect(page.getByRole("region", { name: "What changed" })).toContainText(`Changed: ${HEADLINE_LABEL} on Home is now “A shorter headline”, not yet published.`);
  else await expect(newestTurn(page)).toContainText(`Changed: ${HEADLINE_LABEL} on Home is now “A shorter headline”, not yet published.`);
  const undo = touch ? bar.getByRole("button", { name: `Undo: ${HEADLINE_LABEL.toLowerCase()} on Home`, exact: true }) : newestTurn(page).getByRole("button", { name: "Undo", exact: true });
  await expect(undo).toBeVisible();
  await activate(page, undo, touch);
  await expect(headline(page)).toHaveText(original);
  await axeClean(page);
});

test("a medium ask is said back first, over the box, and nothing changes until Build", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch);
  const original = await headline(page).innerText();
  await askAbout(page, headline(page), touch, "make over the home page", HEADLINE_LABEL);
  await expect(newestTurn(page).getByText("Here is what I think you want:")).toBeVisible();
  await expect(newestTurn(page).getByText("This uses 5 of your asks. Build it?")).toBeVisible();
  await expect(line(page).box).toBeInViewport({ ratio: 1 });
  await expect(headline(page)).toHaveText(original);
  await axeClean(page);
  await activate(page, newestTurn(page).getByRole("button", { name: "Cancel", exact: true }), touch);
  await expect(newestTurn(page)).toContainText("Nothing was changed.");
  await expect(newestTurn(page).getByRole("button")).toHaveCount(0);
  await expect(headline(page)).toHaveText(original);
});

test("a free command costs nothing: undo, hide this and show it again call no AI and use no credit", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { bar, rig } = await start(page, context, browserName, touch);
  const original = await headline(page).innerText();
  await changeWords(page, headline(page), touch, "A headline I typed");
  await expect(headline(page)).toHaveText("A headline I typed");
  const before = await credits(page);

  // Undo, from the box: the typed words go back, and it says so once. Asks are not running low, so nothing is said of them.
  await say(page, "undo", touch);
  await expect(headline(page)).toHaveText(original);
  await expect(sheet(page)).toBeHidden();
  await expect(bar.getByText(/^Undid: .*\.$/)).toBeVisible();
  // With nothing left to undo it says why, over the box, and the words stay.
  await say(page, "undo", touch);
  await expect(line(page).status).toHaveText("There is nothing to undo.");
  await line(page).box.fill("");

  // Hide this: the tapped section goes.
  await askAbout(page, page.locator(SECOND_TEXT.selector).first(), touch, "Please hide this.");
  await expect(sheet(page)).toBeHidden();
  await expect(bar.getByText(/^Hid the section: .+\.$/)).toBeVisible();
  await expect(page.getByRole("group", { name: /^Hidden, not published: / })).toBeVisible();

  // Show it again: about the headline, which is not hidden, it says so. About the page, the last thing hidden comes back.
  await askAbout(page, headline(page), touch, "show it again", HEADLINE_LABEL);
  await expect(line(page).status).toHaveText("This isn't hidden.");
  await line(page).box.fill("");
  await expect(line(page).box).toHaveAccessibleName("Ask for a change");
  await say(page, "show it again", touch);
  await expect(bar.getByText(/^Showed the section: .+ again\.$/)).toBeVisible();
  await expect(page.getByRole("group", { name: /^Hidden, not published: / })).toHaveCount(0);

  // The same by the part's own name, with nothing tapped.
  const strip = page.getByRole("group", { name: /^Hidden, not published: / });
  const part = await page.locator('[data-hl-page] [data-hl-b]:not([data-hl-b="0"]) :is([data-hl-f="/heading"], [data-hl-f="/title"])').first().innerText();
  await say(page, `Hide the ${part} section`, touch);
  await expect(strip).toHaveCount(1);
  await say(page, `bring ${part} back`, touch);
  await expect(strip).toHaveCount(0);

  // Each is a message of the conversation, with what it did.
  await seeChat(page, touch);
  for (const words of ["undo", "Please hide this.", "show it again"]) await expect(chat(page).getByText(words, { exact: true })).toBeVisible();

  expect(await credits(page)).toEqual(before);
  expect(rig.requests).toHaveLength(0);
  await axeClean(page);
});

test("a command that does not apply to the whole page is an ask, and 'switch to' needs a page the site has", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { rig } = await start(page, context, browserName, touch);
  await say(page, "hide this", touch);
  // No section is meant, so it was a plain ask (the fake AI has no answer for it).
  await expect.poll(() => rig.requests.length).toBe(1);
  expect(rig.requests[0]!.messages[0]!.content).toContain("<owner_ask>\"hide this\"</owner_ask>");
  await expect(line(page).send).not.toHaveAttribute("aria-disabled", "true");
  // And a page the site does not have is not a command either: the same words are an ask.
  await say(page, "switch to a page that is not there", touch);
  await expect.poll(() => rig.requests.length).toBe(2);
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
  await askAbout(page, page.locator(ABOVE_LAST.selector).first(), touch, "move this down");
  // The reason is the Section screen's own for its Move down button, said in the line; no AI is asked and nothing moves.
  await expect(line(page).status).toHaveText(/\S/);
  await expect(line(page).status).not.toHaveText(/^Done/);
  await expect(line(page).box).toHaveValue("move this down");
  expect(await order(page)).toEqual(before);
  expect(rig.requests).toHaveLength(0);
});

test("the box is described by its Enter hint, and a free take-out names what it took out", async ({ page, context, browserName }, testInfo) => {
  test.skip(SECOND_LINKED, "every part of Home the specs know is linked to, so none can be taken out");
  const touch = isTouch(testInfo);
  const { bar, rig } = await start(page, context, browserName, touch);
  const second = page.locator(SECOND_TEXT.selector).first();
  await openAsk(page, second, touch);
  await expect(line(page).box).toHaveAccessibleDescription(/Enter sends\. Shift\+Enter starts a new line\./);
  await say(page, "take this out", touch);
  await expect(sheet(page)).toBeHidden();
  await expect(bar.getByText(/^Took out the section: .+\.$/)).toBeVisible();
  expect(rig.requests).toHaveLength(0);
});

test("while a question back waits the box is for the answer, and the chip steps aside", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch);
  await askAbout(page, headline(page), touch, "which days", HEADLINE_LABEL);
  await expect(newestTurn(page).getByText("Which days are you closed?")).toBeVisible();
  await expect(line(page).box).toHaveAccessibleName("Your answer");
  await expect(line(page).clear).toHaveCount(0);
});

test("a microphone that is still starting when the box moves away never listens afterwards", async ({ page, context, browserName }, testInfo) => {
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
  await activate(page, line(page).mic, touch);
  await activate(page, page.getByRole("region", { name: "Edit mode" }).getByRole("button", { name: "Quick changes", exact: true }), touch);
  await expect(sheet(page)).toBeVisible();
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => (window as unknown as { started: number }).started)).toBe(0);
});
