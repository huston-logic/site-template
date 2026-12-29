import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { sampleSite } from "../../src/content/sample-site";
import { holdBack, activate, axeClean, headline, isTouch, openAsk, openMore, openScreen, ownerSession, pageFiles, press, sheet, typingBox, type OwnerRig, type RigOptions, askBox, editorHost, answered } from "./edit-sheet-support";
import { askWhichDay, openClosure, announcement, closed, closureNotice, dayAfter, days, expectFits, laterLine, openHours, SAMPLE, save, says, special, weekdayName, weekly } from "./hours-support";

// Edit mode build 12, PR 4 as the signed-in owner sees it, over the real Worker routes and the editor's fakes. The sample page stands in
// for a page with hours and an announcement (the template's own site has neither): its words are the rig's business and notice files.
const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
const visit = { path: "/visit", title: "Visit the shop", description: "Where the shop is and when it is open, all in one place.", status: "live", blocks: [{ type: "hero", content: { title: "Visit" } }, { type: "business-details", content: { heading: "Find us" } }] };
const files = (site: { notice?: unknown; visit?: boolean; specialHours?: unknown }): Record<string, string> => ({
  ...pageFiles(),
  "src/content/business.json": json({ ...sampleSite.business, listings: ["https://g.page/example-bakery"], staffedLocation: false, ...(site.specialHours ? { specialHours: site.specialHours } : {}) }),
  "src/content/notice.json": json(site.notice ?? sampleSite.notice),
  ...(site.visit === false ? {} : { "src/content/pages/visit.json": json(visit) }),
});
/** Words of the page the rig has a file for: what a spec taps to reach More and Ask. */
const phone = (page: Page): Locator => page.locator('[data-block="business-details"] [data-hl-f="/phone"]');
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode" });
/** A save that never reached the site, said on the way out. */
const LOST = "Couldn't reach the site. Not saved yet. Try again, or leave again to drop it.";
interface Sent { name: string; body: Record<string, unknown> }

/** The rig, on `path`; `sent` holds what the editor posts, and `today` is the date the Worker says it is. */
async function start(page: Page, context: BrowserContext, browserName: string, touch: boolean, path = SAMPLE, site: Parameters<typeof files>[0] = {}, options: RigOptions = {}): Promise<{ sent: Sent[]; today: string; rig: OwnerRig }> {
  if (touch) await page.setViewportSize({ width: 390, height: 844 });
  const rig = await ownerSession(page, context, browserName, files(site), options);
  const sent: Sent[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (request.method() === "POST" && url.pathname.startsWith("/owner/edit/")) sent.push({ name: url.pathname.slice("/owner/edit/".length), body: JSON.parse(request.postData() ?? "{}") });
  });
  const state = page.waitForResponse((response) => response.url().includes("/owner/edit/state"));
  await page.goto(path);
  const { today } = (await (await state).json()) as { today: string };
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  return { sent, today, rig };
}

test("the hours: a tap, one time, Save, in one post; the refusal of a bad time sits at its box", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { sent } = await start(page, context, browserName, touch);
  const view = await openHours(page, touch);
  await axeClean(page);
  await view.getByLabel("Saturday closes", { exact: true }).fill("08:00");
  await save(view, touch);
  await expect(view.getByRole("alert")).toContainText("Saturday");
  await expect(view.getByLabel("Saturday closes", { exact: true })).toBeFocused();
  await expect(view.getByLabel("Saturday closes", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await axeClean(page);
  await view.getByLabel("Saturday closes", { exact: true }).fill("15:00");
  await save(view, touch);
  await expect(says(view, "Saved, not published.")).toBeVisible();
  await expect(view.getByRole("link", { name: "Also update your Google profile" })).toHaveAttribute("href", "https://g.page/example-bakery");
  await expect(weekly(page).getByText("9 am to 3 pm")).toBeVisible();
  expect(sent.map((s) => [s.name, s.body.pointer])).toEqual([["draft", "/hours"], ["draft", "/hours"]]);
  await save(view, touch);
  await expect(says(view, "Nothing to save.")).toBeVisible();
  expect(sent).toHaveLength(2);
});

test("a day off is one post and one step; changed hours typed before it are kept", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { sent, today } = await start(page, context, browserName, touch);
  const day = dayAfter(today, 9);
  const hours = await openHours(page, touch);
  await hours.getByLabel("Monday closes", { exact: true }).fill("18:00");
  await activate(page, hours.getByRole("button", { name: "A day off or different hours" }), touch);
  const view = sheet(page, "Closed or different hours");
  await view.getByLabel("Which day?").fill(day);
  await view.getByLabel("Also say so at the top of the site").check();
  await expect(view.getByText(`This replaces: ${sampleSite.notice.text}`)).toBeVisible();
  await axeClean(page);
  await save(view, touch);
  await expect(says(view, laterLine(day, today))).toBeVisible();
  await axeClean(page);
  expect(sent.map((s) => s.name)).toEqual(["draft", "closure"]);
  expect(sent[1].body).toEqual({ entry: closed(day), announce: { text: closureNotice(closed(day), today) } });
  await press(view.getByRole("button", { name: "Done" }), touch);
  await expect(special(page).locator("dt")).toHaveText([days(day, day, today)]);
  await expect(announcement(page)).toHaveText(closureNotice(closed(day), today));
  // A tap on the new rows opens Hours too, and a day already taken is refused in plain words.
  await activate(page, special(page), touch);
  const again = sheet(page, "Hours");
  await expect(again).toBeVisible();
  await activate(page, again.getByRole("button", { name: "A day off or different hours" }), touch);
  const second = sheet(page, "Closed or different hours");
  await second.getByLabel("Which day?").fill(dayAfter(today, 8));
  await second.getByLabel("Last day, if more than one").fill(day);
  await save(second, touch);
  await expect(second.getByRole("alert")).toContainText("You already have different hours for");
  // The first Escape says it is not saved, the second leaves.
  await page.keyboard.press("Escape");
  await expect(says(second, "Not saved yet.")).toBeVisible();
  // Why it was refused stays, and the cursor is on the box it is about.
  await expect(second.getByRole("alert")).toContainText("You already have different hours for");
  await expect(second.locator("input[aria-invalid=true]")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await activate(page, bar(page).getByRole("button", { name: /^Undo: closed / }), touch);
  await expect(special(page)).toBeHidden();
  await expect(announcement(page)).toHaveText(sampleSite.notice.text);
  await expect(bar(page).getByRole("button", { name: "1 change", exact: true })).toBeVisible();
});

test("where no page shows hours, the box is ticked for good and says why, and a closure brings the announcement", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { today } = await start(page, context, browserName, touch, "/", { visit: false, notice: { text: "", endsOn: null } });
  const day = dayAfter(today, 5);
  const business = await openScreen(page, await openMore(page, headline(page), touch), "Business", touch);
  const hours = await openScreen(page, business, "Hours", touch);
  await axeClean(page);
  await activate(page, hours.getByRole("button", { name: "A day off or different hours" }), touch);
  const view = sheet(page, "Closed or different hours");
  await expect(view.getByLabel("Also say so at the top of the site")).toBeChecked();
  await expect(view.getByLabel("Also say so at the top of the site")).toBeDisabled();
  await expect(says(view, "Your site doesn't show opening hours, so the announcement at the top says it.")).toBeVisible();
  await view.getByLabel("Which day?").fill(day);
  await save(view, touch);
  // A site whose owner has an announcement up already shows the new words in its place; one with none says where they will be.
  if ((await announcement(page).count()) > 0) await expect(announcement(page)).toHaveText(closureNotice(closed(day), today));
  else await expect(says(view, "The announcement shows at the top of every page once you publish.")).toBeVisible();
  await expect(bar(page).getByText("1 change")).toBeAttached();
  await press(view.getByRole("button", { name: "Back" }), touch);
  await expect(sheet(page, "Hours")).toBeVisible();
  await press(sheet(page, "Hours").getByRole("button", { name: "Back" }), touch);
  await expect(sheet(page, "Business")).toBeVisible();
});

