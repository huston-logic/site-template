import { mkdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { registry } from "../../src/blocks/definitions";
import { askAbout, askBox, assets, axeClean, chat, chooseFile, demoHeadline, editorHost, isTouch, headline, newestTurn, openOwnerDemo, otherPageUrl, OTHER_PAGE, ownerSession, press, rigs, say, seeChat, sheet, SITE, type OwnerRig } from "./edit-sheet-support";

// The ask box and its answers as one conversation (docs/superpowers/specs/2026-12-29-ask-conversation-design.md), in the owner's
// editor against the real Worker routes with the rig's scripted fake AI. The demo's twin is try-it-chat.spec.ts.
const PICTURE = readFileSync("public/images/examples/vase-and-pears.jpg");
const SHOTS = process.env.SHOTS;
async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}
type Requests = { requests: Record<string, unknown>[] };
/** The bodies the page sent to one of the ask's routes, in order. */
function sent(page: Page, route: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === `/owner/edit/${route}`) out.push(request.postDataJSON() as Record<string, unknown>);
  });
  return out;
}
const bar = (page: Page) => page.getByRole("region", { name: "Edit mode" });
async function open(page: Page, browserName: string, types: string[] = ["photo-text", "faq"], options: Record<string, unknown> = {}): Promise<OwnerRig> {
  const rig = await openOwnerDemo(page, browserName, types, { ai: {}, site: SITE, files: { "public/images/examples/vase-and-pears.jpg": "jpg-bytes" }, ...options });
  // The rig keeps a photo's bytes as they came; its small picture is a real one here.
  await page.route("**/owner/uploads/*/preview", (route) => route.fulfill({ contentType: "image/jpeg", body: PICTURE }));
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await expect(askBox(page)).toBeVisible();
  return rig;
}
const button = (page: Page, name: string) => editorHost(page).getByRole("button", { name, exact: true });
/** Queues the AI's next answers: each a list of tool calls. */
async function replies(rig: OwnerRig, ...answers: ((body: unknown) => readonly (readonly [string, unknown])[])[]): Promise<void> {
  const { toolsReply } = (await rigs()) as unknown as { toolsReply(calls: readonly (readonly [string, unknown])[]): Response };
  const queue = (rig as unknown as { queue: ((body: unknown) => Response)[] }).queue;
  for (const answer of answers) queue.push((body) => toolsReply(answer(body)));
}

