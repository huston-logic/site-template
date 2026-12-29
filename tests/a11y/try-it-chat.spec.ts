import { mkdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { askAbout, askBox, axeClean, changeWords, chat, chooseFile, demoHeadline, editorHost, expectNoWrites, isTouch, newestTurn, openLiveDemo, openTryDemo, press, say, seeChat, watch } from "./edit-sheet-support";

// The demo's twin of the conversation (edit-mode-chat.spec.ts): the same box and the same screen, answered in the tab. With the
// demo's AI off a message gets a prepared answer; with it on the tab sends the visitor's own last messages along.
const SHOTS = process.env.SHOTS;
const PICTURE = readFileSync("public/images/examples/vase-and-pears.jpg");
async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}
const button = (page: Page, name: string) => editorHost(page).getByRole("button", { name, exact: true });
const bar = (page: Page) => page.getByRole("region", { name: "Edit mode demo" });
async function open(page: Page, browserName: string, types: string[] = ["photo-text", "faq"]): Promise<void> {
  await openTryDemo(page, browserName, types);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await expect(askBox(page)).toBeVisible();
}

test("a sentence with no prepared answer says what a real site does and offers the samples; a sample is a message like any other", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const seen = watch(page);
  await say(page, "Paint the front door blue", touch);
  await expect(newestTurn(page)).toContainText("On your own site, this asks the AI. Here, try a sample:");
  await axeClean(page);
  await shot(page, "demo-samples");
  await press(chat(page).getByRole("button", { name: /^Make the whole page friendlier/ }), touch);
  await expect(newestTurn(page)).toContainText("Make the whole page friendlier");
  await expect(newestTurn(page).getByText("Sample", { exact: true })).toBeVisible();
  await expect(button(page, "Build")).toBeVisible();
  await shot(page, "demo-say-back");
  await press(button(page, "Build"), touch);
  await expect(demoHeadline(page)).toHaveText("Welcome. Glad you're here.");
  if (touch) await seeChat(page, touch);
  await expect(chat(page).locator("[data-turn]")).toHaveCount(2);
  await expect(newestTurn(page)).toContainText("in this demo only");
  await shot(page, "demo-built");
  expectNoWrites(seen);
});

test("a sentence that names a job offers that job", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName, ["faq"]);
  await say(page, "change our instagram", touch);
  await expect(newestTurn(page)).toContainText("You can also do it yourself:");
  await expect(newestTurn(page).locator('[data-act="own-job"]')).toBeVisible();
});

test("a photo in the demo: its place is asked for, its words after it, and it is on the page without leaving the browser", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const seen = watch(page);
  const chooser = page.waitForEvent("filechooser");
  await press(button(page, "Add photo"), touch);
  await chooseFile(page, await chooser, { name: "New oven.jpg", mimeType: "image/jpeg", buffer: PICTURE });
  await expect(editorHost(page).getByRole("button", { name: "Remove New oven.jpg" })).toBeVisible();
  await press(button(page, "Send"), touch);
  await expect(newestTurn(page)).toContainText("It's in your files. Where should it go?");
  await shot(page, "demo-photo-places");
  await press(newestTurn(page).getByRole("group").getByRole("button").first(), touch);
  await expect(newestTurn(page)).toContainText("What does the photo show?");
  await chat(page).getByLabel("Your answer").fill("A steel oven full of loaves");
  await press(button(page, "Use these words"), touch);
  await expect(page.locator('img[alt="A steel oven full of loaves"]')).toHaveCount(1);
  // On a phone the note says it, and its own See chat takes the place of the bar's.
  if (touch) await expect(page.getByRole("region", { name: "What changed" })).toContainText("Changed: Photo on Try demo is now your photo “New oven”");
  if (touch) await seeChat(page, touch);
  await expect(newestTurn(page)).toContainText("Changed: Photo on Try demo is now your photo “New oven”, in this demo only.");
  expectNoWrites(seen);
});

test("a reload keeps the conversation, and Reset forgets it with the changes", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.goto("/blocks/sample?try-it");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  void browserName;
  await say(page, "Paint the front door blue", touch);
  await expect(newestTurn(page)).toContainText("On your own site, this asks the AI.");
  await page.reload();
  await expect(bar(page)).toBeVisible();
  await press(button(page, "See chat"), touch);
  await expect(chat(page).getByText("Paint the front door blue")).toBeVisible();
  await page.keyboard.press("Escape");
  await press(button(page, "Reset"), touch);
  const sure = page.getByRole("dialog").getByRole("button", { name: /^(Reset|Discard)/ });
  if (await sure.count()) await press(sure.first(), touch);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("hl-ask-chat"))).toBeNull();
});