test("the announcement: words and last day in one post, a link that goes with the old words, Take it down", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { sent, today } = await start(page, context, browserName, touch);
  const day = dayAfter(today, 6);
  await activate(page, announcement(page), touch);
  let box = await typingBox(page, touch);
  await axeClean(page);
  await box.fill("Pie orders close soon");
  await page.getByLabel("Show until", { exact: true }).fill(day);
  await press(page.getByRole("button", { name: "Done", exact: true }), touch);
  await expect(announcement(page)).toHaveText("Pie orders close soon");
  const posted = () => sent.filter((s) => s.name === "draft").map((s) => s.body);
  expect(posted()).toEqual([{ page: "settings:notice", pointer: "/text", value: "Pie orders close soon", endsOn: day }]);
  await expect(bar(page).getByRole("button", { name: "Undo: the announcement" })).toBeVisible();
  // Tapped again, the card has the day it was given. Cancel keeps what is there.
  await activate(page, announcement(page), touch);
  box = await typingBox(page, touch);
  await expect(page.getByLabel("Show until", { exact: true })).toHaveValue(day);
  await box.fill("Not this");
  await press(page.getByRole("button", { name: "Cancel", exact: true }), touch);
  await expect(announcement(page)).toHaveText("Pie orders close soon");
  await activate(page, announcement(page), touch);
  await typingBox(page, touch);
  await press(page.getByRole("button", { name: "Take it down" }), touch);
  await expect(announcement(page)).toHaveText("This line will be removed");
  expect(posted()).toHaveLength(2);
});

test("a tap on the words, Tab, the last day, Enter: the keyboard does it all in place", async ({ page, context, browserName }, testInfo) => {
  test.skip(isTouch(testInfo), "keyboard only");
  const { sent, today } = await start(page, context, browserName, false);
  await page.setViewportSize({ width: 1280, height: 800 });
  await announcement(page).focus();
  await page.keyboard.press("Enter");
  await typingBox(page, false);
  await page.keyboard.press("Tab");
  const day = page.getByLabel("Show until", { exact: true });
  await expect(day).toBeFocused();
  await day.fill(dayAfter(today, 3));
  await page.keyboard.press("Enter");
  await expect(announcement(page)).toBeFocused();
  expect(sent.map((s) => s.body.pointer)).toEqual(["/endsOn"]);
  await weekly(page).focus();
  await page.keyboard.press("Enter");
  const view = sheet(page, "Hours");
  await expect(view).toBeVisible();
  await expectFits(page);
  await view.getByRole("button", { name: "A day off or different hours" }).press("Enter");
  await expectFits(page);
  await page.keyboard.press("Escape");
  await expect(weekly(page)).toBeFocused();
});

