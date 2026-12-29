import { expect, test, type Locator, type Page } from "@playwright/test";
import { askAbout, askBox, axeClean, changeWords, chat, closeChanges, demoHeadline, editorHost, fromChanges, isTouch, newestTurn, press, rigs, say, seeChat, sheet } from "./edit-sheet-support";
import { bar, button, onHome, open, PICTURE, replies, sent } from "./chat-support";

// What the owner's conversation must never lose, hide or claim (docs/EDITING.md, "The conversation on the screen"): the bar beside the
// open chat, what was typed and added, and what a reply says after something failed or was taken back.

/** Adds photos by the button of the box. */
async function addPhotos(page: Page, touch: boolean, ...names: string[]): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await press(button(page, "Add photo"), touch);
  await (await chooser).setFiles(names.map((name) => ({ name, mimeType: "image/jpeg", buffer: PICTURE })));
}
/** Every upload waits until the test lets it go. */
async function holdUploads(page: Page): Promise<() => void> {
  let release = (): void => undefined;
  const held = new Promise<void>((go) => { release = go; });
  await page.route((url) => url.pathname === "/owner/uploads", async (route) => { await held; await route.fallback(); });
  return () => release();
}

test("beside the page the chat leaves the whole bar in view, and each of its buttons works with one press, by mouse and by keyboard", async ({ page, browserName }, testInfo) => {
  test.skip(isTouch(testInfo), "a computer's side panel");
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, browserName);
  await askAbout(page, demoHeadline(page), false, "make this shorter");
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  await expect(chat(page)).toBeVisible();
  const publish = bar(page).getByRole("button", { name: "Publish", exact: true });
  await expect(publish).toBeVisible();
  const [right, panel] = [await publish.evaluate((node) => node.getBoundingClientRect().right), await chat(page).evaluate((node) => node.getBoundingClientRect().left)];
  expect(right, "Publish stands left of the chat").toBeLessThanOrEqual(panel);
  await axeClean(page);

  const again = async (): Promise<void> => {
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await button(page, "See chat").click();
    await expect(chat(page)).toBeVisible();
  };
  const ready = page.getByRole("dialog", { name: /Ready to publish|Before you publish|Checking how it looks/ });
  // By mouse: one click each.
  await publish.click();
  await expect(ready).toBeVisible();
  await expect(chat(page)).toHaveCount(0);
  await again();
  await bar(page).getByRole("button", { name: "1 change", exact: true }).click();
  await expect(sheet(page, "Your changes")).toBeVisible();
  await again();
  await button(page, "Quick changes").click();
  await expect(sheet(page, "What do you want to do?")).toBeVisible();
  await again();
  await bar(page).getByRole("button", { name: /^Undo/ }).click();
  await expect(demoHeadline(page)).not.toHaveText("A shorter headline");
  await expect(chat(page)).toBeVisible();

  // By keyboard: Tab from the box reaches each of them.
  await say(page, "make this shorter", false);
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  await expect(publish).toBeVisible();
  for (const [name, opens] of [["Quick changes", sheet(page, "What do you want to do?")], ["1 change", sheet(page, "Your changes")], ["Publish", ready]] as const) {
    await askBox(page).focus();
    const target = bar(page).getByRole("button", { name, exact: true });
    for (let i = 0; i < 12 && !(await target.evaluate((node) => node === (node.getRootNode() as ShadowRoot).activeElement)); i += 1) await page.keyboard.press("Tab");
    await expect(target).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(opens).toBeVisible();
    await again();
  }

  // Another screen in the panel: a click on the bar is that button's too, not only the way out.
  await page.keyboard.press("Escape");
  await demoHeadline(page).click();
  await button(page, "More").click();
  await expect(sheet(page, "More")).toBeVisible();
  const box = (await publish.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(1440 - 384);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(ready).toBeVisible();
});

