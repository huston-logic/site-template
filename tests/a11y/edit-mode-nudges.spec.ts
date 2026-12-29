import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { sampleSite } from "../../src/content/sample-site";
import { moments } from "../../src/timed/moments";
import { activate, assets, axeClean, headline, HEADLINE, HEADLINE_LABEL, holdBack, isTouch, openAsk, openOwnerDemo, ownerSession, pageFiles, press, sheet, subjectAtTop, support, webkitHeaders, withHeadline, type OwnerRig, askBox, editorHost, newestTurn } from "./edit-sheet-support";
import { announcement, openClosure, SAMPLE, save, says, special } from "./hours-support";
import { answer, expectLineFits, question, shot, SMALL, undoButton } from "./nudges-support";

// Edit mode build 12, PR 7, as the signed-in owner sees it: the site's questions in one quiet line above the bar, over the real Worker
// routes and the editor's fakes, with the Worker's clock held on a day. The rules are tested in src/nudges/ and the answers in
// worker/editor/nudges.test.ts; the demo's twin is try-it-nudges.spec.ts.
const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
const OFFER = { type: "offer", content: { heading: "Two rye loaves for one", body: "Say the word at the counter.", endsOn: "2026-03-08" } };
const visit = (blocks: unknown[] = []): string =>
  json({ path: "/visit", title: "Visit the shop", description: "Where the shop is and when it is open, all in one place.", status: "live", blocks: [{ type: "hero", content: { title: "Visit" } }, { type: "business-details", content: { heading: "Find us" } }, ...blocks] });
const files = (more: Record<string, string> = {}): Record<string, string> => ({
  ...pageFiles(),
  "src/content/business.json": json({ ...sampleSite.business, listings: [], staffedLocation: false }),
  "src/content/notice.json": json(sampleSite.notice),
  "src/content/pages/visit.json": visit(),
  ...more,
});
/** Christmas on Friday and New Year's Day twelve days off: two questions. */
const DECEMBER = "2026-12-20T18:00:00.000Z";
/** No holiday within 14 days. */
const QUIET = "2026-03-10T18:00:00.000Z";
const CHRISTMAS = "Friday is Christmas Day. Are you closed?";
const NEW_YEAR = "Friday, January 1 is New Year's Day. Are you closed?";
/** The one screen before publishing; the rig's pages are not all in this build, so its check may leave a warning. */
const READY = /^(Ready to publish|Before you publish)$/;
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode", exact: true });

/** The live build's own list of what it still waited for, so the Worker knows an ended thing still shows. */
const builtWith = (what: { notice?: unknown; blocks?: unknown[]; events?: unknown[] }): OwnerRig["t"]["assets"]["fetch"] => {
  const next = moments({ notice: what.notice ?? null, specialHours: [], events: what.events ?? [], pages: [{ status: "live", blocks: what.blocks ?? [] }], registry: [{ type: "offer", endsOn: "endsOn" }], timeZone: "UTC" }, 0);
  return async (request) => (new URL(request.url).pathname === "/_timed.json" ? Response.json({ v: 1, zone: "UTC", next }) : new Response("", { status: 404 }));
};

async function start(page: Page, context: BrowserContext, browserName: string, touch: boolean, now: string, more: Record<string, string> = {}, built?: ReturnType<typeof builtWith>, country?: string): Promise<OwnerRig> {
  await page.setViewportSize(touch ? { width: 390, height: 844 } : { width: 1280, height: 800 });
  const rig = await ownerSession(page, context, browserName, files(more), { nudges: country === undefined ? {} : { country }, now });
  if (built) rig.t.assets.fetch = built;
  await page.goto(SAMPLE);
  await expect(bar(page).getByRole("button", { name: "Quick changes" })).toBeVisible();
  return rig;
}

/** The rings of what a tap led to. */
const ringed = (page: Page): Locator => page.locator("[data-hl-found]");
const focusedText = (page: Page): Promise<string | null | undefined> => page.evaluate(() => document.getElementById("hl-edit-host")?.shadowRoot?.activeElement?.textContent);

