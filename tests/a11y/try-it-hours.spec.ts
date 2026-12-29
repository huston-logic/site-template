import { expect, test, type Locator, type Page } from "@playwright/test";
import { siteConfig } from "../../site.config";
import { sampleSite } from "../../src/content/sample-site";
import { todayIn } from "../../src/settings/notice";
import { activate, axeClean, demoHeadline, expectNoWrites, fromChanges, isTouch, openAsk, openMore, press, sheet, typingBox, watch, webkitHeaders, askBox, editorHost, answered } from "./edit-sheet-support";
import { shortDate } from "../../src/settings/special-hours";
import { announcement, askWhichDay, closed, closureNotice, dayAfter, days, expectFits, laterLine, openClosure, openHours, SAMPLE, save, says, special, weekly } from "./hours-support";

// Edit mode build 12, PR 4 in the demo: hours, days off and the announcement on the sample page, answered in the tab. Nothing is
// asked of /owner/ and nothing is written anywhere.
const TODAY = todayIn(siteConfig.business.timeZone, new Date());
const DAY = dayAfter(TODAY, 9);
const NEXT = dayAfter(TODAY, 11);
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode demo" });
const changes = (page: Page, n: number): Promise<void> => expect(bar(page).getByRole("button", { name: n === 1 ? "1 change" : `${n} changes`, exact: true })).toBeVisible();

let seen: ReturnType<typeof watch> = [];
test.beforeEach(async ({ page, browserName }, testInfo) => {
  if (isTouch(testInfo)) await page.setViewportSize({ width: 390, height: 844 });
  await webkitHeaders(page, browserName);
  seen = watch(page);
  await page.goto(`${SAMPLE}?try-it`);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});
test.afterEach(() => expectNoWrites(seen));

test("regular hours: tap the hours, one time, Save; the page shows it and it is one step", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const view = await openHours(page, touch);
  await expect(view.getByLabel("Monday opens", { exact: true })).toHaveValue("08:00");
  // A day that is already the same as the day above has no button for it; a closed day shows no times.
  await expect(view.getByRole("button", { name: "Same as the day above" })).toHaveCount(2);
  await expect(view.getByLabel("Sunday opens", { exact: true })).toBeHidden();
  await expectFits(page);
  await axeClean(page);
  await view.getByLabel("Monday closes", { exact: true }).fill("18:00");
  await expect(view.getByRole("button", { name: "Same as the day above" })).toHaveCount(3);
  await press(view.getByRole("button", { name: "Same as the day above" }).first(), touch);
  await expect(view.getByLabel("Tuesday closes", { exact: true })).toHaveValue("18:00");
  await save(view, touch);
  await expect(says(view, "Saved, not published.")).toBeVisible();
  const google = view.getByRole("link", { name: "Also update your Google profile" });
  await expect(google).toHaveAttribute("href", "https://business.google.com/");
  await expect(google).toHaveAttribute("target", "_blank");
  await expect(google).toHaveAttribute("rel", "noopener noreferrer");
  await expect(weekly(page).getByText("8 am to 6 pm")).toBeVisible();
  await expectFits(page);
  await page.keyboard.press("Escape");
  await expect(weekly(page)).toBeFocused();
  await changes(page, 1);
  await activate(page, bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect(weekly(page).getByText("8 am to 6 pm")).toHaveCount(0);
});