test("five messages, each leaning on the one before, with a photo in the third: every change is seen, and nothing typed is lost", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await open(page, browserName);
  const asked = sent(page, "ask");
  const hero = demoHeadline(page);

  // 1. About the headline that was tapped.
  await askAbout(page, hero, touch, "make this shorter");
  await expect(hero).toHaveText("A shorter headline");
  await expect(button(page, "Undo").first()).toBeVisible();
  expect(asked[0]).toMatchObject({ ask: "make this shorter", tappedNow: true });
  expect(asked[0]!.tapped).toBeTruthy();

  // 2. "It" is what the conversation is about: the Worker sends what was said before.
  if (touch) await seeChat(page, touch);
  await say(page, "a new headline for it, warmer", touch);
  await expect(hero).toHaveText("A new headline");
  expect(asked[1]!.tappedNow).toBe(false);
  expect(JSON.stringify((rig as unknown as Requests).requests.at(-1))).toContain("make this shorter");

  // 3. A photo, with words about it. Send waits for the upload.
  if (touch) await seeChat(page, touch);
  const chooser = page.waitForEvent("filechooser");
  await press(button(page, "Add photo"), touch);
  await chooseFile(page, await chooser, { name: "New oven.jpg", mimeType: "image/jpeg", buffer: PICTURE });
  await expect(editorHost(page).getByRole("listitem").filter({ hasText: "New oven" }).or(editorHost(page).getByRole("img", { name: /New oven/ })).first()).toBeVisible();
  await shot(page, "chat-photo-in-box");
  const { pageOf } = (await rigs()) as unknown as { pageOf(body: unknown): { sections: { photos?: { photo: string }[] }[] } };
  await replies(rig, (body) => {
    const place = pageOf(body).sections.flatMap((section) => section.photos ?? [])[0]!.photo;
    const file = /up\w+/.exec(JSON.stringify(asked.at(-1)!.photos))?.[0] ?? String((asked.at(-1)!.photos as string[])[0]);
    return [["set_photo", { photo: place, file, description: "", shows: "same" }]];
  });
  await say(page, "use this one in the part below it", touch);
  await expect.poll(() => asked.length).toBe(3);
  expect(asked[2]!.photos).toHaveLength(1);
  await expect(chat(page).getByText(/^What does your photo/)).toBeVisible();
  await expect(chat(page).getByRole("img")).toHaveCount(1);
  await shot(page, "chat-photo-question");
  await chat(page).getByLabel("Your answer").fill("A steel oven full of loaves");
  await press(button(page, "Use these words"), touch);
  await expect(page.locator('img[alt="A steel oven full of loaves"]')).toHaveCount(1);

  // 4. Said back first, and "yes" typed in the box is Do it.
  if (touch) await seeChat(page, touch);
  await say(page, "hide the second part, it looks better without", touch);
  await expect(button(page, "Do it")).toBeVisible();
  await axeClean(page);
  await shot(page, "chat-say-back");
  await say(page, "yes", touch);
  await expect(page.locator('[data-block="photo-text"]')).toBeHidden();

  // 5. A question back, answered in the same box.
  if (touch) await seeChat(page, touch);
  await say(page, "which days did I say?", touch);
  await expect(newestTurn(page)).toContainText("Which days are you closed?");
  await expect(newestTurn(page).getByRole("button", { name: "Tuesday and Wednesday" })).toBeVisible();
  await shot(page, "chat-question");
  await say(page, "Mondays", touch);
  await expect(hero).toHaveText("Closed on the days you named");
  expect(asked.at(-1)).toMatchObject({ ask: "Mondays", answering: true });
  if (touch) await seeChat(page, touch);
  // One change is said once: no list under it says the same thing again.
  await expect(chat(page).getByText(/instead of “|” → “/)).toHaveCount(0);
  for (const words of ["make this shorter", "a new headline for it, warmer", "use this one in the part below it", "hide the second part, it looks better without", "which days did I say?", "Mondays"]) await expect(chat(page).getByText(words, { exact: true })).toHaveCount(1);
  await axeClean(page);
  await shot(page, "chat-end");
});

test("an answer lost on its way back is asked for again by the message's id, and it is made once", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await open(page, browserName);
  const asked = sent(page, "ask");
  // The answer is lost on the way back, as when a phone sleeps: the Worker made it all the same.
  let lost = 0;
  await page.route("**/owner/edit/ask", async (route) => {
    if (lost > 0) return route.fallback();
    lost += 1;
    const body = route.request().postDataJSON() as Record<string, unknown>;
    await rig.handle(new Request("https://example.test/owner/edit/ask", { method: "POST", headers: { "content-type": "application/json", origin: "https://example.test", "sec-fetch-site": "same-origin", "cf-access-jwt-assertion": await (await rigs()).accessToken() }, body: JSON.stringify(body) }));
    await route.abort();
  });
  await say(page, "make this shorter", touch);
  await expect(demoHeadline(page)).toHaveText("A shorter headline", { timeout: 15_000 });
  expect(new Set(asked.map((body) => body.id)).size).toBe(1);
  expect((rig as unknown as Requests).requests).toHaveLength(1);
});

test("a message that cannot get through says so, keeps the words, and Try again sends the same one", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const asked = sent(page, "ask");
  await page.route("**/owner/edit/ask", (route) => route.abort());
  await say(page, "make this shorter", touch);
  await expect(newestTurn(page)).toContainText("That didn't go through.", { timeout: 20_000 });
  await expect(newestTurn(page)).toContainText("make this shorter");
  await expect(newestTurn(page)).toContainText("Check your connection");
  await axeClean(page);
  await shot(page, "chat-failed");
  await page.unroute("**/owner/edit/ask", undefined);
  await press(button(page, "Try again"), touch);
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  expect(new Set(asked.map((body) => body.id)).size).toBe(1);
});

