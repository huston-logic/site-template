import { expect, test, type Locator } from "@playwright/test";
import { askAbout, askBox, axeClean, changeWords, chat, demoHeadline, editorHost, fromChanges, isTouch, newestTurn, press, say, seeChat } from "./edit-sheet-support";
import { bar, button, onHome, open, PICTURE, sent } from "./chat-support";

// The owner's conversation, reached: from another device, by keyboard, by ear, in a very short window, and left behind by Exit
// (docs/EDITING.md, "The conversation on the screen").

test("a message another device is still sending is followed here, and the keyboard keeps See chat when its answer comes", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const question = page.locator('[data-block="faq"] [data-hl-f="/items/0/question"]').first();
  await changeWords(page, question, touch, "When are you open?");
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  const running = { id: "from-the-other-phone", ask: "say when we are closed", page: "/edit-demo", photos: [] };
  let posts = 0;
  let ready = false;
  const state = await page.evaluate(async () => (await (await fetch("/owner/edit/state?path=%2Fedit-demo")).json()) as { ask: Record<string, unknown> });
  await page.route("**/owner/edit/state?*", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...state, ask: { ...state.ask, thread: [], running } }) }), { times: 1 });
  await page.route("**/owner/edit/ask", (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ id: running.id, ask: running.ask });
    posts += 1;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(ready ? { ok: true, outcome: "question", message: "Which days are you closed?", question: "Which days are you closed?" } : { ok: true, outcome: "running", message: "Still working on it." }) });
  });
  // Any change reads the page again, and the conversation with it.
  await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect.poll(() => posts, { message: "it is asked for by its id" }).toBeGreaterThan(0);
  const line = editorHost(page).locator(".chatline");
  await expect(line).toContainText("Asking the AI");
  await line.getByRole("button", { name: "See chat" }).focus();
  ready = true;
  await expect(line).not.toContainText("Asking the AI", { timeout: 10_000 });
  await expect(line.getByRole("button", { name: "See chat" })).toBeFocused();
  await seeChat(page, touch);
  await expect(newestTurn(page)).toContainText("Which days are you closed?");
  await expect(chat(page).getByText(running.ask)).toBeVisible();
});

test("a message brought along to this page is sent once what is open is closed, however long that takes", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const asked = sent(page, "ask");
  await press(button(page, "Quick changes"), touch);
  await page.evaluate(() => sessionStorage.setItem("hl-ask-later", JSON.stringify({ page: "/edit-demo", at: Date.now(), ask: "make this shorter", photos: [] })));
  await page.waitForTimeout(400);
  expect(asked).toHaveLength(0);
  await page.keyboard.press("Escape");
  await expect.poll(() => asked.map((body) => body.ask)).toEqual(["make this shorter"]);
});

test("in a very short window a message shows, Send is whole, and the photos do not push it out", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  await say(page, "make this shorter", touch);
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  if (touch) await seeChat(page, touch);
  const chooser = page.waitForEvent("filechooser");
  await press(button(page, "Add photo"), touch);
  await (await chooser).setFiles([{ name: "oven.jpg", mimeType: "image/jpeg", buffer: PICTURE }]);
  await expect(button(page, "Remove oven.jpg")).toBeVisible();
  await askBox(page).fill("Put this one beside the words about bread, please, and say below it when the oven is lit and who looks after it on a Sunday");
  // 1280 by 1024 at 400% zoom, a phone on its side, and a small phone with its keyboard up.
  for (const [width, height] of [[320, 256], [844, 390], [360, 300]] as const) {
    await page.setViewportSize({ width, height });
    const at = `at ${width} by ${height}`;
    await expect(button(page, "Send"), at).toBeInViewport({ ratio: 1 });
    await expect.poll(async () => (await chat(page).locator(".sbody").boundingBox())!.height, { message: `the messages have room ${at}` }).toBeGreaterThanOrEqual(56);
    const shown = await button(page, "Send").evaluate((node) => { const r = node.getBoundingClientRect(); const top = (node.getRootNode() as ShadowRoot).elementFromPoint(r.left + r.width / 2, r.bottom - 6); return !!top && node.contains(top); });
    expect(shown, `nothing lies over Send ${at}`).toBe(true);
    const wide = await chat(page).evaluate((node) => node.scrollWidth - node.clientWidth);
    expect(wide, `no sideways scroll ${at}`).toBeLessThanOrEqual(0);
  }
});

const described = (thing: Locator): Promise<string> => thing.evaluate((node) => (node.getAttribute("aria-describedby") ?? "").split(" ").map((id) => (node.getRootNode() as ShadowRoot).getElementById(id)?.textContent ?? "").join(" "));

test("the conversation can be scrolled by keyboard, a focused line shows it, and what a heading stands for is read with it", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  await askAbout(page, demoHeadline(page), touch, "make this shorter");
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  if (touch) await seeChat(page, touch);
  const messages = chat(page).getByRole("group", { name: "Your conversation" });
  await messages.focus();
  await expect(messages).toBeFocused();
  expect(await messages.evaluate((node) => node.classList.contains("sbody"))).toBe(true);
  await axeClean(page);
  // An answer that did not come says why.
  let release = (): void => undefined;
  const held = new Promise<void>((go) => { release = go; });
  await page.route("**/owner/edit/ask", async (route) => { await held; await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: false, outcome: "unavailable", message: "The AI is busy right now. Try again in a minute." }) }); });
  await askBox(page).fill("make this longer");
  await page.keyboard.press("Enter");
  const asking = newestTurn(page).locator(".asking");
  await asking.focus();
  await page.keyboard.press("Shift");
  expect(await asking.evaluate((node) => getComputedStyle(node).outlineStyle), "a sighted person sees where the keyboard is").not.toBe("none");
  release();
  const lost = newestTurn(page).locator(".sayfirst");
  await expect(lost).toHaveText("That didn't go through.");
  await expect(lost).toBeFocused();
  expect(await described(lost)).toContain("The AI is busy right now.");
  // Part of it was done, and the rest asks for a yes: both are read with the heading.
  await page.unroute("**/owner/edit/ask");
  await page.route("**/owner/edit/ask", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, outcome: "say-back", message: "That is a lot for one go, so I did the first part. 1 more thing is left:", did: ["Changed: headline on Edit demo"], lines: ["Take out the questions"], held: "h1" }) }));
  await button(page, "Try again").focus();
  await page.keyboard.press("Enter");
  const yes = newestTurn(page).getByText("Here is what will change:");
  await expect(yes).toBeFocused();
  expect(await described(yes)).toMatch(/I did the first part\..*Changed: headline on Edit demo.*Take out the questions/);
});

test("Exit takes the conversation out of this browser, with what was in the box", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await onHome(page, context, browserName);
  await say(page, "make this shorter", touch);
  // The answer has landed: from then on Exit is in Your changes.
  await expect(bar(page).getByRole("button", { name: "1 change", exact: true })).toBeAttached();
  await askBox(page).fill("something half said");
  if (await page.locator("dialog[open]").count()) await page.keyboard.press("Escape");
  // A phone's keyboard is put away.
  await askBox(page).evaluate((node) => (node as HTMLElement).blur());
  await expect.poll(() => page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith("hl-ask")).length)).toBeGreaterThan(0);
  await fromChanges(page, "Exit", touch);
  await expect(page.locator("#hl-edit-host")).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith("hl-ask")))).toEqual([]);
});