test("a holiday: Yes says what changed; Show me rings the day; one question a visit", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, DECEMBER);
  await expect(question(page)).toContainText(CHRISTMAS);
  await expect(question(page).getByText(SMALL)).toBeVisible();
  await expect(question(page).getByRole("button")).toHaveText(["Yes, closed", "No, open as usual", "Not now"]);
  // Read out once it stands there, by the editor's own live region.
  await expect.poll(() => page.evaluate(() => document.getElementById("hl-edit-host")?.shadowRoot?.querySelector(".bar > .sr[aria-live]")?.textContent)).toBe(`A quick question: ${CHRISTMAS}`);
  await expectLineFits(page);
  await axeClean(page);
  await shot(page, `f1-line-${testInfo.project.name}`);
  if (touch) {
    await page.setViewportSize({ width: 320, height: 844 });
    await expectLineFits(page);
    await shot(page, "f1-line-320");
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await activate(page, answer(page, "Yes, closed"), touch);
  const saved = page.locator(".nsaved");
  await expect(saved.locator("p")).toHaveText("Friday, December 25 now shows as closed in your hours. Saved, not published.");
  await expect(saved.getByRole("button")).toHaveText(["Show me", "Also say so at the top", "Undo"]);
  await expect.poll(() => focusedText(page)).toBe("Show me");
  await expect(question(page)).toBeHidden();
  await expect(bar(page).getByRole("button", { name: "1 change", exact: true })).toBeVisible();
  await expect(special(page)).toContainText("Friday, December 25");
  await axeClean(page);
  await shot(page, `f1-saved-${testInfo.project.name}`);
  if (touch) {
    await page.setViewportSize({ width: 320, height: 844 });
    await shot(page, "f1-saved-320");
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await activate(page, saved.getByRole("button", { name: "Show me" }), touch);
  await expect(ringed(page)).toHaveCount(1);
  await expect(ringed(page)).toContainText("Friday, December 25");
  await expect(ringed(page)).toBeInViewport();
  // The first change's hint over Publish waits behind the saved line, and comes when that is gone.
  const hint = page.locator("#hl-publish-hint");
  await expect(hint).toHaveCount(0);
  await page.waitForTimeout(700);
  await shot(page, `f1-show-me-${testInfo.project.name}`);
  await special(page).evaluate((node) => (node as HTMLElement).blur());
  await page.mouse.click(5, 200);
  await page.keyboard.press("Escape");
  await expect(page.locator(".nsaved")).toHaveCount(0);
  await expect(hint).toBeVisible();
  await shot(page, `f2-hint-${testInfo.project.name}`);
  // No second question in this visit, on this page or after a reload.
  await page.reload();
  await expect(bar(page).getByRole("button", { name: "1 change", exact: true })).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(question(page)).toBeHidden();
});

test("a new visit asks the next question", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, DECEMBER);
  await activate(page, answer(page, "Not now"), touch);
  await expect(page.getByText("We'll ask again in a month.").first()).toBeVisible();
  await expect.poll(() => focusedText(page)).toBe("Quick changes");
  await expect(question(page)).toBeHidden();
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await expect(question(page)).toContainText(NEW_YEAR);
  await activate(page, answer(page, "No, open as usual"), touch);
  await expect(page.getByText("Your hours stay as they are.").first()).toBeVisible();
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});

test("Also say so at the top: the day is filled in, the box ticked, and one Save makes no second day off", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, DECEMBER);
  await activate(page, answer(page, "Yes, closed"), touch);
  await activate(page, page.getByRole("button", { name: "Also say so at the top" }), touch);
  const view = sheet(page, "Closed or different hours");
  await expect(view.getByLabel("Which day?")).toHaveValue("2026-12-25");
  await expect(view.getByLabel("Also say so at the top of the site")).toBeChecked();
  await expect(view.getByText(`This replaces: ${sampleSite.notice.text}`)).toBeVisible();
  await save(view, touch);
  await expect(says(view, "Saved, not published.")).toBeVisible();
  await activate(page, view.getByRole("button", { name: "Done" }), touch);
  await expect(announcement(page)).toHaveText("Closed Friday, December 25.");
  await expect(special(page).locator("dt")).toHaveCount(1);
  await expect(bar(page).getByRole("button", { name: "1 change", exact: true })).toBeVisible();
});

