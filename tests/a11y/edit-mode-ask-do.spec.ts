import { mkdirSync } from "node:fs";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { activate, answerRoom, askAbout, askBox, assets, axeClean, chat, headline, HEADLINE_LABEL, newestTurn, ownerSession, pageFiles, ringWhole, say, seeChat, sheet, withHeadline, type OwnerRig } from "./edit-sheet-support";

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
  // Regular hours, so "closing early" can offer four times, and a phone number to tap.
  const hours = Object.fromEntries(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((day) => [day, { opens: "09:00", closes: "17:00" }]));
  const business = { name: "Example Shop", phone: "(555) 010-0143", email: "hello@example.com", address: [], hours, social: [], listings: [], staffedLocation: false };
  return { ...files, "src/content/pages/home.json": JSON.stringify(home), "src/content/business.json": JSON.stringify(business) };
}

type Extra = Parameters<typeof ownerSession>[4];
async function start(page: Page, context: BrowserContext, browserName: string, options: Extra = {}, words = ""): Promise<OwnerRig> {
  const rig = await ownerSession(page, context, browserName, words ? withHeadline(pages(), words) : pages(), { ai: {}, assets, ...options });
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
  return rig;
}

const touchOf = (testInfo: { project: { name: string } }): boolean => testInfo.project.name !== "desktop";
const button = (view: Locator, name: string): Locator => view.getByRole("button", { name, exact: true });
/** Taps the headline, asks about it, and gives back the conversation. */
async function ask(page: Page, words: string, touch: boolean): Promise<Locator> {
  await askAbout(page, headline(page), touch, words, HEADLINE_LABEL);
  return chat(page);
}
/** A change with nothing to point at on this page: a line over the bar on a phone, the reply beside a desktop's page. */
async function landedLine(page: Page, touch: boolean): Promise<void> {
  if (touch) await expect(chat(page)).toBeHidden();
  await expect(touch ? page.getByRole("region", { name: "Edit mode" }) : newestTurn(page)).toContainText("Changed: ");
}
/** A change landed: on a phone the conversation makes room for the page and a note says what changed; beside a desktop's page the reply does. */
async function landed(page: Page, touch: boolean): Promise<void> {
  if (touch) await expect(chat(page)).toBeHidden();
  await expect(touch ? page.getByRole("region", { name: "What changed" }) : newestTurn(page)).toContainText("Changed: ");
}
async function shot(page: Page, name: string, into?: Locator): Promise<void> {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  if (into) await into.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
  await page.setViewportSize(size);
}

test("the named sentence: said back with both steps and one time, and a tap on a time makes both as one step", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  const rig = await start(page, context, browserName, { site: { tryIt: true } as Record<string, boolean> });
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
  await expect(askBox(page)).toBeInViewport({ ratio: 1 });
  await expect(times.getByRole("button").first()).toBeInViewport();
  await expect(button(view, "Change my ask")).toBeVisible();
  await expect(button(view, "Cancel")).toBeVisible();
  await axeClean(page);
  await shot(page, "1-say-back-named");
  await shot(page, "2-time-question", button(view, "Cancel"));

  const asked = (rig as unknown as { requests: unknown[] }).requests;
  const calls = asked.length;
  const chip = times.getByRole("button").nth(3);
  if (touch) await chip.tap();
  else {
    // The keyboard reaches the chips by Tab from the heading.
    for (let n = 0; n < 4; n++) await page.keyboard.press("Tab");
    await expect(chip).toBeFocused();
    await page.keyboard.press("Enter");
  }
  await landed(page, touch);
  expect(asked.length).toBe(calls);
  await (touch ? page.getByRole("region", { name: "What changed" }) : newestTurn(page)).getByRole("button", { name: "Undo" }).click();
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText(/Undid: \d+ changes you asked for\./)).toBeAttached();
  await expect(bar.getByText("No changes yet")).toBeVisible();
});