test("the photos in the box keep the keyboard's place and tell their news once", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  // The first is refused; the others go up one at a time, each when the test lets it.
  let count = 0;
  const waiting: (() => void)[] = [];
  await page.route((url) => url.pathname === "/owner/uploads", async (route) => {
    count += 1;
    if (count === 1) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: false, message: "That photo is too large. Pick one under 10 MB." }) });
    await new Promise<void>((go) => waiting.push(go));
    return route.fallback();
  });
  await addPhotos(page, touch, "One.jpg", "Two.jpg", "Three.jpg");
  const alert = editorHost(page).getByRole("alert").filter({ hasText: "That photo is too large." });
  await expect(alert).toBeVisible();
  await alert.evaluate((node) => { (node as HTMLElement).dataset.same = "yes"; });
  await button(page, "Remove Three.jpg").focus();
  await expect.poll(() => waiting.length).toBe(1);
  waiting[0]!();
  await expect.poll(() => waiting.length).toBe(2);
  await expect(button(page, "Remove Three.jpg")).toBeFocused();
  await expect(alert).toHaveAttribute("data-same", "yes");
  await expect(editorHost(page).locator("[aria-live]").filter({ hasText: "Added Two.jpg." }).first()).toBeAttached();
  waiting[1]!();
  await expect(editorHost(page).locator('[data-state="ready"]')).toHaveCount(2);
  await expect(button(page, "Remove Three.jpg")).toBeFocused();
  // Try again goes as it is pressed, and the keyboard stays with that photo.
  await button(page, "Try again: One.jpg").focus();
  await page.keyboard.press("Enter");
  await expect(button(page, "Remove One.jpg")).toBeFocused();
  await expect.poll(() => waiting.length).toBe(3);
  waiting[2]!();
  await expect(editorHost(page).locator('[data-state="ready"]')).toHaveCount(3);
  await expect(button(page, "Remove One.jpg")).toBeFocused();
});

test("a message that waits for its photo stays about what was tapped when Send was pressed, and never closes words being typed since", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const asked = sent(page, "ask");
  const release = await holdUploads(page);
  await press(demoHeadline(page), touch);
  await expect(page.locator("[contenteditable]")).toBeVisible();
  await addPhotos(page, touch, "New oven.jpg");
  await askBox(page).fill("put this here");
  await press(button(page, "Send"), touch);
  const waits = editorHost(page).getByText("Your photos are on their way. This goes by itself once they are here.").filter({ visible: true });
  await expect(waits.first()).toBeVisible();
  // Meanwhile another part is opened and its words are typed.
  await askBox(page).blur();
  await press(page.locator('[data-block="photo-text"] h2 [data-hl-f], [data-block="photo-text"] h2[data-hl-f]').first(), touch);
  const words = page.locator("[contenteditable]");
  await expect(words).toBeVisible();
  await words.fill("Half a new head");
  release();
  await expect(editorHost(page).locator('[data-state="ready"]')).toHaveCount(1);
  await page.waitForTimeout(900);
  expect(asked, "nothing goes while words are open").toHaveLength(0);
  await expect(words).toHaveText("Half a new head");
  await press(button(page, "Done"), touch);
  await expect.poll(() => asked.length).toBe(1);
  expect(asked[0]).toMatchObject({ ask: "put this here", tappedNow: true, tapped: await demoHeadline(page).evaluate((node) => (node.closest("[data-hl-b]")!.getAttribute("data-hl-b") !== null ? `/blocks/${node.closest("[data-hl-b]")!.getAttribute("data-hl-b")}/content${(node.closest("[data-hl-f]") ?? node.querySelector("[data-hl-f]"))!.getAttribute("data-hl-f")}` : "")) });
});