test("on a site with no hours the announcement says it, and the line says where", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const bare = { "src/content/business.json": json({ ...sampleSite.business, hours: null, listings: [], staffedLocation: false }), "src/content/notice.json": json({ text: "", endsOn: null }) };
  await start(page, context, browserName, touch, DECEMBER, bare);
  await activate(page, answer(page, "Yes, closed"), touch);
  const saved = page.locator(".nsaved");
  await expect(saved.locator("p")).toHaveText("Closed Friday, December 25. The announcement shows at the top of every page once you publish. Saved, not published.");
  await activate(page, saved.getByRole("button", { name: "Show me" }), touch);
  await expect(ringed(page)).toContainText("Closed Friday, December 25.");
});

test("on a site with no hours and an announcement up, Yes opens the closure with what it would replace; nothing is saved yet", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, DECEMBER, { "src/content/business.json": json({ ...sampleSite.business, hours: null, listings: [], staffedLocation: false }) });
  await activate(page, answer(page, "Yes, closed"), touch);
  const view = sheet(page, "Closed or different hours");
  await expect(view.getByLabel("Which day?")).toHaveValue("2026-12-25");
  await expect(view.getByText(`This replaces: ${sampleSite.notice.text}`)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});

test("Undo beside the saved line takes the day off back and asks again", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, DECEMBER);
  await activate(page, answer(page, "Yes, closed"), touch);
  await activate(page, undoButton(page), touch);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await expect(special(page).filter({ hasText: "December 25" })).toHaveCount(0);
  await expect(question(page)).toContainText(CHRISTMAS, { timeout: 20_000 });
});

test("a refused answer and a lost connection keep the question, with the reason and the pressed button", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, DECEMBER);
  let fail: "refused" | "lost" | "" = "refused";
  await page.route("**/owner/edit/nudge", (route) =>
    fail === "refused" ? route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ ok: false, message: "That wasn't saved. Try again in a moment.", problems: ["That wasn't saved. Try again in a moment."] }) }) : fail === "lost" ? route.abort() : route.fallback(),
  );
  for (const next of ["lost", ""] as const) {
    await activate(page, answer(page, "Not now"), touch);
    await expect(question(page).getByRole("alert")).not.toBeEmpty();
    await expect(answer(page, "Not now")).toBeFocused();
    await expectLineFits(page);
    if (fail === "refused") {
      await axeClean(page);
      await shot(page, `f1-refused-${testInfo.project.name}`);
    }
    fail = next;
  }
  await activate(page, answer(page, "Not now"), touch);
  await expect(question(page)).toBeHidden();
});

test("the question goes when the owner does the thing by hand, and comes back with Undo", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, DECEMBER);
  await expect(question(page)).toContainText(CHRISTMAS);
  const view = await openClosure(page, touch);
  await view.getByLabel("Which day?").fill("2026-12-25");
  await save(view, touch);
  await activate(page, view.getByRole("button", { name: "Done" }), touch);
  await page.waitForTimeout(5500);
  await expect(question(page)).toBeHidden();
  await activate(page, bar(page).getByRole("button", { name: /^Undo/ }), touch);
  // "Undid: ..." stands until the next tap, so the tap comes after it.
  await expect(bar(page).getByText(/^Undid: /)).toBeVisible();
  await press(special(page).or(page.locator("h1")).first(), touch);
  await expect(page.locator("dialog[open], [contenteditable]").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(question(page)).toContainText(CHRISTMAS, { timeout: 15_000 });
});