test("a day off with the box: one step puts the row under the hours and the words at the top; Undo takes both back", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const view = await openClosure(page, touch);
  await expect(view.getByRole("button", { name: "Closed", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(view.getByLabel("Also say so at the top of the site")).not.toBeChecked();
  await save(view, touch);
  await expect(view.getByRole("alert").getByText("Pick a real day.")).toBeVisible();
  await expect(view.getByLabel("Which day?")).toBeFocused();
  await view.getByLabel("Which day?").fill(DAY);
  await view.getByLabel("Last day, if more than one").fill(NEXT);
  await view.getByLabel("Also say so at the top of the site").check();
  await expect(view.getByLabel("Announcement")).toHaveValue(closureNotice(closed(DAY, NEXT), TODAY));
  await expect(view.getByText(`This replaces: ${sampleSite.notice.text}`)).toBeVisible();
  await expectFits(page);
  await axeClean(page);
  await save(view, touch);
  await expect(says(view, "Saved, not published.")).toBeVisible();
  await expect(view.getByText(laterLine(NEXT, TODAY))).toBeVisible();
  await expect(view.getByRole("link", { name: "Also update your Google profile" })).toBeVisible();
  await expect(view.getByRole("button", { name: "Done" })).toBeFocused();
  await expectFits(page);
  await axeClean(page);
  await press(view.getByRole("button", { name: "Done" }), touch);
  await expect(special(page).locator("dt")).toHaveText([days(DAY, NEXT, TODAY)]);
  await expect(special(page).locator("dd")).toHaveText(["closed"]);
  await expect(announcement(page)).toHaveText(closureNotice(closed(DAY, NEXT), TODAY));
  await activate(page, bar(page).getByRole("button", { name: /^Undo: closed / }), touch);
  await expect(special(page)).toBeHidden();
  await expect(announcement(page)).toHaveText(sampleSite.notice.text);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});

test("different hours, then Change and Remove from Hours; an announcement left behind is pointed out", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  let view = await openClosure(page, touch);
  await view.getByLabel("Which day?").fill(DAY);
  await press(view.getByRole("button", { name: "Open different hours" }), touch);
  await view.getByLabel("Opens", { exact: true }).fill("14:00");
  await view.getByLabel("Closes", { exact: true }).fill("10:00");
  await save(view, touch);
  await expect(view.getByRole("alert")).toContainText("closes at or before it opens");
  await expect(view.getByLabel("Closes", { exact: true })).toBeFocused();
  await expectFits(page);
  await axeClean(page);
  await view.getByLabel("Opens", { exact: true }).fill("10:00");
  await view.getByLabel("Closes", { exact: true }).fill("14:00");
  await save(view, touch);
  await expect(special(page).locator("dd")).toHaveText(["10 am to 2 pm"]);
  // Back leads to Hours, where the entry now is.
  await press(view.getByRole("button", { name: "Back" }), touch);
  view = sheet(page, "Hours");
  await expect(view.getByText(`${days(DAY, DAY, TODAY)}: 10 am to 2 pm`)).toBeVisible();
  await expectFits(page);
  await axeClean(page);
  await press(view.getByRole("button", { name: "Change", exact: true }), touch);
  view = sheet(page, "Closed or different hours");
  await expect(view.getByLabel("Which day?")).toHaveValue(DAY);
  await view.getByLabel("Which day?").fill(NEXT);
  await press(view.getByRole("button", { name: "Closed", exact: true }), touch);
  await view.getByLabel("Also say so at the top of the site").check();
  await save(view, touch);
  await expect(special(page).locator("dt")).toHaveText([days(NEXT, NEXT, TODAY)]);
  await press(view.getByRole("button", { name: "Back" }), touch);
  view = sheet(page, "Hours");
  await press(view.getByRole("button", { name: "Remove", exact: true }), touch);
  await expect(special(page)).toBeHidden();
  await expect(says(view, `The announcement still says: ${closureNotice(closed(NEXT), TODAY)}`)).toBeVisible();
  await expectFits(page);
  await press(view.getByRole("button", { name: "Take it down" }), touch);
  await expect(says(view, "Announcement taken down, not published.")).toBeVisible();
});

test("a sentence saves the day off with no AI and no credit, and its Undo takes it back; a date that isn't one is said", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.locator('[data-block="hero"] [data-hl-f="/title"]').scrollIntoViewIfNeeded();
  await openAsk(page, page.locator('[data-block="hero"] [data-hl-f="/title"]'), touch);
  const box = askBox(page);
  await box.fill("We're closed February 30");
  await press(editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
  await expect(editorHost(page).getByText("That date doesn't exist.")).toBeVisible();
  await box.fill("We're closed tomorrow");
  await press(editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
  const tomorrow = dayAfter(TODAY, 1);
  await expect(says(answered(page), `Done: closed ${days(tomorrow, tomorrow, TODAY)}.`)).toBeVisible();
  await expect(special(page).locator("dt")).toHaveText([days(tomorrow, tomorrow, TODAY)]);
  await expectFits(page);
  await axeClean(page);
  await press(answered(page).getByRole("button", { name: "Undo", exact: true }), touch);
  await expect(editorHost(page).getByText(/^Undid: closed /).filter({ visible: true }).first()).toBeVisible();
  await expect(special(page)).toBeHidden();
  await box.fill("We're closed the week of the 4th");
  await press(editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
  await expect(editorHost(page).getByText("On your own site, this asks the AI. You can also do it yourself:").filter({ visible: true })).toBeVisible();
  await expect(editorHost(page).locator('[data-act="own-job"]').filter({ visible: true })).toHaveText("We're closed or have different hours for a day");
});

test("next Friday is asked about, with the two dates to tap, and nothing is said about asks", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.locator('[data-block="hero"] [data-hl-f="/title"]').scrollIntoViewIfNeeded();
  await openAsk(page, page.locator('[data-block="hero"] [data-hl-f="/title"]'), touch);
  const { from, note } = await askWhichDay(page, touch, TODAY);
  await expect(note).toBeVisible();
  await expect(answered(page)).not.toContainText(/free|your asks/);
  await expect(special(page).locator("dt")).toContainText([days(from, from, TODAY)]);
});

test("the announcement types at once, with its last day beside Done: one save, one step; Take back on the words takes the day too", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await activate(page, announcement(page), touch);
  const box = await typingBox(page, touch);
  await expect(page.getByText("It stays up until you take it down.")).toBeVisible();
  if (touch) await expectFits(page);
  await axeClean(page);
  await box.fill("Pie orders close soon");
  await page.getByLabel("Show until", { exact: true }).fill(DAY);
  await expect(page.getByText(laterLine(DAY, TODAY))).toBeVisible();
  await press(page.getByRole("button", { name: "Done", exact: true }), touch);
  await expect(announcement(page)).toHaveText("Pie orders close soon");
  await changes(page, 1);
  await activate(page, bar(page).getByRole("button", { name: "Undo: the announcement" }), touch);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await expect(announcement(page)).toHaveText(sampleSite.notice.text);

  // Only the day: the words stay as they are.
  await activate(page, announcement(page), touch);
  await typingBox(page, touch);
  await page.getByLabel("Show until", { exact: true }).fill(DAY);
  await page.getByLabel("Show until", { exact: true }).press("Enter");
  await changes(page, 1);
  await expect(announcement(page)).toHaveText(sampleSite.notice.text);

  // A closure's day comes in with its words, and goes back with them; the day set alone returns.
  const ask = await openHours(page, touch);
  await activate(page, ask.getByRole("button", { name: "A day off or different hours" }), touch);
  const view = sheet(page, "Closed or different hours");
  await view.getByLabel("Which day?").fill(NEXT);
  await view.getByLabel("Also say so at the top of the site").check();
  await save(view, touch);
  await press(view.getByRole("button", { name: "Done" }), touch);
  // The day off, its words and its last day are one change, with one Take back.
  await changes(page, 1);
  await activate(page, bar(page).getByRole("button", { name: "1 change" }), touch);
  const list = sheet(page, "Your changes");
  await expect(list.getByRole("listitem")).toHaveCount(1);
  for (const line of [`Closed ${days(NEXT, NEXT, TODAY)}`, "Also says so at the top of the site", `Shows until ${shortDate(NEXT, TODAY)}`]) await expect(list.getByRole("listitem").getByText(line, { exact: true })).toBeVisible();
  await axeClean(page);
  await press(list.getByRole("listitem").getByRole("button"), touch);
  await expect(list.getByText(/^Announcement: shows until /)).toBeVisible();
  await expect(special(page)).toBeHidden();
  await expect(announcement(page)).toHaveText(sampleSite.notice.text);
  await changes(page, 1);
});

test("closed words at the top offer the day off in the hours: Yes is one step, and it goes at the next tap", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  // The next day the sample shop is open, as an owner would say it.
  const day = [3, 4, 5].map((n) => dayAfter(TODAY, n)).find((date) => new Date(`${date}T00:00:00Z`).getUTCDay() !== 0)!;
  const named = days(day, day, TODAY);
  const say = async (words: string): Promise<void> => {
    await activate(page, announcement(page), touch);
    await (await typingBox(page, touch)).fill(words);
    await press(page.getByRole("button", { name: "Done", exact: true }), touch);
    await expect(announcement(page)).toHaveText(words);
  };
  const question = bar(page).locator("p").filter({ hasText: `Show ${named} as closed in your hours too?` });
  await say(`We are closed this ${named}, for the holiday.`);
  await expect(question).toBeVisible();
  await axeClean(page);
  await activate(page, bar(page).getByRole("button", { name: "Yes", exact: true }), touch);
  await expect(special(page).locator("dt")).toHaveText([named]);
  await expect(bar(page).getByText(`${named} now shows as closed in your hours. Saved in this demo. Your real site does not change.`)).toBeVisible();
  await expect(question).toHaveCount(0);
  await expect(bar(page).getByRole("link", { name: "Also update your Google profile (opens in a new tab)" })).toBeVisible();
  await changes(page, 2);
  await activate(page, announcement(page), touch);
  await typingBox(page, touch);
  await expect(page.getByLabel("Show until", { exact: true })).toHaveValue(day);
  await page.keyboard.press("Escape");
  await activate(page, bar(page).getByRole("button", { name: /^Undo: closed / }), touch);
  await changes(page, 1);
  await expect(special(page)).toBeHidden();
  // Offered again, it goes at the next tap; words that are not a day off get no offer.
  await say(`Closed ${named}. Happy holidays!`);
  await expect(question).toBeVisible();
  await press(page.locator('[data-block="hero"] [data-hl-f="/title"]'), touch);
  await expect(question).toHaveCount(0);
  await page.keyboard.press("Escape");
  await say(`Happy holidays! We are closed this ${named}.`);
  await expect(question).toBeVisible();
  await say(`Closed ${named}. Closed ${days(dayAfter(day, 7), dayAfter(day, 7), TODAY)}.`);
  await page.waitForTimeout(300);
  await expect(bar(page).locator("p").filter({ hasText: "in your hours too" })).toHaveCount(0);
  await say("Closed-toe shoes are 20% off this Friday");
  await page.waitForTimeout(300);
  await expect(bar(page).locator("p").filter({ hasText: "in your hours too" })).toHaveCount(0);
});