test("what is typed in the box is lost by no other button: an answer to tap, Change my ask, and a message that failed", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await open(page, browserName);
  const asked = sent(page, "ask");
  await say(page, "which days did I say?", touch);
  await expect(newestTurn(page).getByRole("button", { name: "Tuesday and Wednesday" })).toBeVisible();
  await addPhotos(page, touch, "New oven.jpg");
  await expect(editorHost(page).locator('[data-state="ready"]')).toHaveCount(1);
  await askBox(page).fill("and the phone number");
  await replies(rig, () => [["ask_owner", { question: "Which heading?", options: [] }]]);
  await press(newestTurn(page).getByRole("button", { name: "Tuesday and Wednesday" }), touch);
  await expect(newestTurn(page)).toContainText("Which heading?");
  expect(asked[1]).toMatchObject({ ask: "Tuesday and Wednesday" });
  expect(asked[1]!.photos).toBeUndefined();
  await expect(askBox(page)).toHaveValue("and the phone number");
  await expect(editorHost(page).locator('[data-state="ready"]')).toHaveCount(1);
  // Change my ask puts the old ask before what is there.
  await page.route("**/owner/edit/ask", (route) => route.abort());
  await press(button(page, "Remove New oven.jpg"), touch);
  await say(page, "the first heading", touch);
  await expect(newestTurn(page)).toContainText("That didn't go through.", { timeout: 20_000 });
  await askBox(page).fill("in blue");
  await press(button(page, "Change my ask"), touch);
  await expect(askBox(page)).toHaveValue("which days did I say? Tuesday and Wednesday the first heading\nin blue");
});

test("a photo that was still on its way when the page was left is told of on the next one, beside the words", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await onHome(page, context, browserName);
  await holdUploads(page);
  await addPhotos(page, touch, "New oven.jpg");
  await askBox(page).fill("use this at the top");
  await press(button(page, "Send"), touch);
  await expect(editorHost(page).getByText("Your photos are on their way.").filter({ visible: true }).first()).toBeVisible();
  await page.reload();
  await expect(askBox(page)).toHaveValue("use this at the top");
  await expect(editorHost(page).getByText("Your photo didn't get here before the page changed. Add it again, then press Send.").filter({ visible: true }).first()).toBeVisible();
});

test("a photo's words that could not be saved are still in their box", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await open(page, browserName);
  await addPhotos(page, touch, "New oven.jpg");
  await expect(editorHost(page).locator('[data-state="ready"]')).toHaveCount(1);
  const { pageOf } = (await rigs()) as unknown as { pageOf(body: unknown): { sections: { photos?: { photo: string }[] }[] } };
  const asked = sent(page, "ask");
  await replies(rig, (body) => [["set_photo", { photo: pageOf(body).sections.flatMap((section) => section.photos ?? [])[0]!.photo, file: String((asked.at(-1)!.photos as string[])[0]), description: "", shows: "same" }]]);
  await say(page, "use this one in the part below it", touch);
  const answer = chat(page).getByLabel("Your answer");
  await answer.fill("A steel oven full of loaves");
  await page.route("**/owner/edit/ask/do", (route) => route.abort());
  await press(button(page, "Use these words"), touch);
  await expect(newestTurn(page)).toContainText("Couldn't reach the site.");
  await expect(answer).toHaveValue("A steel oven full of loaves");
  await page.unroute("**/owner/edit/ask/do");
  await press(button(page, "Use these words"), touch);
  await expect(page.locator('img[alt="A steel oven full of loaves"]')).toHaveCount(1);
});

test("a change that lands while the next message is typed leaves the keyboard in the box", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  let release = (): void => undefined;
  const held = new Promise<void>((go) => { release = go; });
  await page.route("**/owner/edit/ask", async (route) => { await held; await route.fallback(); });
  await askAbout(page, demoHeadline(page), touch, "make this shorter");
  await expect(newestTurn(page)).toContainText("Asking the AI");
  await askBox(page).focus();
  await page.keyboard.type("and then ");
  release();
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  if (touch) await expect(page.getByRole("region", { name: "What changed" })).toBeVisible();
  await expect(askBox(page)).toBeFocused();
  await page.keyboard.type("the photo");
  await expect(askBox(page)).toHaveValue("and then the photo");
});

