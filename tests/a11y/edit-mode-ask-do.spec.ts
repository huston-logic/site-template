import { mkdirSync } from "node:fs";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { activate, assets, axeClean, headline, HEADLINE_LABEL, openAsk, ownerSession, pageFiles, sheet, type OwnerRig } from "./edit-sheet-support";

// Ask for anything, the screens (docs/superpowers/plans/2026-12-27-edit-mode-build-13-pr5.md, B5b), against the real Worker
// routes with the rig's scripted fake AI: a held ask said back, its one blank, the parts no step can do, a question with chips.
const SHOTS = process.env.SHOTS;
const NAMED = "We're closing early this Saturday, and add a button under 'Try it now' that takes people to the demo.";
const HEADING = "Try it now";

/** Home with its second section headed "Try it now", as the named sentence needs. */
function pages(): Record<string, string> {
  const files = pageFiles();
  const home = JSON.parse(files["src/content/pages/home.json"]!) as { blocks: { content: Record<string, unknown> }[] };
  home.blocks[1]!.content.heading = HEADING;
  return { ...files, "src/content/pages/home.json": JSON.stringify(home) };
}

type Extra = Parameters<typeof ownerSession>[4];
async function start(page: Page, context: BrowserContext, browserName: string, options: Extra = {}): Promise<OwnerRig> {
  const rig = await ownerSession(page, context, browserName, pages(), { ai: {}, assets, ...options });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
  return rig;
}

const touchOf = (testInfo: { project: { name: string } }): boolean => testInfo.project.name !== "desktop";
const button = (view: Locator, name: string): Locator => view.getByRole("button", { name, exact: true });
async function ask(page: Page, words: string, touch: boolean): Promise<Locator> {
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  const view = sheet(page);
  await view.getByLabel("Ask for a change").fill(words);
  await activate(page, button(view, "Ask AI"), touch);
  return view;
}
async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
  await page.setViewportSize(size);
}

test("the named sentence: said back with both steps and one time, and a tap on a time makes both as one step", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  const rig = await start(page, context, browserName);
  const view = await ask(page, NAMED, touch);
  const head = view.locator(".sayhead");
  await expect(head).toHaveText("Here is what will change:");
  await expect(head).toBeFocused();
  await expect(view.locator("#hl-ask-lines li")).toHaveCount(2);
  await expect(view.locator("#hl-ask-lines")).toContainText(HEADING);
  const times = view.getByRole("group", { name: /^What time do you close on / });
  await expect(times.getByRole("button")).toHaveCount(4);
  await expect(times.getByRole("button").first()).toHaveText(/^\d{1,2}:\d\d [ap]m$/);
  await expect(view.getByLabel("Or type a time")).toBeVisible();
  await expect(button(view, "Do it")).toHaveCount(0);
  await expect(view.getByLabel("Ask for a change")).toHaveValue(NAMED);
  await expect(button(view, "Change my ask")).toBeVisible();
  await expect(button(view, "Cancel")).toBeVisible();
  await axeClean(page);
  await shot(page, "1-say-back-named");
  await times.getByRole("button").first().scrollIntoViewIfNeeded();
  await shot(page, "2-time-question");

  const calls = rig.requests.length;
  const chip = times.getByRole("button").nth(3);
  if (touch) await chip.tap();
  else {
    // The keyboard reaches the chips by Tab from the heading.
    for (let n = 0; n < 4; n++) await page.keyboard.press("Tab");
    await expect(chip).toBeFocused();
    await page.keyboard.press("Enter");
  }
  await expect(view).toBeHidden();
  await expect(page.getByRole("region", { name: "What changed" })).toContainText("Changed: ");
  expect(rig.requests.length).toBe(calls);
  await page.getByRole("region", { name: "What changed" }).getByRole("button", { name: "Undo" }).click();
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText(/Undid: \d+ changes you asked for\./)).toBeAttached();
  await expect(bar.getByText("No changes yet")).toBeVisible();
});

test("Change my ask puts the words back, and Escape lets the held ask go", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  await start(page, context, browserName);
  const done: string[] = [];
  page.on("request", (request) => {
    const found = /\/owner\/edit\/ask\/(do|cancel)$/.exec(request.url());
    if (found) done.push(found[1]!);
  });
  const view = await ask(page, NAMED, touch);
  await activate(page, button(view, "Change my ask"), touch);
  await expect(view.getByLabel("Ask for a change")).toBeFocused();
  await expect(view.getByLabel("Ask for a change")).toHaveValue(NAMED);
  await expect(view.locator(".sayhead")).toBeHidden();
  await expect.poll(() => done).toEqual(["cancel"]);
  await activate(page, button(view, "Ask AI"), touch);
  await expect(view.locator(".sayhead")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(view).toBeHidden();
  await expect.poll(() => done).toEqual(["cancel", "cancel"]);
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
});