test("with the demo's AI on: the tab sends the visitor's own last messages, and the answer is a message of the same conversation", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const asked: Record<string, unknown>[] = [];
  await openLiveDemo(page, browserName, (body) => {
    asked.push(body);
    return asked.length === 1 ? { outcome: "question", question: "Which days are you closed?" } : { outcome: "cannot", reason: "That needs a new kind of section." };
  });
  await askAbout(page, page.locator("h1 [data-hl-f], h1[data-hl-f]").first(), touch, "say when we are closed");
  await expect(newestTurn(page)).toContainText("Which days are you closed?");
  await say(page, "Mondays", touch);
  await expect(newestTurn(page)).toContainText("That needs a new kind of section.");
  expect(asked[1]).toMatchObject({ ask: "Mondays", earlier: { ask: "say when we are closed", question: "Which days are you closed?" }, turns: [{ ask: "say when we are closed", reply: "Which days are you closed?" }] });
  await axeClean(page);
  await shot(page, "demo-live");
});

test("the demo's bar is two rows at 390, before the first change and with changes waiting", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "a phone's width");
  await open(page, browserName);
  await page.setViewportSize({ width: 390, height: 844 });
  const rows = () => bar(page).getByRole("button").evaluateAll((nodes) => new Set(nodes.filter((n) => n.getClientRects().length > 0 && !n.closest(".over")).map((n) => Math.round(n.getBoundingClientRect().bottom / 10))).size);
  expect(await rows()).toBeLessThanOrEqual(2);
  for (const [at, pointer] of ["/heading", "/items/0/question", "/items/1/question"].entries()) {
    await changeWords(page, page.locator(`[data-block="faq"] [data-hl-f="${pointer}"]`), true, `New words ${at + 1}`);
    await expect(bar(page).getByText(at === 0 ? "1 change" : `${at + 1} changes`, { exact: true })).toBeVisible();
  }
  expect(await rows()).toBeLessThanOrEqual(2);
  await expect(button(page, "Publish")).toBeInViewport({ ratio: 1 });
});

test("the first look at the chat starts at its first words, on a small phone too", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "a phone's width");
  await page.setViewportSize({ width: 320, height: 480 });
  await open(page, browserName);
  await press(button(page, "Send"), true);
  await expect(chat(page).getByText(/^Say what you want to change, in your own words\./)).toBeInViewport({ ratio: 1 });
  expect((await chat(page).getByRole("heading", { name: "Ask", exact: true }).boundingBox())!.x).toBeCloseTo((await chat(page).getByText(/^Say what you want/).boundingBox())!.x, 0);
});

test("a heading below the top part is a section heading in Undo's words, as the owner's is", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const heading = page.locator('[data-block="faq"] [data-hl-f="/heading"]').first();
  await changeWords(page, heading, touch, "What people ask");
  await expect(button(page, "Undo: section heading on Try demo").first()).toBeAttached();
  await changeWords(page, demoHeadline(page), touch, "Made with care");
  await expect(button(page, "Undo: headline on Try demo").first()).toBeAttached();
});

test("the demo's AI: a message whose answer is lost is sent once, and says so with Try again", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openLiveDemo(page, browserName, { outcome: "question", question: "Which days are you closed?" });
  let posts = 0;
  let lost: "abort" | "hold" = "abort";
  await page.route("**/api/try-it/ask", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    posts += 1;
    if (lost === "abort") await route.abort();
  });
  await say(page, "say when we are closed", touch);
  await expect(newestTurn(page)).toContainText("That didn't go through.");
  await expect(button(page, "Try again")).toBeVisible();
  await page.waitForTimeout(4000);
  expect(posts, "each time it is sent counts as one of the visitor's asks").toBe(1);
  // A page left before the answer came does not ask again by itself either.
  lost = "hold";
  await press(button(page, "Try again"), touch);
  await expect.poll(() => posts).toBe(2);
  await page.reload();
  await expect(bar(page)).toBeVisible();
  await seeChat(page, touch);
  await expect(button(page, "Try again")).toBeVisible();
  expect(posts).toBe(2);
});