test("Start over empties the conversation here and in the Worker, and keeps the page's changes", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  await say(page, "make this shorter", touch);
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  if (touch) await seeChat(page, touch);
  const cleared = page.waitForResponse("**/owner/edit/ask/clear");
  await press(button(page, "Start over"), touch);
  expect((await cleared).ok()).toBe(true);
  await expect(chat(page).locator("[data-turn]")).toHaveCount(0);
  await expect(button(page, "Start over")).toBeHidden();
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  expect(await page.evaluate(() => sessionStorage.getItem("hl-ask-chat"))).toBeNull();
});

test("the box keeps its words and its photos as it moves: the bar, a sheet, the words card and back", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  await askBox(page).fill("half a thought");
  /* While the phone's keyboard is up the bar's own buttons wait under it. */
  await askBox(page).blur();
  await press(button(page, "Quick changes"), touch);
  await expect(page.locator("dialog.sheet[open]")).toBeVisible();
  await expect(askBox(page)).toHaveValue("half a thought");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet[open]")).toHaveCount(0);
  await expect(askBox(page)).toHaveValue("half a thought");
  await press(demoHeadline(page), touch);
  await expect(page.locator("[contenteditable]")).toBeVisible();
  await expect(askBox(page)).toBeVisible();
  await expect(askBox(page)).toHaveValue("half a thought");
  if (touch) await expect(page.locator("dialog.card[open] #hl-line-box")).toBeVisible();
});

test("words being typed are saved before an ask about them is sent", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const order: string[] = [];
  page.on("request", (request) => { if (request.method() === "POST") order.push(new URL(request.url()).pathname.replace("/owner/edit/", "")); });
  await press(demoHeadline(page), touch);
  await page.locator("[contenteditable]").fill("Words by hand");
  await say(page, "make this shorter", touch);
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  expect(order.indexOf("draft")).toBeGreaterThan(-1);
  expect(order.indexOf("draft")).toBeLessThan(order.indexOf("ask"));
});

test("an ask that waits for a yes survives closing the sheet, and after an hour it says so with Ask again", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await open(page, browserName);
  const done = sent(page, "ask/do");
  await say(page, "hide the second part", touch);
  await expect(button(page, "Do it")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(editorHost(page).getByText("Your ask is ready. It waits for your yes.")).toBeVisible();
  await shot(page, "chat-waits-line");
  await seeChat(page, touch);
  await expect(button(page, "Do it")).toBeVisible();
  // The Worker keeps it an hour, then lets it go.
  const store = (rig as unknown as { t: { kv: { store: Map<string, unknown> } } }).t.kv.store;
  for (const key of [...store.keys()]) if (key.startsWith("askheld:")) store.delete(key);
  await press(button(page, "Do it"), touch);
  await expect(newestTurn(page)).toContainText("That waited too long, so the page may have changed.");
  expect(done).toHaveLength(1);
  await expect(page.locator('[data-block="photo-text"]')).toBeVisible();
  await press(button(page, "Ask again"), touch);
  await expect(button(page, "Do it")).toBeVisible();
});

test("photos with no words: the answer asks where they go, and a tap on a place sends the next message with the same photo", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const asked = sent(page, "ask");
  const chooser = page.waitForEvent("filechooser");
  await press(button(page, "Add photo"), touch);
  await chooseFile(page, await chooser, { name: "Shop front.jpg", mimeType: "image/jpeg", buffer: PICTURE });
  await press(button(page, "Send"), touch);
  await expect(newestTurn(page)).toContainText("It's in your files. Where should it go?");
  const chips = newestTurn(page).getByRole("group").getByRole("button");
  await expect(chips.first()).toBeVisible();
  await shot(page, "chat-photo-places");
  await press(chips.first(), touch);
  await expect.poll(() => asked.length).toBe(2);
  expect(asked[1]!.photos).toEqual(asked[0]!.photos);
  expect(String(asked[1]!.ask)).toMatch(/^Put this photo in /);
});