test("it never appears under a finger: only after the tap that cleared the way", async ({ page, context, browserName }, testInfo) => {
  test.skip(isTouch(testInfo), "a held button is the mouse's");
  await start(page, context, browserName, false, DECEMBER);
  await expect(question(page)).toBeVisible();
  const said = (text: string): Promise<void> => page.evaluate((words) => { document.getElementById("hl-edit-host")!.shadowRoot!.querySelectorAll(".over [role=status]")[1]!.textContent = words; }, text);
  await said("Live!");
  await expect(question(page)).toBeHidden();
  await page.mouse.move(1270, 300);
  await page.mouse.down();
  await said("");
  await page.waitForTimeout(600);
  await expect(question(page)).toBeHidden();
  await page.mouse.up();
  await expect(question(page)).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(question(page)).toBeVisible();
});

// On a phone that is the note on the page; on a computer the conversation beside it.
test("what an ask changed takes its place, and gives it back", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.setViewportSize(touch ? { width: 390, height: 844 } : { width: 1280, height: 800 });
  await ownerSession(page, context, browserName, files(), { nudges: {}, now: DECEMBER, ai: {}, assets });
  await page.goto("/");
  await expect(question(page)).toBeVisible();
  await openAsk(page, headline(page), touch, HEADLINE_LABEL);
  await askBox(page).fill("Make me a tour of fresh words");
  await activate(page, editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
  await activate(page, newestTurn(page).getByRole("button", { name: "Build", exact: true }), touch);
  const note = touch ? page.getByRole("region", { name: "What changed" }) : newestTurn(page);
  await expect(note.getByRole("button", { name: "Undo", exact: true })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(question(page)).toBeHidden();
  await activate(page, note.getByRole("button", { name: "Undo", exact: true }), touch);
  if (touch) await expect(note).toHaveCount(0);
  else await expect(note.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);
  await page.locator("footer").first().click({ position: { x: 1, y: 1 }, force: true });
  await page.keyboard.press("Escape");
  await expect(question(page)).toBeVisible({ timeout: 15_000 });
});

test("on a very short screen the line keeps to a third, its words scroll and its buttons stay", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, DECEMBER);
  await expect(question(page)).toBeVisible();
  for (const [width, height] of [[320, 568], [320, 256]]) {
    await page.setViewportSize({ width, height });
    await expectLineFits(page);
    await expect(answer(page, "Yes, closed")).toBeInViewport({ ratio: 1 });
    // Every answer can be reached and pressed, and the question read to its end, at the size 400% zoom leaves of a laptop's screen too.
    for (const name of ["Not now", "No, open as usual", "Yes, closed"]) {
      await answer(page, name).focus();
      await expect(answer(page, name), `${name} at ${width} by ${height}`).toBeInViewport({ ratio: 0.99 });
      const [x, y] = await answer(page, name).evaluate((node) => { const r = node.getBoundingClientRect(); return [r.left + r.width / 2, r.bottom - 3]; });
      expect(await answer(page, name).evaluate((node, at) => (node.getRootNode() as ShadowRoot).elementFromPoint(at[0]!, at[1]!) === node, [x, y]), `${name} at ${width} by ${height}`).toBe(true);
    }
    if (height < 340) {
      // The next answer shows its top edge, so a finger knows there is more to scroll to.
      const peek = await answer(page, "No, open as usual").evaluate((node) => {
        const box = node.closest(".nx")!;
        box.scrollTop = 0;
        return box.getBoundingClientRect().bottom - node.getBoundingClientRect().top;
      });
      expect(peek).toBeGreaterThanOrEqual(10);
      await shot(page, `short-${testInfo.project.name}`);
    }
    const end = question(page).getByText(SMALL);
    await end.scrollIntoViewIfNeeded();
    await expect(end).toBeInViewport({ ratio: 0.45 });
  }
  await axeClean(page);
  // A refused answer: its reason comes above the answers, and the button that was pressed is still in sight, whole.
  await page.route("**/owner/edit/nudge", (route) => route.abort());
  for (const name of ["Yes, closed", "Not now"]) {
    await answer(page, name).focus();
    await page.keyboard.press("Enter");
    await expect(question(page).getByRole("alert")).not.toBeEmpty();
    await expect(answer(page, name)).not.toHaveAttribute("aria-disabled", "true");
    await expect(answer(page, name)).toBeFocused();
    await expect(answer(page, name)).toBeInViewport({ ratio: 0.99 });
  }
});