test("a closure in a sentence never reaches the AI, with the ask box on; one it can't read does", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { sent, today } = await start(page, context, browserName, touch, "/", {}, { ai: {} });
  await openAsk(page, headline(page), touch);
  await askBox(page).fill("We're closed tomorrow.");
  await press(editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
  const day = dayAfter(today, 1);
  await expect(says(answered(page), `Done: closed ${days(day, day, today)}. This was free. It didn't use one of your asks.`)).toBeVisible();
  expect(sent.map((s) => s.name).filter((name) => name !== "ask/note")).toEqual(["closure"]);
  // Not scanned here: axe takes the bar's buttons, inert under the modal sheet, for things that cover the chips. The demo's spec scans this answer.
  await press(answered(page).getByRole("button", { name: "Undo", exact: true }), touch);
  await expect(editorHost(page).getByText(/^Undid: closed/).filter({ visible: true }).first()).toBeVisible();
  await askBox(page).fill("We're closed the week of the 4th");
  await press(editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
  await expect.poll(() => sent.map((s) => s.name)).toContain("ask");
});

test("next Friday is asked about, free, with the two dates to tap", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { sent, today } = await start(page, context, browserName, touch, "/", {}, { ai: {} });
  await openAsk(page, headline(page), touch);
  const { from, note } = await askWhichDay(page, touch, today);
  await expect(note).toBeVisible();
  await expect(answered(page)).toContainText("This was free. It didn't use one of your asks.");
  const asked = sent.filter((s) => s.name !== "ask/note");
  expect(asked.map((s) => s.name)).toEqual(["closure", "closure"]);
  expect(asked[1].body).toEqual({ entry: closed(from) });
  // A date that changes nothing, and one that could not be sent: the dates go, and the keyboard is on the line.
  const day = weekdayName(from);
  const again = async (): Promise<void> => {
    await askBox(page).fill(`We are closed next ${day}`);
    await press(editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
    await press(editorHost(page).getByRole("group", { name: `Which ${day} do you mean?` }).getByRole("button").last(), touch);
  };
  await again();
  await expect(says(editorHost(page), "Your site already says that, so nothing changed.")).toBeVisible();
  await expect(editorHost(page).getByRole("button", { name: "Send", exact: true }).or(askBox(page)).and(page.locator(":focus"))).toHaveCount(1);
  await page.route("**/owner/edit/closure", (route) => route.abort());
  await again();
  await expect(editorHost(page).getByRole("group", { name: `Which ${day} do you mean?` })).toHaveCount(0);
  await expect(editorHost(page).getByRole("button", { name: "Send", exact: true }).or(askBox(page)).and(page.locator(":focus"))).toHaveCount(1);
});

/** Puts a date box in the state a half-typed date leaves it in: words in it, no value. */
async function halfDate(box: Locator): Promise<void> {
  await box.focus();
  await box.press("0");
  await box.press("2");
  expect(await box.evaluate((node) => (node as HTMLInputElement).validity.badInput)).toBe(true);
}

test("a half-typed date is refused on its own box: the card, the Announcement screen and both closure boxes", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { sent, today } = await start(page, context, browserName, touch);
  const refused = async (box: Locator): Promise<void> => {
    await expect(box).toBeFocused();
    await expect(box).toHaveAttribute("aria-invalid", "true");
    const ids = (await box.getAttribute("aria-describedby")) ?? "";
    const alert = page.getByRole("alert").filter({ hasText: /./ });
    await expect(alert).toHaveText("Pick a real day.");
    expect(ids.split(" ")).toContain(await alert.getAttribute("id"));
  };
  await activate(page, announcement(page), touch);
  const words = await typingBox(page, touch);
  const until = page.getByLabel("Show until", { exact: true });
  // One digit alone, then Done.
  await until.press("1");
  await press(page.getByRole("button", { name: "Done", exact: true }), touch);
  await refused(until);
  await expect(words).not.toHaveAttribute("aria-invalid", "true");
  await axeClean(page);
  // A day that has passed comes back from the Worker, and lands on the same box.
  await until.fill(dayAfter(today, -2));
  await expect(until).not.toHaveAttribute("aria-invalid", "true");
  await until.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Pick today or a later day." })).toBeVisible();
  await expect(until).toHaveAttribute("aria-invalid", "true");
  await page.keyboard.press("Escape");

  const hours = await openHours(page, touch);
  await activate(page, hours.getByRole("button", { name: "A day off or different hours" }), touch);
  const view = sheet(page, "Closed or different hours");
  await halfDate(view.getByLabel("Which day?"));
  await save(view, touch);
  await refused(view.getByLabel("Which day?"));
  await view.getByLabel("Which day?").fill(dayAfter(today, 4));
  await halfDate(view.getByLabel("Last day, if more than one"));
  await save(view, touch);
  await refused(view.getByLabel("Last day, if more than one"));
  await axeClean(page);
  // Leaving a filled-in day off is said once, then done.
  await press(view.getByRole("button", { name: "Back" }), touch);
  await expect(says(view, "Not saved yet. Press Save to keep this, or leave again to drop it.")).toBeVisible();
  await press(view.getByRole("button", { name: "Back" }), touch);
  await expect(sheet(page, "Hours")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();

  const business = await openScreen(page, await openMore(page, phone(page), touch), "Business", touch);
  const notice = await openScreen(page, business, "Announcement", touch);
  await halfDate(notice.getByLabel("Show until"));
  await save(notice, touch);
  await refused(notice.getByLabel("Show until"));
  expect(sent.filter((s) => s.body.value !== dayAfter(today, -2))).toEqual([]);
});

test("nothing typed is dropped: Business's screens save when left, and every way out of Hours saves the week", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { sent } = await start(page, context, browserName, touch);
  const title = phone(page);
  const list = await openScreen(page, await openMore(page, title, touch), "Business", touch);
  const back = (dlg: Locator): Promise<void> => activate(page, dlg.getByRole("button", { name: "Back", exact: true }), touch);
  const contact = await openScreen(page, list, "Phone, email and address", touch);
  await contact.getByLabel("Phone", { exact: true }).fill("(555) 010-0177");
  await back(contact);
  const sound = await openScreen(page, sheet(page, "Business"), "How your site sounds", touch);
  await sound.getByLabel("How it sounds, in three words").fill("calm, plain, warm");
  await back(sound);
  await expect(sheet(page, "Business")).toBeVisible();
  expect(sent.map((s) => s.body.pointer)).toEqual(["/phone", "/tone"]);
  const hours = await openScreen(page, sheet(page, "Business"), "Hours", touch);
  await hours.getByLabel("Monday closes", { exact: true }).fill("18:00");
  await back(hours);
  await expect(weekly(page).getByText("8 am to 6 pm")).toBeAttached();
  // What cannot be saved keeps the screen, with the reason.
  const again = await openScreen(page, sheet(page, "Business"), "Phone, email and address", touch);
  await expect(again.getByLabel("Phone", { exact: true })).toHaveValue("(555) 010-0177");
  await again.getByLabel("Email").fill("not an address");
  await back(again);
  await expect(again.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
  await expect(again).toBeVisible();
  await again.getByLabel("Email").fill("hello@example.com");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();

  const outs: [string, () => Promise<void>][] = [
    ["Close", () => press(hours.getByRole("button", { name: "Close", exact: true }), touch)],
    ["Escape", () => page.keyboard.press("Escape")],
    ["the browser's Back", () => page.evaluate(() => history.back())],
    ["a tap outside", () => (touch ? page.touchscreen.tap(195, 20) : page.mouse.click(200, 20))],
  ];
  for (const [index, [name, leave]] of outs.entries()) {
    await openHours(page, touch);
    // First a week that cannot be saved: the screen stays and says why.
    await hours.getByLabel("Tuesday closes", { exact: true }).fill("07:00");
    await leave();
    await expect(hours.getByRole("alert").filter({ hasText: "Tuesday closes at or before it opens" }), name).toBeVisible();
    await expect(hours.getByLabel("Tuesday closes", { exact: true })).toBeFocused();
    await expect(hours.getByRole("alert").filter({ hasText: "Not saved yet. Fix this, or leave again to drop it." }), name).toBeVisible();
    await hours.getByLabel("Tuesday closes", { exact: true }).fill(`1${index + 5}:30`);
    await leave();
    await expect(hours, name).toBeHidden();
    await expect(weekly(page).getByText(`8 am to ${index + 3}:30 pm`), name).toBeAttached();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`${SAMPLE}$`));
  }
  await expect(bar(page).getByText("Saved. It goes on your site when you tap Publish.")).toBeVisible();
});