test("the phone's keyboard: the box stands on top of it, the bar's own buttons wait, and both come back", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "a phone's keyboard");
  await page.addInitScript(() => {
    const vv = Object.assign(new EventTarget(), { height: 0, offsetTop: 0, scale: 1, width: 0, offsetLeft: 0, pageTop: 0, pageLeft: 0 });
    Object.defineProperty(vv, "height", { get: () => window.innerHeight - ((window as unknown as { keys?: number }).keys ?? 0) });
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
  });
  await open(page, browserName);
  const keys = (n: number): Promise<void> => page.evaluate((height) => { (window as unknown as { keys?: number }).keys = height; window.visualViewport!.dispatchEvent(new Event("resize")); }, n);
  const bottom = (): Promise<number> => editorHost(page).getByRole("button", { name: "Send", exact: true }).evaluate((node) => window.innerHeight - node.getBoundingClientRect().bottom);
  await askBox(page).tap();
  await keys(300);
  await expect.poll(bottom).toBeGreaterThanOrEqual(300);
  await expect(button(page, "Quick changes")).toBeHidden();
  await shot(page, "chat-keyboard-bar");
  await askBox(page).evaluate((node) => (node as HTMLElement).blur());
  await keys(0);
  await expect(button(page, "Quick changes")).toBeVisible();
  await expect.poll(bottom).toBeLessThan(120);
});

/** The owner's editor on the site's own Home page, where a page can really be loaded again. */
async function onHome(page: Page, context: Parameters<typeof ownerSession>[1], browserName: string): Promise<OwnerRig> {
  const rig = await ownerSession(page, context, browserName, undefined, { ai: {}, assets });
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  return rig;
}

test("a page left while a message is being answered: the next one asks for the answer by the same id, and shows it", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await onHome(page, context, browserName);
  const asked = sent(page, "ask");
  // The first request never comes back to this page: the tab goes away first.
  let held = true;
  await page.route("**/owner/edit/ask", async (route) => {
    if (!held) return route.fallback();
    held = false;
  });
  await askAbout(page, headline(page), touch, "make this shorter");
  await expect(newestTurn(page)).toContainText("Asking the AI");
  await page.reload();
  await expect(headline(page)).toHaveText("A shorter headline", { timeout: 20_000 });
  expect(asked.length).toBeGreaterThan(1);
  expect(new Set(asked.map((body) => body.id)).size).toBe(1);
  expect((rig as unknown as Requests).requests).toHaveLength(1);
  await seeChat(page, touch);
  await expect(chat(page).getByText("make this shorter", { exact: true })).toHaveCount(1);
});

test("Cancel while a Build goes on: it says why it can't be stopped, and the answer stays", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await onHome(page, context, browserName);
  const why = "Your changes are still being built, so this can't be stopped. When they are in, Undo takes them back.";
  await page.route("**/owner/edit/ask/cancel", (route) => route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ ok: false, count: 0, message: why }) }));
  await say(page, "make over the home page", touch);
  await expect(button(page, "Build")).toBeVisible();
  await press(button(page, "Cancel"), touch);
  await expect(newestTurn(page).getByText(why)).toBeVisible();
  await expect(button(page, "Build")).toBeVisible();
  await axeClean(page);
});

test("a typed stop is an answer like any other, and the ask it stopped has no buttons left", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await onHome(page, context, browserName);
  await say(page, "make over the home page", touch);
  await expect(button(page, "Build")).toBeVisible();
  await say(page, "stop", touch);
  await expect(newestTurn(page)).toContainText("Nothing was changed");
  await expect(button(page, "Build")).toHaveCount(0);
});