test("it is reached by Tab before the bar, and never shows with a sheet, the typing card or another line", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, DECEMBER);
  await answer(page, "Not now").focus();
  await page.keyboard.press("Tab");
  await expect(askBox(page)).toBeFocused();
  // While the box has the focus on a phone, the bar's own buttons wait under the keyboard.
  await page.keyboard.press("Shift+Tab");
  await expect(answer(page, "Not now")).toBeFocused();
  await activate(page, bar(page).getByRole("button", { name: "Quick changes" }), touch);
  await expect(sheet(page, "What do you want to do?")).toBeVisible();
  await expect(question(page)).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(question(page)).toBeVisible();
  // The announcement is typed over: the card, then the saved line, then the question again.
  await activate(page, announcement(page), touch);
  await expect(question(page)).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(question(page)).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const clear = await question(page).evaluate((box) => document.querySelector("footer, main")!.ownerDocument.body.getBoundingClientRect().bottom - parseFloat(getComputedStyle(document.body).paddingBottom) <= box.getBoundingClientRect().top + 1);
  expect(clear, "the page's end can be scrolled clear of the line").toBe(true);
});

test("an announcement that ended: Take it down is one change with Undo, and it leaves the page", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const notice = { text: "Closed for the week", endsOn: "2026-03-08" };
  await start(page, context, browserName, touch, QUIET, { "src/content/notice.json": json(notice) }, builtWith({ notice }));
  await expect(question(page)).toContainText("Your announcement ended on March 8 and still shows.");
  await expectLineFits(page);
  await activate(page, answer(page, "Take it down"), touch);
  await expect(undoButton(page)).toBeVisible();
  await expect(bar(page).getByRole("button", { name: "1 change", exact: true })).toBeVisible();
  await press(undoButton(page), touch);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});

test("an offer that ended: Yes opens the review before publishing", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, QUIET, { "src/content/pages/visit.json": visit([OFFER]) }, builtWith({ blocks: [OFFER] }));
  await expect(question(page)).toContainText("Your offer ended on March 8 and still shows. Publish to take it down?");
  await expect(question(page).getByRole("button")).toHaveText(["Yes", "Not now"]);
  await expectLineFits(page);
  await activate(page, answer(page, "Yes"), touch);
  const review = page.getByRole("dialog", { name: READY });
  await expect(review.getByRole("button", { name: /^Publish( anyway)?$/ })).toBeVisible();
  await axeClean(page);
});

test("a date that passed on another page: Show me goes there and outlines the words", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, QUIET, withHeadline(pageFiles(), "Open house March 3, 2026"));
  await expect(question(page)).toContainText("page says 'Open house March 3, 2026'. That date has passed.");
  await activate(page, answer(page, "Show me"), touch);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator(HEADLINE.selector).first()).toHaveAttribute("data-hl-found", "");
  await expect(headline(page)).toBeInViewport();
});

test("the owner home's links: publish opens the review, and the switch off asks nothing at all", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch, QUIET, { "src/content/pages/visit.json": visit([OFFER]) }, builtWith({ blocks: [OFFER] }));
  await activate(page, answer(page, "Yes"), touch);
  await expect(page.getByRole("dialog", { name: READY })).toBeVisible();
  await page.goto("about:blank");
  await page.goto(`${SAMPLE}#hl-job=publish`);
  await expect(page.getByRole("dialog", { name: READY })).toBeVisible();

  const asked: string[] = [];
  page.on("request", (request) => void (request.url().includes("/owner/edit/nudge") && asked.push(request.url())));
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await ownerSession(page, context, browserName, files(), { now: DECEMBER });
  await page.goto("about:blank");
  await page.goto(SAMPLE);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await page.waitForTimeout(500);
  await expect(question(page)).toBeHidden();
  expect(asked).toEqual([]);
});