test("Change my ask puts the words back in the box, and the ask it was still waits for its yes until the new one is sent", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  await start(page, context, browserName);
  const view = await ask(page, NAMED, touch);
  await activate(page, button(view, "Change my ask"), touch);
  await expect(askBox(page)).toBeFocused();
  await expect(askBox(page)).toHaveValue(NAMED);
  await expect(view.locator(".sayhead")).toBeVisible();
  // Closed and opened again, both are still there.
  await askBox(page).blur();
  await page.keyboard.press("Escape");
  await expect(view).toBeHidden();
  await seeChat(page, touch);
  await expect(askBox(page)).toHaveValue(NAMED);
  await expect(view.locator(".sayhead")).toHaveText("Here is what will change:");
  await say(page, "hide the second part", touch);
  await expect(view.locator("[data-turn]")).toHaveCount(2);
  // Only the newest message has something to press.
  await expect(button(view, "Do it")).toHaveCount(1);
  await expect(view.getByRole("group", { name: /^What time do you close on / })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeAttached();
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
  // All of it is on the screen, down to the whole line under the button.
  await expect(view.getByText("Goes to Grant at Huston Logic. He replies by email within two business days.")).toBeInViewport({ ratio: 1 });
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
  await expect(newestTurn(page)).toContainText("let people book online");
  await expect(view.getByRole("button", { name: /person|Huston Logic|Build/ })).toHaveCount(1);
  await axeClean(page);
  await shot(page, "4-nothing-person");
  await activate(page, button(view, "Send to a person"), touch);
  const person = sheet(page, "Send to a person");
  await activate(page, button(person, "Send to a person"), touch);
  await expect(person.getByRole("status").filter({ hasText: "Sent to Huston Logic." })).toBeVisible();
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
  await expect(person).toBeInViewport();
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
  await expect(headline(page)).toHaveText("Closed on the days you named");
});

// The next two answer the browser with the Worker's shapes (worker/editor/edit-mode/ask/service.ts): the rig's fake AI has no words for them.
const PHOTO = "What does your photo \u201cthe new oven\u201d show? A few words, for people who can't see it.";
const NO_ROOM = "23 more changes did not fit: one publish holds 40. Publish these, then ask again.";
const answered = (page: Page, path: string, body: Record<string, unknown>) => page.route(`**/owner/edit/${path}`, (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) }));

test("a photo with no description is asked about, and the words go with no new ask", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  await start(page, context, browserName);
  await answered(page, "ask", { ok: true, outcome: "question", message: "I have one question before I change anything.", question: PHOTO, choices: [], photoWords: true });
  await answered(page, "ask/do", { ok: true, outcome: "done", message: "Changed: photo on Home, not yet published.", count: 1, changed: [] });
  const view = await ask(page, "use the photo of the new oven here", touch);
  await expect(view.locator("#hl-ask-question")).toHaveText(PHOTO);
  await expect(view.locator("#hl-ask-question")).toBeFocused();
  await expect(view.locator("#hl-ask-words")).toBeVisible();
  await axeClean(page);
  await shot(page, "7-photo-question");
  await activate(page, button(view, "Use these words"), touch);
  await expect(view.getByRole("alert").filter({ hasText: "Say what the photo shows first." })).toBeVisible();
  const sent = page.waitForRequest((request) => request.url().endsWith("/owner/edit/ask/do"));
  await view.locator("#hl-ask-words").fill("A new steel oven with two doors");
  await activate(page, button(view, "Use these words"), touch);
  expect((await sent).postDataJSON()).toEqual({ answer: "A new steel oven with two doors" });
  await landedLine(page, touch);
});