test("the way back to the conversation: See chat first in Quick changes, and Send with an empty box", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const quick = async () => {
    await press(button(page, "Quick changes"), touch);
    const dlg = sheet(page, "What do you want to do?");
    await expect(dlg).toBeVisible();
    return dlg;
  };
  // Nothing said yet: there is no chat to see, and an empty Send says what to do.
  await expect((await quick()).getByRole("button", { name: "See chat" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await press(button(page, "Send"), touch);
  await expect(editorHost(page).getByText("Type what you would like to change first.")).toBeVisible();
  await expect(chat(page)).toHaveCount(0);

  await askAbout(page, demoHeadline(page), touch, "make this shorter");
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  if (touch) await press(button(page, "Done"), touch);
  else await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);

  const list = await quick();
  await expect(list.locator(".sbody").getByRole("button").first()).toHaveText("See chat");
  await press(list.getByRole("button", { name: "See chat" }), touch);
  await expect(newestTurn(page)).toContainText("make this shorter");
  await press(chat(page).getByRole("button", { name: "Back", exact: true }), touch);
  await expect(sheet(page, "What do you want to do?")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);

  await press(button(page, "Send"), touch);
  await expect(newestTurn(page)).toContainText("make this shorter");
  // In the chat itself there is nothing to open: it says what to do.
  await press(button(page, "Send"), touch);
  await expect(editorHost(page).getByText("Type what you would like to change first.")).toBeVisible();
});

test("a tap on the box is a tap on the box: it never moves out from under the finger, and a press in the editor is never a tap on the page", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "a finger");
  await open(page, browserName);
  await askAbout(page, demoHeadline(page), true, "make this shorter");
  await press(button(page, "Done"), true);
  await expect(bar(page).getByRole("button", { name: "Publish" })).toBeVisible();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const away of [0.5, 0.15, 0.85]) {
      const box = (await askBox(page).boundingBox())!;
      await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * away);
      await page.waitForTimeout(500);
      await expect(page.locator("dialog[open]")).toHaveCount(0);
      await expect(askBox(page)).toBeFocused();
      await askBox(page).evaluate((node) => (node as HTMLElement).blur());
      await expect(bar(page).getByRole("button", { name: "Publish" })).toBeVisible();
      await page.waitForTimeout(500);
    }
  }
  // The finger went down in the editor and the browser, having looked again, gives its click to the page: it is nobody's tap.
  await page.evaluate(() => {
    const at = { bubbles: true, composed: true, cancelable: true, detail: 1 };
    document.getElementById("hl-edit-host")!.dispatchEvent(new PointerEvent("pointerdown", { ...at, pointerType: "touch" }));
    document.querySelector("header")!.dispatchEvent(new MouseEvent("click", at));
  });
  await page.waitForTimeout(300);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("See chat is always there once something was said: in the bar at rest and while the box has the focus", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  await expect(button(page, "See chat")).toHaveCount(0);
  await askAbout(page, demoHeadline(page), touch, "make this shorter");
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  if (touch) await press(button(page, "Done"), touch);
  else await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  const see = bar(page).getByRole("button", { name: "See chat", exact: true });
  await expect(see).toHaveCount(1);
  const size = (await see.boundingBox())!;
  expect(size.height).toBeGreaterThanOrEqual(44);
  expect(size.width).toBeGreaterThanOrEqual(44);
  await axeClean(page);
  await shot(page, `bar-see-chat-${testInfo.project.name}`);
  // The bar keeps to two rows at 390 with a change waiting: nothing is typed, so See chat stands where Send does.
  const own = await bar(page).evaluate((node) => [...new Set([...node.querySelectorAll<HTMLElement>("button")].filter((b) => b.getClientRects().length > 0).map((b) => Math.round(b.getBoundingClientRect().bottom)))].length);
  expect(own).toBeLessThanOrEqual(2);
  // While the box has the focus the bar's own buttons wait below the keyboard; this one does not.
  await press(askBox(page), touch);
  await expect(see).toBeVisible();
  await shot(page, `bar-see-chat-focus-${testInfo.project.name}`);
  await expect(button(page, "Send")).toHaveCount(0);
  await askBox(page).fill("and then");
  await expect(button(page, "Send")).toBeVisible();
  await press(see, touch);
  await expect(newestTurn(page)).toContainText("make this shorter");
  await expect(askBox(page)).toHaveValue("and then");
  // In the chat it is not offered.
  await expect(button(page, "See chat").filter({ visible: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  // With a key.
  await see.focus();
  await page.keyboard.press("Enter");
  await expect(chat(page)).toBeVisible();
  // Start over: there is nothing to see any more.
  await press(chat(page).getByRole("button", { name: "Start over" }), touch);
  await page.keyboard.press("Escape");
  await expect(button(page, "See chat")).toHaveCount(0);
});

test("start over, said in the box, does what Start over does and is free", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const asked = sent(page, "ask");
  await askAbout(page, demoHeadline(page), touch, "make this shorter");
  if (touch) await press(button(page, "Done"), touch);
  else await page.keyboard.press("Escape");
  await askBox(page).fill("can we start this conversation over?");
  await press(button(page, "Send"), touch);
  await expect(editorHost(page).getByText("Started over. The page keeps your changes.").filter({ visible: true }).first()).toBeVisible();
  await expect(askBox(page)).toHaveValue("");
  await expect(button(page, "See chat")).toHaveCount(0);
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  expect(asked).toHaveLength(1);
});

test("the note on the page says what the answer says, and the first visit's ring goes with the first change", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  await expect(editorHost(page).getByText("Tap to change")).toBeVisible();
  await askAbout(page, demoHeadline(page), touch, "make this shorter");
  if (touch) {
    const note = page.getByRole("region", { name: "What changed" });
    await expect(note).toContainText("not yet published.");
    const said = await note.getByRole("status").textContent();
    await press(note.getByRole("button", { name: "See chat" }), touch);
    await expect(newestTurn(page)).toContainText(said!.trim());
  }
  await page.keyboard.press("Escape");
  await expect(editorHost(page).getByText("Tap to change")).toHaveCount(0);
});