test("a part left over: what changed, the part, and one way to a person with only that part", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  await start(page, context, browserName);
  const view = await ask(page, "make this punchier and also add online ordering", touch);
  // Two parts from a tap on the headline: one lands, one is left.
  const head = view.locator(".sayhead");
  if ((await head.textContent()) === "Here is what will change:") await activate(page, button(view, "Do it"), touch);
  await expect(head).toHaveText("I couldn't do 1 part:");
  await expect(head).toBeFocused();
  await expect(view.getByText("Online ordering needs to be set up by a person.")).toBeVisible();
  await expect(view.getByRole("button", { name: /person|Huston Logic|Build/ })).toHaveCount(1);
  await expect(button(view, "Send to a person")).toHaveAccessibleDescription("Goes to Grant at Huston Logic. He replies by email within two business days.");
  await axeClean(page);
  await shot(page, "3-partial-one-part-left");
  await activate(page, button(view, "Send to a person"), touch);
  await expect(sheet(page, "Send to a person").getByLabel("What do you need? Say it in your own words.")).toHaveValue("Online ordering needs to be set up by a person.");
});

test("nothing could be done: never a bare can't, and the person route takes the part", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  await start(page, context, browserName);
  const view = await ask(page, "let people book online", touch);
  await expect(view.locator(".sayhead")).toHaveText("I couldn't do 1 part:");
  await expect(view.getByText("Booking online needs to be set up by a person.")).toBeVisible();
  await expect(view.getByLabel("Ask for a change")).toHaveValue("let people book online");
  await expect(view.getByRole("button", { name: /person|Huston Logic|Build/ })).toHaveCount(1);
  await axeClean(page);
  await shot(page, "4-nothing-person");
  await activate(page, button(view, "Send to a person"), touch);
  const person = sheet(page, "Send to a person");
  await activate(page, button(person, "Send to a person"), touch);
  await expect(person.getByRole("status")).toContainText("Sent to Huston Logic.");
});

test("a part that needs building, with builds on: Build it for me first, then the person", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  const runnerPath = "../../worker/editor/edit-mode/ask/big-build";
  const { mockRunner } = (await import(runnerPath)) as { mockRunner(): unknown };
  await start(page, context, browserName, { ai: { bigAsks: { perMonth: 2 } }, bigRunner: mockRunner() });
  const view = await ask(page, "add a countdown clock to the holiday", touch);
  await expect(view.locator(".sayhead")).toHaveText("I couldn't do 1 part:");
  const build = button(view, "Build it for me");
  const person = button(view, "Send to a person");
  await expect(build).toBeVisible();
  expect((await build.boundingBox())!.y).toBeLessThan((await person.boundingBox())!.y);
  await axeClean(page);
  await shot(page, "5-build-first");
  await activate(page, build, touch);
  await expect(view.getByRole("group", { name: "Your build" })).toBeVisible();
});

test("a question back has its answers on chips, and a chip answers it", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  await start(page, context, browserName);
  const view = await ask(page, "which days should it say?", touch);
  const question = view.locator("#hl-ask-question");
  await expect(question).toHaveText("Which days are you closed?");
  await expect(question).toBeFocused();
  const answers = view.getByRole("group", { name: "Which days are you closed?" });
  await expect(answers.getByRole("button")).toHaveText(["Monday", "Tuesday and Wednesday"]);
  await axeClean(page);
  await shot(page, "6-question-chips");
  await activate(page, answers.getByRole("button", { name: "Monday", exact: true }), touch);
  await expect(view).toBeHidden();
  await expect(headline(page)).toHaveText("Closed on the days you named");
});

test("an ask from a tapped phone number says which words were tapped, and typing them by tap asks nothing", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  const rig = await start(page, context, browserName);
  const phone = page.locator('footer [data-hl-doc="settings:business"] [data-hl-f="/phone"]').first();
  await openAsk(page, phone, touch, /phone/i);
  const view = sheet(page);
  expect(rig.requests.length).toBe(0);
  const sent = page.waitForRequest((request) => request.url().endsWith("/owner/edit/ask"));
  await view.getByLabel("Ask for a change").fill("make this shorter");
  await activate(page, button(view, "Ask AI"), touch);
  expect((await sent).postDataJSON()).toMatchObject({ tapped: "settings:business/phone" });
});