test("a line the owner acts on here has no heading of its own and nobody to send it to", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  await start(page, context, browserName);
  await answered(page, "ask", { ok: true, outcome: "partial", message: "Changed: 40 things, not yet published.", count: 40, changed: [], left: [{ what: NO_ROOM }] });
  const view = await ask(page, "rewrite every page", touch);
  await expect(view.locator(".sayhead")).toHaveText(NO_ROOM);
  await expect(view.getByText("Changed: 40 things, not yet published.").filter({ visible: true }).first()).toBeVisible();
  await expect(view.getByText(/I couldn't do/)).toHaveCount(0);
  await expect(view.getByRole("button", { name: /person|Huston Logic|Build/ })).toHaveCount(0);
  await axeClean(page);
  await shot(page, "8-did-not-fit");
});

test("a typed time the day cannot have is said while the question stays up", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  await start(page, context, browserName);
  const view = await ask(page, NAMED, touch);
  await view.getByLabel("Or type a time").fill("02:00");
  await activate(page, button(view, "Use this time"), touch);
  await expect(view.getByText(/closes at or before it opens\. Pick a later closing time\./)).toBeVisible();
  const times = view.getByRole("group", { name: /^What time do you close on / });
  await activate(page, times.getByRole("button").first(), touch);
  await landed(page, touch);
});

test("the answer to Do it lost on the way: the page is read again, and a second press gives the same answer", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  const rig = await start(page, context, browserName);
  // The site makes the change, and its first answer comes back cut off.
  const real = rig.handle;
  let cut = false;
  rig.handle = async (request) => {
    const response = await real(request);
    if (cut || !request.url.endsWith("/ask/do")) return response;
    cut = true;
    return new Response("{", { headers: { "content-type": "application/json" } });
  };
  const view = await ask(page, NAMED, touch);
  const chip = view.getByRole("group", { name: /^What time do you close on / }).getByRole("button").first();
  await activate(page, chip, touch);
  await expect(view.getByText(/Couldn't reach the site/)).toBeVisible();
  await activate(page, chip, touch);
  await landed(page, touch);
});

const LEFT = { ok: true, outcome: "partial", message: "Changed: headline on Home, not yet published.", count: 1, changed: [{ page: "/", pointer: "/blocks/0/content/title", label: "Headline" }], left: [{ what: "Online ordering needs to be set up by a person.", kind: "person" }], words: "x" };

test("what changed is read out with what is left, and is drawn even when the page cannot be read again", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  await start(page, context, browserName);
  await answered(page, "ask", LEFT);
  await page.route("**/owner/edit/state**", (route) => route.abort());
  const view = await ask(page, "shorten this and add online ordering", touch);
  const head = view.locator(".sayhead");
  await expect(head).toBeFocused();
  await expect(head).toHaveAccessibleDescription(/^Changed: headline on Home, not yet published\. .*Online ordering/);
  await expect(view.getByText(LEFT.message)).toBeInViewport();
});

test("a conversation closed while the AI answers: what landed is shown on the page, and what is left waits in it", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  await start(page, context, browserName);
  let answer = (): void => {};
  const wait = new Promise<void>((resolve) => { answer = resolve; });
  await page.route("**/owner/edit/ask", async (route) => { await wait; await route.fulfill({ json: LEFT }); });
  const view = await ask(page, "shorten this and add online ordering", touch);
  await page.keyboard.press("Escape");
  await expect(view).toBeHidden();
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("Asking the AI…")).toBeVisible();
  answer();
  const note = page.getByRole("region", { name: "What changed" });
  await expect(note).toContainText("Changed: ");
  await shot(page, "9-closed-while-asking");
  await activate(page, button(note, "See chat"), touch);
  await expect(view.locator(".sayhead")).toHaveText("I couldn't do 1 part:");
});