test("Send pressed while a photo is on its way: it goes by itself once the photo is here, and only once", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const asked = sent(page, "ask");
  let release = (): void => undefined;
  const held = new Promise<void>((go) => { release = go; });
  await page.route((url) => url.pathname === "/owner/uploads", async (route) => { await held; await route.fallback(); });
  const chooser = page.waitForEvent("filechooser");
  await press(button(page, "Add photo"), touch);
  await chooseFile(page, await chooser, { name: "New oven.jpg", mimeType: "image/jpeg", buffer: PICTURE });
  await askBox(page).fill("use this one in the part below it");
  await press(button(page, "Send"), touch);
  await expect(editorHost(page).getByText("Your photos are on their way. This goes by itself once they are here.").filter({ visible: true }).first()).toBeVisible();
  await expect(askBox(page)).toHaveValue("use this one in the part below it");
  expect(asked).toHaveLength(0);
  release();
  await expect.poll(() => asked.length).toBe(1);
  expect(asked[0]).toMatchObject({ ask: "use this one in the part below it" });
  expect(asked[0]!.photos).toHaveLength(1);
  await expect(askBox(page)).toHaveValue("");
});

test("a photo that did not get here says why, holds the message back, and goes with Try again or out with Remove", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const asked = sent(page, "ask");
  let broken = true;
  await page.route((url) => url.pathname === "/owner/uploads", (route) => (broken ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: false, message: "That photo is too large. Pick one under 10 MB." }) }) : route.fallback()));
  const add = async (name: string): Promise<void> => {
    const chooser = page.waitForEvent("filechooser");
    await press(button(page, "Add photo"), touch);
    await chooseFile(page, await chooser, { name, mimeType: "image/jpeg", buffer: PICTURE });
  };
  await add("New oven.jpg");
  await expect(editorHost(page).getByRole("alert").filter({ hasText: "That photo is too large. Pick one under 10 MB." })).toBeVisible();
  await shot(page, "chat-photo-refused");
  await askBox(page).fill("use this one below");
  await press(button(page, "Send"), touch);
  await expect(editorHost(page).getByText("One photo didn't get here. Try it again or take it out, then press Send.").filter({ visible: true }).first()).toBeVisible();
  expect(asked).toHaveLength(0);
  await axeClean(page);
  broken = false;
  await press(button(page, "Try again: New oven.jpg"), touch);
  await expect(button(page, "Try again: New oven.jpg")).toHaveCount(0);
  await expect(editorHost(page).locator('[data-state="ready"]')).toHaveCount(1);
  await press(button(page, "Remove New oven.jpg"), touch);
  await expect(editorHost(page).locator("[data-state]")).toHaveCount(0);
  await expect(button(page, "Add photo")).toBeFocused();
  await expect(askBox(page)).toHaveValue("use this one below");
});