test("one save at a time: a second Remove waits, and an answer is drawn only where it was asked for", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { sent, today } = await start(page, context, browserName, touch);
  const [a, b] = [dayAfter(today, 7), dayAfter(today, 9)];
  for (const day of [a, b]) {
    const view = await openHours(page, touch);
    await activate(page, view.getByRole("button", { name: "A day off or different hours" }), touch);
    const form = sheet(page, "Closed or different hours");
    await form.getByLabel("Which day?").fill(day);
    await save(form, touch);
    await press(form.getByRole("button", { name: "Done" }), touch);
  }
  let hold: (() => void) | null = null;
  await page.route("**/owner/edit/draft", async (route) => {
    await new Promise<void>((go) => { hold = go; });
    await route.fallback();
  });
  const view = await openHours(page, touch);
  await press(view.getByRole("button", { name: "Remove", exact: true }).first(), touch);
  await press(view.getByRole("button", { name: "Remove", exact: true }).nth(1), touch);
  await expect(says(view, "One moment, then try again.")).toBeVisible();
  await activate(page, view.getByRole("button", { name: "A day off or different hours" }), touch);
  await expect(view).toBeVisible();
  hold!();
  await expect(special(page).locator("dt")).toHaveText([days(b, b, today)]);
  expect(sent.filter((s) => s.name === "draft").map((s) => s.body.value)).toEqual([[closed(b)]]);

  // The answer to a save that was left behind does not draw over the next screen.
  await press(view.getByRole("button", { name: "Remove", exact: true }), touch);
  await expect.poll(() => sent.filter((s) => s.name === "draft").length).toBe(2);
  await page.keyboard.press("Escape");
  const more = await openMore(page, phone(page), touch);
  hold!();
  await expect(special(page)).toBeHidden();
  await expect(more).toBeVisible();
});

test("a refused box is never under the Save bar, at 320 wide too, and each day is a named group", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch);
  if (touch) await page.setViewportSize({ width: 320, height: 640 });
  const view = await openHours(page, touch);
  const tuesday = view.getByRole("group", { name: "Tuesday" });
  await expect(tuesday.getByText("Opens", { exact: true })).toBeVisible();
  for (const day of ["Tuesday", "Friday"]) {
    await view.getByLabel(`${day} closes`, { exact: true }).fill("06:00");
    await save(view, touch);
    const box = view.getByLabel(`${day} closes`, { exact: true });
    await expect(box).toBeFocused();
    await expect(view.getByRole("group", { name: day }).getByRole("alert")).toBeVisible();
    const [top, bottom] = await Promise.all([box.boundingBox(), view.locator(".savebar").boundingBox()]);
    expect(top!.y + top!.height).toBeLessThanOrEqual(bottom!.y + 0.5);
    await box.fill("17:00");
  }
  await axeClean(page);
});