test("an answer that did not get through is tried again as the same message, still an answer to its question", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  await start(page, context, browserName);
  const sent: Record<string, unknown>[] = [];
  const replies = [
    { ok: true, outcome: "question", held: "q1", message: "One question.", question: "Which day?", choices: ["Monday"] },
    { ok: false, outcome: "unavailable", message: "The assistant could not be reached." },
    { ok: true, outcome: "say-back", held: "s1", message: "Here is what will change:", lines: ["Monday: closed"], left: [] },
  ];
  await page.route("**/owner/edit/ask", async (route) => {
    sent.push(route.request().postDataJSON() as Record<string, unknown>);
    await route.fulfill({ json: replies[sent.length - 1] });
  });
  const view = await ask(page, "we're closed for a day", touch);
  const chip = button(view, "Monday");
  await chip.focus();
  await page.keyboard.press("Enter");
  await expect(newestTurn(page)).toContainText("That didn't go through.");
  await expect(view.getByText("The assistant could not be reached.")).toBeVisible();
  await activate(page, button(view, "Try again"), touch);
  await expect(view.locator(".sayhead")).toHaveText("Here is what will change:");
  expect(sent.map((body) => [body.answering, body.held])).toEqual([[undefined, undefined], [true, "q1"], [true, "q1"]]);
  expect(sent[2]!.id).toBe(sent[1]!.id);
  // The whole ask goes back in the box: what was asked, and the answer to the question.
  await activate(page, button(view, "Change my ask"), touch);
  await expect(askBox(page)).toHaveValue("we're closed for a day Monday");
});

test("a late answer to Do it leaves what is being typed in the box", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  await start(page, context, browserName);
  await answered(page, "ask", { ok: true, outcome: "say-back", held: "s1", message: "Here is what will change:", lines: ["The headline: “Hello”"], left: LEFT.left });
  let answer = (): void => {};
  const wait = new Promise<void>((resolve) => { answer = resolve; });
  await page.route("**/owner/edit/ask/do", async (route) => { await wait; await route.fulfill({ json: LEFT }); });
  const view = await ask(page, "say hello and add online ordering", touch);
  await activate(page, button(view, "Do it"), touch);
  await page.keyboard.press("Escape");
  await expect(view).toBeHidden();
  await askBox(page).fill("and make the");
  answer();
  await expect(page.getByText("Changed: headline on Home, not yet published.").filter({ visible: true }).first()).toBeVisible();
  await expect(askBox(page)).toHaveValue("and make the");
  await expect(askBox(page)).toBeEditable();
});

test("a plan that would empty a line is listed first with that line at the top, and Do it makes it", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  await start(page, context, browserName);
  const lines = ["The introduction in “Tap it, change it”: its words “A short line about the shop.” are taken out", "The headline: “Done well”"];
  await answered(page, "ask", { ok: true, outcome: "say-back", message: "Here is what I think you want:", understood: ["You want a calmer page."], reach: "page", cost: 5 });
  await answered(page, "ask/build", { ok: true, outcome: "say-back", held: "p1", message: "Here is what will change:", lines, left: [] });
  await answered(page, "ask/do", { ok: true, outcome: "done", message: "Changed: 2 things on Home, not yet published.", count: 2, changed: [] });
  const view = await ask(page, "make the page calmer", touch);
  await activate(page, button(view, "Build"), touch);
  await expect(view.locator(".sayhead")).toHaveText("Here is what will change:");
  await expect(view.locator(".sayhead")).toBeFocused();
  await expect(view.locator("#hl-ask-lines li")).toHaveText(lines);
  await axeClean(page);
  await shot(page, "8-plan-empties-a-line");
  const sent = page.waitForRequest((request) => request.url().endsWith("/owner/edit/ask/do"));
  await activate(page, button(view, "Do it"), touch);
  expect((await sent).postDataJSON()).toEqual({ held: "p1" });
  await landedLine(page, touch);
});