test("a change on another page: one button opens it, and the message goes there by itself", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await ownerSession(page, context, browserName, undefined, { ai: {}, site: SITE, assets });
  const asked = sent(page, "ask");
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await replies(rig, () => [["leave_out", { what: "Change its heading.", kind: "person", page: OTHER_PAGE.path }]], () => [["ask_owner", { question: "Which heading?", options: ["The first", "The last"] }]]);
  await say(page, "make the heading there warmer", touch);
  const there = editorHost(page).getByRole("button", { name: /^Open .* and do it there$/ });
  await expect(there).toBeVisible();
  await shot(page, "chat-other-page");
  await press(there, touch);
  await expect(page).toHaveURL(otherPageUrl("(\\?.*)?"));
  await expect(chat(page).getByText("Which heading?").first()).toBeVisible();
  expect(asked).toHaveLength(2);
  expect(asked[1]).toMatchObject({ ask: "make the heading there warmer", page: OTHER_PAGE.path });
  // Once: another load of the page sends nothing.
  await page.reload();
  await expect(askBox(page)).toBeVisible();
  await page.waitForTimeout(800);
  expect(asked).toHaveLength(2);
});

test("a new message takes the note about an earlier change away", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  test.skip(!touch, "on a computer the conversation stays open and there is no note");
  const rig = await open(page, browserName);
  const note = page.getByRole("region", { name: "What changed" });
  await askAbout(page, demoHeadline(page), touch, "make this shorter");
  await expect(note).toBeVisible();
  await replies(rig, () => [["ask_owner", { question: "Which days are you closed?", options: [] }]]);
  await say(page, "say we are closed for the holidays", touch);
  await expect(newestTurn(page)).toContainText("Which days are you closed?");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await expect(note).toHaveCount(0);
  await expect(editorHost(page).locator(".chatline")).toContainText("Which days are you closed?");
});

test("at 320 wide the conversation's heading and the box's grey words are whole", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  test.skip(!touch, "a phone's width");
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, browserName);
  await expect(askBox(page)).toHaveAttribute("placeholder", "Ask…");
  await askAbout(page, demoHeadline(page), touch, "make this shorter");
  const note = page.getByRole("region", { name: "What changed" });
  await expect(note.getByRole("button", { name: "Done", exact: true })).toBeVisible();
  const bottoms = await note.getByRole("button").evaluateAll((nodes) => new Set(nodes.map((n) => Math.round(n.getBoundingClientRect().bottom))).size);
  expect(bottoms, "Undo, See chat and Done stand in one row").toBe(1);
  await press(button(page, "Quick changes"), touch);
  await press(sheet(page, "What do you want to do?").getByRole("button", { name: "See chat", exact: true }), touch);
  const title = chat(page).getByRole("heading", { name: "Ask", exact: true });
  expect((await title.boundingBox())!.height).toBeLessThan(30);
  // The ring around the box in use clears the buttons under it.
  await askBox(page).focus();
  const boxes = await askBox(page).evaluate((box) => { const send = (box.getRootNode() as ShadowRoot).querySelector("[data-act=line-send]")!.getBoundingClientRect(); return { box: box.getBoundingClientRect().bottom, send: send.top }; });
  expect(boxes.send - boxes.box).toBeGreaterThanOrEqual(6);
});