test("what is on the screen is said: the words a closure replaces, the announcement left behind, and where focus goes after Undo", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { today } = await start(page, context, browserName, touch);
  const day = dayAfter(today, 9);
  let hours = await openHours(page, touch);
  await activate(page, hours.getByRole("button", { name: "A day off or different hours" }), touch);
  const view = sheet(page, "Closed or different hours");
  await view.getByLabel("Which day?").fill(day);
  await view.getByLabel("Also say so at the top of the site").check();
  await expect(view.getByLabel("Announcement")).toHaveAccessibleDescription(`This replaces: ${sampleSite.notice.text}`);
  await save(view, touch);
  // Kept first: a Back pressed while the save is on its way is overtaken by the screen that says it was saved.
  await expect(view.getByRole("button", { name: "Done", exact: true })).toBeVisible();
  await press(view.getByRole("button", { name: "Back" }), touch);
  hours = sheet(page, "Hours");
  await press(hours.getByRole("button", { name: "Remove", exact: true }), touch);
  const left = `The announcement still says: ${closureNotice(closed(day), today)}`;
  await expect(hours.locator("[aria-live=polite]").filter({ hasText: /\S/ })).toHaveText(`Saved, not published. ${left} Close this, then press Publish when you're ready.`);
  await expect(hours.getByRole("button", { name: "Take it down" })).toHaveAccessibleDescription(left);
  await page.keyboard.press("Escape");

  await openAsk(page, phone(page), touch);
  await askBox(page).fill("closed tomorrow");
  await press(editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
  await activate(page, answered(page).getByRole("button", { name: "Undo", exact: true }), touch);
  await expect(editorHost(page).getByText(/^Undid: closed/).filter({ visible: true }).first()).toBeVisible();
});

test("a phone number that stands elsewhere too gets the Google link in the same line", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch);
  await page.route("**/owner/edit/same", (route) => route.fulfill({ json: { ok: true, places: [{ page: "/", pointer: "/x", where: "Home" }], total: 1 } }));
  await activate(page, phone(page), touch);
  await (await typingBox(page, touch)).fill("(555) 010-0188");
  await press(page.getByRole("button", { name: "Done", exact: true }), touch);
  await expect(bar(page).locator("p").filter({ hasText: "Also in 1 other place. Change that too?" })).toBeVisible();
  await expect(bar(page).getByRole("link", { name: "Also update your Google profile (opens in a new tab)" })).toBeVisible();
});

test("after Yes the saved line says the hours changed", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { today } = await start(page, context, browserName, touch);
  const day = [3, 4].map((n) => dayAfter(today, n)).find((date) => new Date(`${date}T00:00:00Z`).getUTCDay() !== 0)!;
  await activate(page, announcement(page), touch);
  await (await typingBox(page, touch)).fill(`Closed ${days(day, day, today)}. Happy holidays!`);
  await press(page.getByRole("button", { name: "Done", exact: true }), touch);
  const yes = bar(page).getByRole("button", { name: "Yes", exact: true });
  await expect(yes).toBeVisible();
  // The button is read with its question.
  await expect(yes).toHaveAccessibleDescription(/\S.*\?$/);
  await activate(page, yes, touch);
  await expect(bar(page).getByText(`${days(day, day, today)} now shows as closed in your hours. Saved, not published.`)).toBeVisible();
  // Any other save has its own line again.
  await activate(page, phone(page), touch);
  await (await typingBox(page, touch)).fill("(555) 010-0166");
  await press(page.getByRole("button", { name: "Done", exact: true }), touch);
  await expect(bar(page).getByText("Saved. It goes on your site when you tap Publish.", { exact: true })).toBeVisible();
});

test("the Hours list keeps its place after Save, with the changed day in view", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await start(page, context, browserName, touch);
  for (const [width, height] of touch ? [[390, 844], [320, 640]] : [[1280, 560]]) {
    await page.setViewportSize({ width: width!, height: height! });
    const view = await openHours(page, touch);
    const box = view.getByLabel("Saturday closes", { exact: true });
    await box.scrollIntoViewIfNeeded();
    await box.fill(width === 320 ? "14:30" : "15:30");
    const scroller = view.locator(".sbody");
    const before = await scroller.evaluate((node) => node.scrollTop);
    expect(before).toBeGreaterThan(100);
    await save(view, touch);
    await expect(says(view, "Saved, not published.")).toBeInViewport();
    expect(Math.abs((await scroller.evaluate((node) => node.scrollTop)) - before), `${width} wide`).toBeLessThanOrEqual(80);
    const [row, footer, body] = await Promise.all([box.boundingBox(), view.locator(".savebar").boundingBox(), scroller.boundingBox()]);
    expect(row!.y).toBeGreaterThanOrEqual(body!.y);
    expect(row!.y + row!.height).toBeLessThanOrEqual(footer!.y + 0.5);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();
  }
});