/** An ask that is said back first gets its Do it. */
async function saidYes(page: Page, touch: boolean): Promise<void> {
  await expect(editorHost(page).locator('[data-turn="sending"]')).toHaveCount(0);
  if (await button(page, "Do it").isVisible()) await press(button(page, "Do it"), touch);
}
/** Where an edge of `thing` stands between the site's own bar and the editor's, from 0 (at the top) to 1. */
const standsAt = (thing: Locator, edge: "top" | "bottom"): Promise<number> => thing.evaluate((node, side) => {
  const bar = document.getElementById("hl-edit-host")!.shadowRoot!.querySelector(".bar")!.getBoundingClientRect().top;
  const top = document.querySelector("header")!.getBoundingClientRect().bottom;
  return (node.getBoundingClientRect()[side] - Math.max(0, top)) / (bar - Math.max(0, top));
}, edge);

test("after something is taken out, by an ask or by plain words, the page shows the place where it stood", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  test.setTimeout(60_000);
  const rig = await open(page, browserName);
  const faq = page.locator('[data-block="faq"]');
  const text = page.locator('[data-block="photo-text"]');
  const near = (thing: Locator): Promise<void> => expect.poll(async () => { const at = await standsAt(thing, "top"); return at >= -0.02 && at < 0.4; }, { message: "near the top of what shows" }).toBe(true);
  /** It was the last part: the end of the one above it, never the foot of the page alone. */
  const ends = (thing: Locator): Promise<void> => expect.poll(() => standsAt(thing, "bottom"), { message: "the end of the part above" }).toBeGreaterThan(0.25);
  // Taller than the screen, as a part with a photo is on a phone.
  const add = async (after: number): Promise<void> => {
    await replies(rig, () => [["add_section", { design: "prose/default", after, words: [{ name: "heading", text: "Wedding cakes", target: "" }, ...[1, 2, 3, 4].map((n) => ({ name: `paragraphs/${n}/text`, text: "Ask about a cake for your day, with as many guests as you like, and what it should taste of. ".repeat(4).trim(), target: "" }))] }]]);
    if (touch && (await button(page, "Done").count())) await press(button(page, "Done"), touch);
    await say(page, "add a part about wedding cakes", touch);
    await expect(page.getByRole("heading", { name: "Wedding cakes" })).toBeVisible();
  };
  await add(3);
  // A part that was never published leaves nothing behind: the page would stay at its foot.
  await replies(rig, () => [["section", { section: 4, do: "remove", to: 0, side: "none", design: "" }]]);
  await say(page, "take it out again", touch);
  await saidYes(page, touch);
  await expect(page.getByRole("heading", { name: "Wedding cakes" })).toHaveCount(0);
  await ends(faq);
  // The same by its own words, which ask no AI; what stands there now comes to the top.
  await add(2);
  if (touch) await press(button(page, "Done"), touch);
  else await page.keyboard.press("Escape");
  await askAbout(page, page.getByRole("heading", { name: "Wedding cakes" }), touch, "take this out");
  await expect(page.getByRole("heading", { name: "Wedding cakes" })).toHaveCount(0);
  await near(faq);
  // A published part leaves its strip there, with Take back.
  await replies(rig, () => [["section", { section: 2, do: "remove", to: 0, side: "none", design: "" }]]);
  await say(page, "take out the part with the photo", touch);
  await saidYes(page, touch);
  await expect(text).toBeHidden();
  await near(page.locator("[data-hl-strip]").filter({ has: page.getByRole("button", { name: /^Take back/ }) }).first());
});