test("Take it down from the words, and the Announcement screen from Business puts one up again", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await activate(page, announcement(page), touch);
  await typingBox(page, touch);
  await press(page.getByRole("button", { name: "Take it down" }), touch);
  await changes(page, 1);
  await expect(announcement(page)).toHaveText("This line will be removed");
  const more = await openMore(page, demoHeadline(page), touch);
  await activate(page, more.getByRole("button", { name: "Business", exact: true }), touch);
  await activate(page, sheet(page, "Business").getByRole("button", { name: "Announcement", exact: true }), touch);
  const view = sheet(page, "Announcement");
  await expect(view.getByRole("button", { name: "Take it down" })).toHaveCount(0);
  await view.getByLabel("Words").fill("x".repeat(121));
  await expect(view.getByText("1 letter too many")).toBeVisible();
  await save(view, touch);
  await expect(view.getByRole("alert").getByText("This announcement is 121 letters. It fits 120.")).toBeVisible();
  await view.getByLabel("Words").fill("Open again after the storm");
  await view.getByLabel("Show until").fill(DAY);
  await expectFits(page);
  await axeClean(page);
  await save(view, touch);
  await expect(says(view, "Saved, not published.")).toBeVisible();
  await expect(announcement(page)).toHaveText("Open again after the storm");
  await expectFits(page);
  await axeClean(page);
  await press(view.getByRole("button", { name: "Back" }), touch);
  await expect(sheet(page, "Business")).toBeVisible();
  await page.keyboard.press("Escape");
  await fromChanges(page, "Reset", touch);
  await expect(announcement(page)).toHaveText(sampleSite.notice.text);
});