test("Yes that puts the hours back as they are live says nothing about them, then or at the next save", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  // The first load only says what day it is for the rig; the site is then made with that day off live.
  const { today } = await start(page, context, browserName, touch);
  const day = [3, 4].map((n) => dayAfter(today, n)).find((date) => new Date(`${date}T00:00:00Z`).getUTCDay() !== 0)!;
  const words = closureNotice(closed(day), today);
  await page.unrouteAll();
  await start(page, context, browserName, touch, SAMPLE, { notice: { text: words, endsOn: day }, specialHours: [closed(day)] });
  const remove = async (): Promise<void> => {
    const hours = await openHours(page, touch);
    await press(hours.getByRole("button", { name: "Remove", exact: true }), touch);
    await expect(hours.getByText(/^The announcement still says/).first()).toBeAttached();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();
  };
  const type = async (text: string): Promise<void> => {
    await activate(page, announcement(page), touch);
    await (await typingBox(page, touch)).fill(text);
    await press(page.getByRole("button", { name: "Done", exact: true }), touch);
    await expect(page.locator("[contenteditable]")).toHaveCount(0);
  };
  await remove();
  await type("Something else");
  await type(words);
  await activate(page, bar(page).getByRole("button", { name: "Yes", exact: true }), touch);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  const said = bar(page).getByText(/now shows as closed in your hours/);
  await expect(said).toHaveCount(0);
  await remove();
  await expect(bar(page).getByText("Saved. It goes on your site when you tap Publish.", { exact: true })).toBeVisible();
  await expect(said).toHaveCount(0);
});

test("where the Save bar is too tall to stick, Save and the line that says it was kept both show", async ({ page, context, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "a short, narrow screen");
  await start(page, context, browserName, true);
  await page.setViewportSize({ width: 320, height: 440 });
  const view = await openHours(page, true);
  // Large text puts the line under the button.
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.textContent = ".savebar p{flex:1 1 100%;font-size:2rem}";
    document.getElementById("hl-edit-host")!.shadowRoot!.append(style);
  });
  await view.getByLabel("Saturday closes", { exact: true }).fill("15:30");
  await save(view, true);
  await expect(view.locator(".savebar.flow")).toHaveCount(1);
  await expect(view.getByRole("button", { name: "Save", exact: true })).toBeFocused();
  const [line, body] = await Promise.all([says(view, "Saved, not published.").boundingBox(), view.locator(".sbody").boundingBox()]);
  expect(line!.y).toBeGreaterThanOrEqual(body!.y - 0.5);
  expect(line!.y + line!.height).toBeLessThanOrEqual(body!.y + body!.height + 0.5);
});