test("Start over says the changes are safe, and only once the Worker has forgotten the conversation", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const said = (words: string): Locator => editorHost(page).getByText(words, { exact: true }).filter({ visible: true }).first();
  await say(page, "make this shorter", touch);
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  if (touch) await seeChat(page, touch);
  // It does not get through: the conversation is still there, here as it is there.
  await page.route("**/owner/edit/ask/clear", (route) => route.abort());
  await press(button(page, "Start over"), touch);
  await expect(said("Starting over didn't go through, so the conversation is still here. Try again.")).toBeVisible();
  await expect(chat(page).locator("[data-turn]")).toHaveCount(1);
  await page.unroute("**/owner/edit/ask/clear");
  // The page was read just before the conversation was cleared, and that answer comes after it.
  const before = await page.evaluate(async () => (await (await fetch("/owner/edit/state?path=%2Fedit-demo")).json()) as Record<string, unknown>);
  await press(button(page, "Start over"), touch);
  await expect(said("Started over. Your changes are still here.")).toBeVisible();
  let read = 0;
  await page.route("**/owner/edit/state?*", (route) => { read += 1; return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(before) }); }, { times: 1 });
  await page.keyboard.press("Escape");
  await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect.poll(() => read).toBe(1);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(button(page, "See chat")).toHaveCount(0);
});

test("a change taken back stays taken back in the chat, wherever Undo was pressed, and Redo brings its words again", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  await say(page, "make this shorter", touch);
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  if (touch) await seeChat(page, touch);
  await press(chat(page).locator('[data-act="chat-undo"]'), touch);
  // The answer stays as it was, and that it was taken back is its last line.
  await expect(newestTurn(page)).toContainText(/Changed: [^]+Undid: /);
  await expect(chat(page).locator('[data-act="chat-undo"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await fromChanges(page, /^Redo/, touch);
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  await closeChanges(page);
  await seeChat(page, touch);
  await expect(newestTurn(page)).toContainText("Changed: ");
  await expect(newestTurn(page)).not.toContainText("Undid");
  await page.keyboard.press("Escape");
  await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect(demoHeadline(page)).not.toHaveText("A shorter headline");
  // The page is read again after any other change, with the Worker's own copy of the conversation in it.
  await changeWords(page, page.locator('[data-block="faq"] [data-hl-f="/items/0/question"]').first(), touch, "When are you open?");
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await seeChat(page, touch);
  // The answer stays as it was, and that it was taken back is its last line.
  await expect(newestTurn(page)).toContainText(/Changed: [^]+Undid: /);
  await expect(chat(page).locator('[data-act="chat-undo"]')).toHaveCount(0);
});

test("what goes wrong is said where the owner is: an Undo that failed, and a Do it with the chat closed", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await open(page, browserName);
  const heard = editorHost(page).locator("[aria-live], [role=status], [role=alert]");
  await say(page, "make this shorter", touch);
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  if (touch) await seeChat(page, touch);
  await page.route("**/owner/edit/history", (route) => route.abort());
  await press(chat(page).locator('[data-act="chat-undo"]'), touch);
  await expect(newestTurn(page)).toContainText("Couldn't reach the site.");
  await expect(heard.filter({ hasText: "Couldn't reach the site." }).first()).toBeAttached();
  await page.unroute("**/owner/edit/history");

  await replies(rig, () => [["section", { section: 2, do: "remove", to: 0, side: "none", design: "" }], ["section", { section: 3, do: "hide", to: 0, side: "none", design: "" }]]);
  await say(page, "take the second part out and hide the third", touch);
  await expect(button(page, "Do it")).toBeVisible();
  let fail = (): void => undefined;
  const held = new Promise<void>((go) => { fail = go; });
  await page.route("**/owner/edit/ask/do", async (route) => { await held; await route.abort(); });
  await press(button(page, "Do it"), touch);
  await page.keyboard.press("Escape");
  const line = editorHost(page).locator(".chatline");
  await expect(line).toContainText("Making your changes");
  fail();
  await expect(line).toContainText("Couldn't reach the site.");
  await expect(line).not.toContainText("Making your changes");
});