test("a changed phone number points to Google in one quiet line, gone at the next tap", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const phone = page.locator('[data-block="business-details"] [data-hl-f="/phone"]');
  await phone.scrollIntoViewIfNeeded();
  await activate(page, phone, touch);
  const box = await typingBox(page, touch);
  await box.fill("(555) 010-0199");
  await press(page.getByRole("button", { name: "Done", exact: true }), touch);
  await expect(bar(page).getByRole("link", { name: "Also update your Google profile" })).toBeVisible();
  await axeClean(page);
});

test("at 320 wide every screen still fits", async ({ page }, testInfo) => {
  test.skip(!isTouch(testInfo), "phone only");
  await page.setViewportSize({ width: 320, height: 640 });
  const hours = await openHours(page, true);
  await expectFits(page);
  await hours.getByRole("button", { name: "A day off or different hours" }).tap();
  const view = sheet(page, "Closed or different hours");
  await view.getByLabel("Which day?").fill(DAY);
  await view.getByRole("button", { name: "Open different hours" }).tap();
  await view.getByLabel("Also say so at the top of the site").check();
  await expectFits(page);
  await save(view, true);
  await expect(says(view, "Saved, not published.")).toBeVisible();
  await expectFits(page);
  await page.keyboard.press("Escape");
  await announcement(page).tap();
  await typingBox(page, true);
  await expectFits(page);
});