test("a waiting draft: Publish it opens the review", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  // The draft's changes are stamped by the real clock, so this rig runs on it; a country with no holidays keeps today out of the test.
  const rig = await start(page, context, browserName, touch, new Date().toISOString(), {}, undefined, "ZZ");
  await page.evaluate(() => fetch("/owner/edit/draft", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ page: "settings:business", pointer: "/phone", value: "555 0199" }) }));
  rig.t.now.value = new Date(Date.now() + 25 * 3_600_000);
  await page.reload();
  await expect(question(page)).toContainText("You have 1 change waiting to be published.");
  await activate(page, answer(page, "Publish it"), touch);
  await expect(page.getByRole("dialog", { name: READY }).getByRole("button", { name: /^Publish( anyway)?$/ })).toBeVisible();
});

/** The rig's clock moved on, and a new visit. */
async function later(page: Page, rig: OwnerRig, day: string): Promise<void> {
  rig.t.now.value = new Date(`${day}T18:00:00.000Z`);
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
}

test("the hours after six months: Change them opens Hours, Yes is thanked", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const first = page.waitForResponse((response) => response.url().endsWith("/owner/edit/nudges"));
  const rig = await start(page, context, browserName, touch, QUIET);
  await first;
  await later(page, rig, "2026-09-24");
  await expect(question(page)).toContainText("Are these hours still right?");
  await expect(question(page)).toContainText("Saturday: 9 am to 1 pm");
  // The hours it asks about are read with the question and with each answer.
  await expect(answer(page, "Yes")).toHaveAccessibleDescription(/^Are these hours still right\? .*Saturday: 9 am to 1 pm/);
  await expect.poll(() => page.evaluate(() => document.getElementById("hl-edit-host")?.shadowRoot?.querySelector(".bar > .sr[aria-live]")?.textContent)).toMatch(/Are these hours still right\? .*Saturday: 9 am to 1 pm/);
  await expectLineFits(page);
  await axeClean(page);
  await shot(page, `f1-hours-${testInfo.project.name}`);
  await activate(page, answer(page, "Change them"), touch);
  await expect(sheet(page, "Hours")).toBeVisible();
  await page.keyboard.press("Escape");
  await later(page, rig, "2026-09-24");
  await activate(page, answer(page, "Yes"), touch);
  await expect(page.getByText("Thanks. Nothing changed.").first()).toBeVisible();
});

test("Add photos opens the gallery's own Add", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["gallery"], {
    nudges: { country: "ZZ" },
    now: QUIET,
    domTweak: async (at, rig) => {
      await at.evaluate(() => fetch("/owner/edit/nudges"));
      rig.t.now.value = new Date("2026-06-12T18:00:00.000Z");
    },
  });
  await expect(question(page)).toContainText("Got a photo of recent work?");
  const chooser = page.waitForEvent("filechooser");
  await activate(page, answer(page, "Add photos"), touch);
  // The phone's own chooser, at once; until something is picked the Add wears its ring and the line says to tap it.
  const opened = await chooser;
  expect(opened.isMultiple()).toBe(true);
  await expect(page.getByText("Tap Add photos.", { exact: true })).toBeVisible();
  await expect(question(page)).toBeHidden();
  await opened.setFiles(["one", "two"].map((name) => ({ name: `${name}.png`, mimeType: "image/png", buffer: subjectAtTop(800, 1200) })));
  const view = sheet(page, "Your new photos");
  await expect(view.getByRole("textbox", { name: /^What does this photo show\?/ })).toHaveCount(2);
  await expect(page.locator("[data-hl-point]")).toHaveCount(0);
  await expect(question(page)).toBeHidden();
});