test("a published part made into another kind is one part on the page: no box says the old one was taken out", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await open(page, browserName, ["prose", "faq"]);
  const asked = sent(page, "ask");
  const { heading } = registry.find((def) => def.type === "prose")!.example as { heading: string };
  const chooser = page.waitForEvent("filechooser");
  await press(button(page, "Add photo"), touch);
  await chooseFile(page, await chooser, { name: "New oven.jpg", mimeType: "image/jpeg", buffer: PICTURE });
  await expect(editorHost(page).getByRole("button", { name: "Remove New oven.jpg" })).toBeVisible();
  await replies(rig, () => {
    const file = String((asked.at(-1)!.photos as string[])[0]);
    return [
      ["add_section", { design: "photo-text/photo-start", after: 2, words: [{ name: "image", text: "A steel oven full of loaves", target: file }, { name: "heading", text: heading, target: "" }, { name: "paragraphs/1/text", text: "A paragraph of plain text that describes itself. A second paragraph, also plain text, that continues the thought.", target: "" }] }],
      ["section", { section: 2, do: "remove", to: 0, side: "none", design: "" }],
    ];
  });
  await say(page, "put this photo in the text part", touch);
  await press(button(page, "Do it"), touch);
  await expect(page.locator('[data-block="photo-text"]')).toBeVisible();
  await expect(page.locator('[data-block="prose"]')).toBeHidden();
  await expect(page.getByRole("group", { name: /^Section removed/ })).toHaveCount(0);
  await expect(bar(page).getByText("1 change", { exact: true })).toBeAttached();
  await axeClean(page);
  // Undo brings the published part back as it was, and leaves nothing of the other.
  await press(touch ? button(page, "Undo").first() : newestTurn(page).getByRole("button", { name: "Undo", exact: true }), touch);
  await expect(page.locator('[data-block="prose"]')).toBeAttached();
  await expect(page.locator('[data-block="photo-text"]')).toHaveCount(0);
  await expect(page.locator('[data-hl-sect="removed"]')).toHaveCount(0);
});

test("on a phone the bar's buttons stay as they are until the note about the change is there", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "beside a computer's page the conversation stays open and there is no note");
  await open(page, browserName);
  await page.evaluate(() => {
    const seen: boolean[] = ((window as unknown as { seen: boolean[] }).seen = []);
    const look = (): void => {
      const root = document.querySelector("#hl-edit-host")!.shadowRoot!;
      const way = root.querySelector<HTMLElement>("[data-act=line-chat]");
      if (!root.querySelector("dialog[open]")) seen.push(!!way && way.offsetHeight > 0);
      requestAnimationFrame(look);
    };
    look();
  });
  await say(page, "make this shorter", true);
  await expect(page.getByRole("region", { name: "What changed" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { seen: boolean[] }).seen.filter(Boolean).length), "See chat stood in the bar, then left it again").toBe(0);
  await press(page.getByRole("region", { name: "What changed" }).getByRole("button", { name: "Done", exact: true }), true);
  await expect(editorHost(page).locator("[data-act=line-chat]")).toBeVisible();
});

test("a sheet's words scroll in the sheet: its title and the ask box stay where they are, whatever is brought into view", async ({ page, browserName }, testInfo) => {
  await open(page, browserName);
  await press(demoHeadline(page), isTouch(testInfo));
  await press(button(page, "More"), isTouch(testInfo));
  await expect(editorHost(page).getByRole("heading", { name: "More", exact: true })).toBeVisible();
  const room = await editorHost(page).locator("dialog.sheet").evaluate((sheetNode) => {
    sheetNode.querySelectorAll("button").forEach((b) => b.scrollIntoView({ block: "center" }));
    return { scrolled: sheetNode.scrollTop, room: sheetNode.scrollHeight - sheetNode.clientHeight };
  });
  expect(room).toEqual({ scrolled: 0, room: 0 });
});
