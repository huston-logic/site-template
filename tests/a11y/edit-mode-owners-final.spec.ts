import { expect, test, type Locator, type Page } from "@playwright/test";
import { askAbout, askBox, axeClean, changeWords, chat, demoHeadline, editorHost, holdBack, isTouch, openOwnerDemo, openTryDemo, press, sheet } from "./edit-sheet-support";
import { bar, button, open, replies } from "./chat-support";
import { dayAfter, weekdayName } from "./hours-support";

// What three owners met in the last round (2026-12-29): a press that is lost, a change said in words nobody uses or not shown where it is,
// and an answer with nothing to press.

test("one press on Undo undoes while Your changes is open beside the page, whatever else the bar holds", async ({ page, browserName }, testInfo) => {
  test.skip(isTouch(testInfo), "a computer's side panel");
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, browserName);
  await askAbout(page, demoHeadline(page), false, "make this shorter");
  await expect(demoHeadline(page)).toHaveText("A shorter headline");
  await expect(chat(page)).toBeVisible();
  await bar(page).getByRole("button", { name: "1 change", exact: true }).click();
  await expect(sheet(page, "Your changes")).toBeVisible();
  const at = await bar(page).getByRole("button", { name: /^Undo/ }).evaluate((node) => { const r = node.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await page.mouse.click(at[0], at[1]);
  await expect(demoHeadline(page)).not.toHaveText("A shorter headline");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});

test("a second press on Undo waits its turn while the first is on its way", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, browserName);
  const was = await demoHeadline(page).innerText();
  await expect(demoHeadline(page)).toHaveAttribute("tabindex", "0");
  await changeWords(page, demoHeadline(page), touch, "First words");
  await changeWords(page, demoHeadline(page), touch, "Second words");
  const answer = await holdBack(page, "**/owner/edit/history");
  const undo = bar(page).getByRole("button", { name: /^Undo/ });
  await press(undo, touch);
  await press(undo, touch);
  answer.letGo();
  await expect(demoHeadline(page)).toHaveText(was);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});

/** A press as a hand makes it: down, a tenth of a second, up, at one place on the glass, whatever moves meanwhile. */
async function hold(page: Page, target: Locator, touch: boolean, meanwhile: () => Promise<void> = () => page.waitForTimeout(110)): Promise<void> {
  const box = (await target.boundingBox())!;
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  if (!touch) {
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await meanwhile();
    await page.mouse.up();
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
  await meanwhile();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

/** The first item of each of these parts is taken out, one after the other. */
async function takeOut(page: Page, touch: boolean, parts: readonly string[]): Promise<Locator> {
  for (const part of parts) {
    await press(page.locator(`[data-block="${part}"]`).getByRole("button", { name: /: options$/ }).first(), touch);
    await press(sheet(page).getByRole("button", { name: "Remove", exact: true }), touch);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  }
  return page.getByRole("button", { name: /^Take back/ });
}

test("the page never slides away under a finger: Take back pressed the moment the sheet is gone", async ({ page, browserName }, testInfo) => {
  test.skip(browserName !== "chromium", "touches are Chromium's own");
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["highlights", "hiring"]);
  // The very first change of a visit has a tip beside it; this is about the ones after it.
  await press(await takeOut(page, touch, ["highlights"]), touch);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  const back = await takeOut(page, touch, ["highlights"]);
  await hold(page, back, touch);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});

test("a press while another change is saved is not lost, and neither is one that is down while the page is drawn again", async ({ page, browserName }, testInfo) => {
  test.skip(browserName !== "chromium", "touches are Chromium's own");
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["highlights", "faq"]);
  const back = await takeOut(page, touch, ["highlights", "faq"]);
  await expect(back).toHaveCount(2);
  // The first is on its way, and the second is pressed before its answer.
  const saving = await holdBack(page, "**/owner/edit/layout");
  await press(back.last(), touch);
  await press(back.first(), touch);
  saving.letGo();
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  // The same pressed down before the answer to the first, and let go after it.
  await takeOut(page, touch, ["highlights", "faq"]);
  await expect(back).toHaveCount(2);
  await page.waitForTimeout(1000); // the page's own scroll to the place is over
  const again = await holdBack(page, "**/owner/edit/layout");
  await press(back.last(), touch);
  await back.first().evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
  await hold(page, back.first(), touch, async () => { again.letGo(); await page.waitForTimeout(700); });
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});