test("the job function opens each screen, and the closure with its day, Closed and the box filled in", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  // Quick changes calls it from inside the editor (it is not on the page): a copy of the script hands it to this test.
  await page.route("**/_try-it/editor.js", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace("afterHydration(start, 0);", "window.hlJob = openHoursJob; afterHydration(start, 0);") });
  });
  await page.reload();
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  const job = (name: string, day?: string): Promise<boolean> => page.evaluate(([n, d]) => (window as unknown as { hlJob(name: string, day?: string): boolean }).hlJob(n!, d), [name, day]);
  expect(await job("something")).toBe(false);
  expect(await job("closure", DAY)).toBe(true);
  const view = sheet(page, "Closed or different hours");
  await expect(view.getByLabel("Which day?")).toHaveValue(DAY);
  await expect(view.getByRole("button", { name: "Closed", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(view.getByLabel("Also say so at the top of the site")).toBeChecked();
  await expect(view.getByRole("button", { name: "Back" })).toBeHidden();
  await save(view, touch);
  await press(view.getByRole("button", { name: "Done" }), touch);
  await expect(special(page).locator("dt")).toHaveText([days(DAY, DAY, TODAY)]);
  // A day that has passed is not filled in.
  await job("closure", dayAfter(TODAY, -1));
  await expect(view.getByLabel("Which day?")).toHaveValue("");
  await page.keyboard.press("Escape");
  for (const [name, title] of [["hours", "Hours"], ["announcement", "Announcement"]] as const) {
    await job(name);
    await expect(sheet(page, title)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();
  }
});