test("each of the hours screens says what to do after a save", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { today } = await start(page, context, browserName, touch);
  const next = "Close this, then press Publish when you're ready.";
  const view = await openHours(page, touch);
  await view.getByLabel("Monday closes", { exact: true }).fill("18:00");
  await save(view, touch);
  await expect(view.getByText(next, { exact: true })).toBeVisible();
  await activate(page, view.getByRole("button", { name: "A day off or different hours" }), touch);
  const closure = sheet(page, "Closed or different hours");
  await closure.getByLabel("Which day?").fill(dayAfter(today, 8));
  await save(closure, touch);
  await expect(closure.getByText(next, { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  const list = await openScreen(page, await openMore(page, phone(page), touch), "Business", touch);
  const notice = await openScreen(page, list, "Announcement", touch);
  await notice.getByRole("textbox", { name: "Words" }).fill("Holiday orders close soon");
  await save(notice, touch);
  await expect(notice.getByText(next, { exact: true })).toBeVisible();
  // The bar's own saved line stays as it was (.ol is that line; the bar also holds what is read out).
  await page.keyboard.press("Escape");
  await expect(bar(page).locator(".ol").getByText(next)).toHaveCount(0);
});

test("leaving twice drops only what cannot be saved: the other days, the note and the other details are kept", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { sent } = await start(page, context, browserName, touch);
  const drop = "Not saved yet. Fix this, or leave again to drop it.";
  const hours = await openHours(page, touch);
  await hours.getByLabel("Tuesday closes", { exact: true }).fill("07:00");
  await hours.getByLabel("Friday closes", { exact: true }).fill("18:30");
  await hours.getByLabel("Note about hours").fill("Bread is out at eight.");
  await page.keyboard.press("Escape");
  await expect(hours.getByRole("alert").filter({ hasText: drop })).toBeVisible();
  await expect(hours.getByLabel("Tuesday closes", { exact: true })).toBeFocused();
  await axeClean(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  const kept = sent.filter((s) => s.name === "draft").map((s) => [s.body.pointer, s.body.value] as const);
  const week = kept.filter(([pointer]) => pointer === "/hours").pop()![1] as Record<string, { closes: string }>;
  expect([week.tuesday.closes, week.friday.closes]).toEqual(["17:00", "18:30"]);
  expect(kept.some(([pointer, value]) => pointer === "/hoursNote" && value === "Bread is out at eight.")).toBe(true);
  await expect(bar(page).getByRole("button", { name: "2 changes", exact: true })).toBeVisible();

  const list = await openScreen(page, await openMore(page, phone(page), touch), "Business", touch);
  const contact = await openScreen(page, list, "Phone, email and address", touch);
  await contact.getByLabel("Email").fill("not an email");
  await contact.getByLabel("Address line 1").fill("9 Oven Lane");
  await press(contact.getByRole("button", { name: "Back", exact: true }), touch);
  await expect(contact.getByRole("alert").filter({ hasText: drop })).toBeVisible();
  await expect(contact.getByLabel("Email")).toBeFocused();
  await press(contact.getByRole("button", { name: "Back", exact: true }), touch);
  await expect(sheet(page, "Business")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bar(page).getByRole("button", { name: "3 changes", exact: true })).toBeVisible();

  // With no connection too: the second try leaves.
  await page.route("**/owner/edit/draft", (route) => route.abort());
  const again = await openHours(page, touch);
  await again.getByLabel("Note about hours").fill("Closed on snow days.");
  await page.keyboard.press("Escape");
  await expect(again.getByRole("alert").filter({ hasText: LOST })).toBeVisible();
  await expect(again.getByRole("alert").filter({ hasText: "Fix this" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await expect(bar(page).getByRole("button", { name: "3 changes", exact: true })).toBeVisible();
});

test("a lost connection is no wrong value: the second way out sends everything again, and drops only what still cannot go", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { sent } = await start(page, context, browserName, touch);
  const down = async (): Promise<void> => void (await page.route("**/owner/edit/draft", (route) => route.abort()));
  const up = (): Promise<void> => page.unroute("**/owner/edit/draft");
  const back = (dlg: Locator): Promise<void> => press(dlg.getByRole("button", { name: "Back", exact: true }), touch);
  const list = await openScreen(page, await openMore(page, phone(page), touch), "Business", touch);
  const contact = await openScreen(page, list, "Phone, email and address", touch);
  // Down on the first way out, back on the second: both are saved, the one never tried too.
  await down();
  await contact.getByLabel("Phone", { exact: true }).fill("(555) 010-0177");
  await contact.getByLabel("Address line 1").fill("9 Oven Lane");
  await back(contact);
  await expect(contact.getByRole("alert").filter({ hasText: LOST })).toBeVisible();
  await expect(contact.getByLabel("Phone", { exact: true })).toBeFocused();
  await expect(contact.getByLabel("Phone", { exact: true })).not.toHaveAttribute("aria-invalid", "true");
  await axeClean(page);
  await up();
  sent.length = 0;
  await back(contact);
  await expect(sheet(page, "Business")).toBeVisible();
  expect(sent.filter((s) => s.name === "draft").map((s) => s.body.pointer)).toEqual(["/phone", "/address"]);
  await page.keyboard.press("Escape");
  await expect(bar(page).getByRole("button", { name: "2 changes", exact: true })).toBeVisible();

  // The announcement: its words and its day, the same way.
  const again = await openScreen(page, await openMore(page, phone(page), touch), "Business", touch);
  const notice = await openScreen(page, again, "Announcement", touch);
  await down();
  await notice.getByLabel("Words").fill("Back on Tuesday");
  await page.keyboard.press("Escape");
  await expect(notice.getByRole("alert").filter({ hasText: LOST })).toBeVisible();
  await up();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await expect(announcement(page)).toHaveText("Back on Tuesday");

  // A wrong value beside a lost one: with the connection back the good one is saved, and the wrong one is a first refusal, said and kept.
  const third = await openScreen(page, await openMore(page, phone(page), touch), "Business", touch);
  const more = await openScreen(page, third, "Phone, email and address", touch);
  await more.getByLabel("Email").fill("not an email");
  await more.getByLabel("Address line 2").fill("Second floor");
  await down();
  await back(more);
  await expect(more.getByRole("alert").filter({ hasText: LOST })).toBeVisible();
  await up();
  sent.length = 0;
  await back(more);
  await expect(more.getByRole("alert").filter({ hasText: "Not saved yet. Fix this, or leave again to drop it." })).toBeVisible();
  await expect(more.getByRole("alert").filter({ hasText: "Couldn't reach the site" })).toHaveCount(0);
  await expect(more.getByLabel("Email")).toBeFocused();
  await expect(more.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
  expect(sent.filter((s) => s.name === "draft").map((s) => s.body.pointer)).toEqual(["/email", "/address"]);
  await expect.poll(async () => (await bar(page).innerText()).match(/\d+ changes/)?.[0]).toBe("3 changes");
  // The next way out, with nothing changed, asks for nothing more and drops only the wrong one.
  await back(more);
  await expect(sheet(page, "Business")).toBeVisible();
  expect(sent.filter((s) => s.name === "draft")).toHaveLength(2);
  await page.keyboard.press("Escape");
  await expect(bar(page).getByRole("button", { name: "3 changes", exact: true })).toBeVisible();
});

test("a way out pressed while a save is on its way waits for the answer, and nothing is dropped unseen", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { sent } = await start(page, context, browserName, touch);
  const pointers = (): unknown[] => sent.filter((s) => s.name === "draft").map((s) => s.body.pointer);
  const twice = async (): Promise<void> => { await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); };
  const contact = async (): Promise<Locator> => openScreen(page, await openScreen(page, await openMore(page, phone(page), touch), "Business", touch), "Phone, email and address", touch);
  const DRAFT = "**/owner/edit/draft";
  const closed = page.locator("dialog.sheet");

  // The retry after a lost connection, slow: a second Escape does not cut it short.
  let view = await contact();
  await page.route(DRAFT, (route) => route.abort());
  await view.getByLabel("Phone", { exact: true }).fill("(555) 010-0177");
  await view.getByLabel("Address line 1").fill("9 Oven Lane");
  await page.keyboard.press("Escape");
  await expect(view.getByRole("alert").filter({ hasText: LOST })).toBeVisible();
  await page.unroute(DRAFT);
  sent.length = 0;
  let answer = await holdBack(page, DRAFT);
  await twice();
  await expect(view).toBeVisible();
  answer.letGo();
  await expect(closed).toBeHidden();
  expect(pointers()).toEqual(["/phone", "/address"]);
  await page.unroute(DRAFT);

  // The same with a wrong value: it is said, not dropped by the press that came too early.
  view = await contact();
  await view.getByLabel("Email").fill("not an email");
  sent.length = 0;
  answer = await holdBack(page, DRAFT);
  await twice();
  answer.letGo();
  await expect(view.getByRole("alert").filter({ hasText: "Fix this, or leave again to drop it." })).toBeVisible();
  expect(pointers()).toEqual(["/email"]);
  await page.keyboard.press("Escape");
  await expect(closed).toBeHidden();
  await page.unroute(DRAFT);

  // Save itself on its way: one Escape is remembered, and it leaves once the answer is in.
  view = await contact();
  await view.getByLabel("Address line 2").fill("Second floor");
  sent.length = 0;
  answer = await holdBack(page, DRAFT);
  await press(view.getByRole("button", { name: "Save", exact: true }), touch);
  await twice();
  await expect(view).toBeVisible();
  answer.letGo();
  await expect(closed).toBeHidden();
  expect(pointers()).toEqual(["/address"]);
  await expect(bar(page).getByRole("button", { name: "2 changes", exact: true })).toBeVisible();
});

test("Closed or different hours: a way out pressed during Save keeps the reason Save was refused for", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { today } = await start(page, context, browserName, touch);
  const KEEP = "Not saved yet. Press Save to keep this, or leave again to drop it.";
  const view = await openClosure(page, touch);
  await view.getByLabel("Which day?").fill(dayAfter(today, 40));
  const tick = view.getByLabel("Also say so at the top of the site");
  await tick.check();
  const words = view.getByLabel("Announcement", { exact: true });
  await words.fill("We are closed that day. ".repeat(8).trim());
  const alert = view.getByRole("alert");

  const answer = await holdBack(page, "**/owner/edit/closure");
  await press(view.getByRole("button", { name: "Save", exact: true }), touch);
  await page.keyboard.press("Escape");
  await expect(view).toBeVisible();
  answer.letGo();
  await expect(alert.filter({ hasText: KEEP })).toBeVisible();
  // The site's own reason stands in front of it, and the box it is about is marked and has the cursor.
  expect((await alert.innerText()).trim()).toMatch(/^\S.*120.*\. Not saved yet\. Press Save to keep this, or leave again to drop it\.$/);
  await expect(words).toHaveAttribute("aria-invalid", "true");
  await expect(words).toBeFocused();
  await axeClean(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await page.unroute("**/owner/edit/closure");

  // No connection: that is said too, and no box is wrong, so the cursor is on Save.
  const again = await openClosure(page, touch);
  await again.getByLabel("Which day?").fill(dayAfter(today, 40));
  let fail = (): void => undefined;
  const held = new Promise<void>((go) => { fail = go; });
  await page.route("**/owner/edit/closure", async (route) => { await held; await route.abort(); });
  await press(again.getByRole("button", { name: "Save", exact: true }), touch);
  await page.keyboard.press("Escape");
  fail();
  await expect(again.getByRole("alert").filter({ hasText: KEEP })).toContainText("Couldn't reach the site");
  await expect(again.getByRole("button", { name: "Save", exact: true })).toBeFocused();
  // Something new typed: the old reason is no longer about it.
  await again.getByLabel("Which day?").fill(dayAfter(today, 41));
  await press(again.getByRole("button", { name: "Back", exact: true }), touch);
  await expect(again.getByRole("alert")).toHaveText(KEEP);
  await press(again.getByRole("button", { name: "Back", exact: true }), touch);
  await expect(again).toBeHidden();
});

test("one press of Escape is one way out, also when the browser will not let it be held", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const { today } = await start(page, context, browserName, touch);
  const closedSheet = page.locator("dialog.sheet");
  // Chrome lets a page hold a dialog open once; without a key or a tap since then, the next Escape shuts it whatever the page says. So the
  // new value comes by itself between the two (as from a phone's date wheel or by voice), and nothing asks the page anything until then:
  // Playwright's own questions count as a tap.
  await page.evaluate(() => {
    const seen: boolean[] = [];
    (window as unknown as { held: boolean[] }).held = seen;
    document.getElementById("hl-edit-host")!.shadowRoot!.addEventListener("cancel", (e) => seen.push(e.cancelable), true);
  });
  const between = async (box: Locator, value: string, settles = 1200): Promise<void> => {
    await box.evaluate((node: HTMLInputElement, to) => void setTimeout(() => {
      node.value = to;
      for (const name of ["input", "change"]) node.dispatchEvent(new Event(name, { bubbles: true }));
    }, 700), value);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(settles);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  };
  const lastHeld = (): Promise<boolean | undefined> => page.evaluate(() => (window as unknown as { held: boolean[] }).held.at(-1));

  const view = await openClosure(page, touch);
  await view.getByLabel("Which day?").fill(dayAfter(today, 40));
  await between(view.getByLabel("Which day?"), dayAfter(today, 41));
  expect(await lastHeld(), "the browser would not hold this one").toBe(false);
  await expect(says(view, "Not saved yet.")).toBeVisible();
  await expect(view.getByLabel("Which day?")).toHaveValue(dayAfter(today, 41));
  await axeClean(page);
  await page.keyboard.press("Escape");
  await expect(closedSheet).toBeHidden();

  // The Announcement screen: first a lost connection, then words that cannot be saved.
  const list = await openScreen(page, await openMore(page, phone(page), touch), "Business", touch);
  const notice = await openScreen(page, list, "Announcement", touch);
  const words = notice.getByLabel("Words");
  await page.route("**/owner/edit/draft", (route) => route.abort());
  await words.fill("Back on Tuesday");
  // A save that is stopped is tried once more before it says so.
  await between(words, "", 3000);
  expect(await lastHeld(), "the browser would not hold this one").toBe(false);
  await expect(notice.getByRole("alert")).toContainText("Not saved yet. Fix this, or leave again to drop it.");
  await expect(words).toHaveValue("");
  await expect(words).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(closedSheet).toBeHidden();
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});