for (const demo of [false, true]) test(`a closing asked for in words shows its announcement where it will be, and "actually undo that" takes both back${demo ? " in the demo" : ""}`, async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  // The owner's editor takes today from its Worker, the demo from the browser.
  const state = demo ? null : page.waitForResponse((response) => new URL(response.url()).pathname === "/owner/edit/state");
  if (demo) await openTryDemo(page, browserName, ["photo-text", "faq"]);
  else await open(page, browserName);
  const today = state ? ((await (await state).json()) as { today: string }).today : new Date().toISOString().slice(0, 10);
  const shown = page.locator("[data-hl-strip=notice]");
  await expect(shown).toHaveCount(0);
  // A day with two readings: the question says what was asked, and the box is empty for the next thing.
  const day = weekdayName(dayAfter(today, 2));
  await askBox(page).fill(`We are closed next ${day}`);
  await press(button(page, "Send"), touch);
  const which = editorHost(page).getByRole("group", { name: new RegExp(`Which ${day} do you mean\\?`) });
  await expect(which.getByRole("button")).toHaveCount(2);
  await expect(askBox(page)).toHaveValue("");
  await press(which.getByRole("button").last(), touch);
  // The template's site shows no hours and has no announcement: it is drawn above the header, in view, and says it is not published.
  await expect(shown).toBeInViewport();
  await expect(shown.getByRole("region", { name: "Announcement, not published" })).toContainText(/closed/i);
  await expect(shown).toContainText("New, not published");
  await axeClean(page);
  await press(shown.getByRole("button", { name: "Change the announcement" }), touch);
  await expect(sheet(page, "Announcement").getByLabel("Words", { exact: true })).toHaveValue(/closed/i);
  await page.keyboard.press("Escape");
  await askBox(page).fill("actually undo that");
  await press(button(page, "Send"), touch);
  await expect(shown).toHaveCount(0);
  await expect(bar(page).getByText("No changes yet")).toBeAttached();
  await expect(editorHost(page).getByRole("button", { name: "Send to a person" }).filter({ visible: true })).toHaveCount(0);
});

test("what can't be done comes with an offer to press, and Send to a person opens with the owner's own words", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await open(page, browserName);
  const asked = "i want people to order online and pay with their card";
  const offer = "I can add a part that says how to order, with a button to call you.";
  await replies(
    rig,
    () => [["leave_out", { what: "Taking cards on your site needs a payment service, which a person sets up.", kind: "person", page: "", instead: offer }]],
    () => [["ask_owner", { question: "Which number should it call?", choices: [] }]],
  );
  await askBox(page).fill(asked);
  await press(button(page, "Send"), touch);
  const yes = chat(page).getByRole("button", { name: "Yes, do that", exact: true });
  await expect(yes).toBeVisible();
  await expect(yes).toHaveAccessibleDescription(offer);
  await expect(chat(page).getByText(offer)).toBeVisible();
  await axeClean(page);
  await press(chat(page).getByRole("button", { name: "Send to a person" }), touch);
  const person = sheet(page, "Send to a person");
  await expect(person.getByLabel("What do you need? Say it in your own words.")).toHaveValue(asked);
  await press(person.getByRole("button", { name: "Back" }), touch);
  await press(yes, touch);
  await expect(chat(page).getByText("Which number should it call?").first()).toBeVisible();
  await expect(chat(page).getByText("Yes, add a part that says how to order, with a button to call you")).toBeVisible();
});