test("the outline of an answer's heading is whole, however long the answer under it is", async ({ page, context, browserName }, testInfo) => {
  const touch = touchOf(testInfo);
  await start(page, context, browserName);
  const heading = async (words: string, reply: Record<string, unknown> | null): Promise<void> => {
    if (reply) await answered(page, "ask", reply);
    const view = await ask(page, NAMED, touch);
    await expect(view).toBeVisible();
    await ringWhole(view.getByText(words, { exact: true }));
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  };
  // Short enough that the answer is taller than its sheet, which then brings the heading to its top.
  await page.setViewportSize({ width: 390, height: 500 });
  await heading("Here is what will change:", null);
  const many = Array.from({ length: 9 }, (_, i) => `Part ${i + 1} of what you want, in words that take more than one line of the sheet.`);
  await heading("Here is what I think you want:", { ok: true, outcome: "say-back", message: "Here is what I think you want:", understood: many, reach: "page", cost: 5 });
  await heading("Which Friday do you mean?", { ok: true, outcome: "question", message: "Which Friday do you mean?", question: "Which Friday do you mean?", choices: ["Friday, January 1", "Friday, January 8"] });
});

// The words above an answer are the site's and the owner's, so they can be long: a headline that is cut to fill two lines of the
// sheet, and an ask that fills its box. Whatever comes back is still read through more than a slot, down to the smallest phone.
const LONG_HEADLINE = "Handmade things for your home, finished by hand and looked after for years.";
const LONG_ASK = "Please make the whole page calmer and shorter, take out anything that sounds like an advert, say that we are open on Sundays from now on, and add a part near the top about the new workshop.";
const NINE = Array.from({ length: 9 }, (_, i) => `Part ${i + 1} of what you want, in words that take more than one line of the sheet.`);
const UNDONE = [{ what: "Online ordering", kind: "person" }, { what: "A countdown clock", kind: "build" }];
/** Every way an ask can come back, with the words that open the answer; `heading` where the focus goes to them. */
const ANSWERS: { first: string | RegExp; heading: boolean; reply: Record<string, unknown> }[] = [
  { first: "Here is what I think you want:", heading: true, reply: { ok: true, outcome: "say-back", message: "Here is what I think you want:", understood: NINE, reach: "page", cost: 5 } },
  { first: "Here is what I think you want:", heading: true, reply: { ok: true, outcome: "big", message: "This needs Huston Logic to build.", understood: NINE.slice(0, 3), needs: "A clock that counts down needs to be built." } },
  { first: "Here is what will change:", heading: true, reply: { ok: true, outcome: "say-back", held: "r1", message: "Here is what will change:", lines: NINE, left: [] } },
  { first: "Which Friday do you mean?", heading: true, reply: { ok: true, outcome: "question", message: "Which Friday do you mean?", question: "Which Friday do you mean?", choices: ["Friday, January 1", "Friday, January 8"] } },
  { first: /^I couldn't do 2 parts/, heading: true, reply: { ok: true, outcome: "nothing", message: "I can't do that here.", left: UNDONE } },
  { first: "What is the new price of the workshop?", heading: false, reply: { ok: true, outcome: "question", message: "What is the new price of the workshop?", question: "What is the new price of the workshop?" } },
  { first: "Those words are too long for this part.", heading: false, reply: { ok: true, outcome: "refused", message: "Those words are too long for this part.", problems: ["The headline is 90 letters, and 80 fit.", "The introduction is 300 letters, and 240 fit."] } },
];
for (const [width, height] of [[390, 700], [390, 500], [320, 480]] as const) {
  test(`an answer has room to be read, with a long headline and a long ask above it, at ${width} by ${height}`, async ({ page, context, browserName }, testInfo) => {
    const touch = touchOf(testInfo);
    await page.setViewportSize({ width, height });
    await start(page, context, browserName, {}, LONG_HEADLINE);
    for (const { first, heading, reply } of ANSWERS) {
      await answered(page, "ask", reply);
      const view = await ask(page, LONG_ASK, touch);
      const words = view.locator(".sbody").getByText(first, { exact: true });
      await answerRoom(view, words);
      if (heading) await ringWhole(words);
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog[open]")).toHaveCount(0);
    }
  });
}