test("a post's photo that arrives after its screen closed is said above the bar, and the question waits for that line", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["gallery", "latest-posts"], {
    files: (await support()).blogFiles(),
    nudges: { country: "ZZ" },
    now: QUIET,
    domTweak: async (at, rig) => {
      await at.evaluate(() => fetch("/owner/edit/nudges"));
      rig.t.now.value = new Date("2026-06-12T18:00:00.000Z");
    },
  });
  await expect(question(page)).toBeVisible();
  await activate(page, page.getByRole("button", { name: /^Add a post to / }), touch);
  await expect(sheet(page, "Write a post").getByLabel("Title")).toBeFocused();
  await page.keyboard.type("Rye is back");
  const upload = await holdBack(page, "**/owner/uploads");
  const chooser = page.waitForEvent("filechooser");
  await activate(page, sheet(page, "Write a post").getByRole("button", { name: "Choose a photo" }), touch);
  await (await chooser).setFiles({ name: "rye.png", mimeType: "image/png", buffer: subjectAtTop(900, 1200) });
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  const came = page.waitForResponse("**/owner/uploads");
  upload.letGo();
  await came;
  await expect(page.getByText("Your post isn't saved yet. Open it again to finish it.").filter({ visible: true }).first()).toBeVisible();
  await page.waitForTimeout(700);
  await expect(question(page)).toBeHidden();
});

test("an event that is over: Take it down takes it out with Undo; the owner home's link opens it with its sheet", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { slug } = sampleSite.items.events[0];
  const over = { status: "live", name: "Bread class", start: "2026-03-08T18:00", end: "2026-03-08T20:00", place: "The shop", description: "Bake a loaf with us and take it home." };
  const list = json({ path: "/events", title: "Events at the shop", description: "What is coming up at the shop, all of it in one place.", status: "live", blocks: [{ type: "hero", content: { title: "Events" } }, { type: "event-list", content: { heading: "Coming up", emptyText: "Nothing yet" } }] });
  await start(page, context, browserName, touch, QUIET, { [`src/content/collections/events/${slug}.json`]: json(over), "src/content/pages/events.json": list }, builtWith({ events: [over] }));
  await expect(question(page)).toContainText("Your event 'Bread class' is over and still shows.");
  await activate(page, answer(page, "Take it down"), touch);
  await expect(page.locator(".nsaved p")).toHaveText("Saved, not published.");
  await expect(bar(page).getByRole("button", { name: "1 change", exact: true })).toBeVisible();
  await activate(page, undoButton(page), touch);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});

test("an item in the address opens with its sheet, and leaves the address", async ({ page, browserName }, testInfo) => {
  // The demo's page is the one built page whose events the editor may change; the link is the owner home's.
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
  await webkitHeaders(page, browserName);
  const { slug } = sampleSite.items.events[0];
  await page.goto(`${SAMPLE}?try-it#hl-job=item&item=events/${slug}`);
  await expect(page.locator("dialog[open]")).toContainText("Bread class");
  await expect(page.locator("dialog[open]").getByRole("button", { name: "Remove" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe("");
});

test("the question never appears over what has the focus: it waits until the focus is elsewhere", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.setViewportSize(touch ? { width: 390, height: 844 } : { width: 1280, height: 800 });
  await ownerSession(page, context, browserName, files(), { nudges: {}, now: DECEMBER });
  const asked = await holdBack(page, "**/owner/edit/nudges");
  await page.goto(SAMPLE);
  await expect(bar(page).getByRole("button", { name: "Quick changes" })).toBeVisible();
  const thing = page.locator('main [data-block="business-details"] a[href^="mailto:"]').first();
  await thing.focus();
  // Just above the bar, where the line would be drawn.
  await thing.evaluate((node) => {
    const top = document.getElementById("hl-edit-host")!.shadowRoot!.querySelector(".bar")!.getBoundingClientRect().top;
    window.scrollBy({ top: node.getBoundingClientRect().bottom - top + 12, behavior: "instant" });
  });
  const answered = page.waitForResponse("**/owner/edit/nudges");
  asked.letGo();
  await answered;
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0))));
  await expect(question(page)).toBeHidden();
  await bar(page).getByRole("button", { name: "Quick changes" }).focus();
  await expect(question(page)).toBeVisible();
  await expectLineFits(page);
});
