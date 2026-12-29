import { readdirSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { askAbout, askBox, axeClean, changeWords, chat, chooseFile, demoHeadline, editorHost, holdBack, isTouch, openMore, openOwnerDemo, openTryDemo, press, say, seeChat, sheet } from "./edit-sheet-support";
import { bar, button, open, PICTURE, replies, sent } from "./chat-support";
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

/** Counts from now on how often the editor moves the page while no sheet is open. How far is not asked: on a slow machine the page may already stand near the place. */
async function countJumps(page: Page): Promise<() => Promise<number>> {
  await editorHost(page).evaluate((host) => {
    const own = window.scrollBy.bind(window) as (to: ScrollToOptions) => void;
    window.scrollBy = ((to: ScrollToOptions) => {
      own(to);
      if (!host.shadowRoot?.querySelector("dialog[open]")) document.documentElement.dataset.testJumps = String(Number(document.documentElement.dataset.testJumps ?? 0) + 1);
    }) as typeof window.scrollBy;
  });
  return () => page.evaluate(() => Number(document.documentElement.dataset.testJumps ?? 0));
}

test("the page never slides away under a finger: Take back pressed the moment the sheet is gone", async ({ page, browserName }, testInfo) => {
  test.skip(browserName !== "chromium", "touches are Chromium's own");
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["highlights", "hiring"]);
  // The very first change of a visit has a tip beside it; this is about the ones after it.
  await press(await takeOut(page, touch, ["highlights"]), touch);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  // The page goes to the place in one jump, a moment after the sheet is gone and sooner than a hand can aim. From then on it stands still: a slide would still be under way here.
  const jumps = await countJumps(page);
  const back = await takeOut(page, touch, ["highlights"]);
  await expect.poll(jumps).toBe(1);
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
  // The line over the page is short enough to be read whole; the reason is in the chat.
  if (touch) {
    const line = editorHost(page).locator(".chatline p").first();
    await expect(line).toHaveText(/^Done: closed .+\. The announcement says so\.$/);
    for (const width of [375, 320]) {
      await page.setViewportSize({ width, height: 700 });
      expect(await line.evaluate((node) => node.scrollHeight - node.clientHeight), `read whole at ${width}`).toBeLessThanOrEqual(1);
    }
    await page.setViewportSize({ width: 390, height: 844 });
  }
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

test("another design of a new part: it stays in view, and is said as a person sees it, here and where a design is picked", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  if (!touch) await page.setViewportSize({ width: 1440, height: 900 });
  const rig = await open(page, browserName);
  const photo = sent(page, "ask");
  const chooser = page.waitForEvent("filechooser");
  await press(button(page, "Add photo"), touch);
  await chooseFile(page, await chooser, { name: "Cake.jpg", mimeType: "image/jpeg", buffer: PICTURE });
  await expect(editorHost(page).getByRole("button", { name: "Remove Cake.jpg" })).toBeVisible();
  const other = (design: string) => (): [string, unknown][] => [["section", { section: 4, do: "design", to: 0, side: "none", design }]];
  await replies(
    rig,
    () => [["add_section", { design: "photo-text/photo-start", after: 3, words: [{ name: "image", text: "A made-up cake", target: (photo.at(-1)!.photos as string[])[0] }, { name: "heading", text: "Order ahead", target: "" }, { name: "paragraphs/1/text", text: "Two days before.", target: "" }] }]],
    other("photo-end"),
  );
  await say(page, "a part about ordering ahead", touch);
  const heading = page.getByRole("heading", { name: "Order ahead" });
  await expect(heading).toBeInViewport();
  await say(page, "the photo on the other side", touch);
  await expect(editorHost(page).getByText(/^(?:Changed: )?On a computer, \u201cOrder ahead\u201d has the photo on the right now\. On a phone it stays above the words/).filter({ visible: true }).first()).toBeVisible();
  // Long enough for the page's own scroll to be over.
  await page.waitForTimeout(1200);
  await expect(heading).toBeInViewport();
  await expect(page.locator('[data-block="photo-text"]').last().locator("img")).toBeInViewport({ ratio: 0.3 });
  if (touch) await seeChat(page, touch);
  await page.keyboard.press("Escape");
  const dlg = await openMore(page, heading, touch);
  await press(dlg.getByRole("button", { name: "How this part looks", exact: true }), touch);
  const picks = sheet(page, "How this part looks");
  await expect(picks.getByRole("button", { name: "The photo on the right" })).toHaveAttribute("aria-pressed", "true");
  await expect(picks.getByRole("button", { name: "The photo on the left", exact: true })).toBeVisible();
  await axeClean(page);
});

test("the chat opens at its end, also when a photo in it takes its time", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await open(page, browserName);
  const chooser = page.waitForEvent("filechooser");
  await press(button(page, "Add photo"), touch);
  await chooseFile(page, await chooser, { name: "Cake.jpg", mimeType: "image/jpeg", buffer: PICTURE });
  await expect(editorHost(page).getByRole("button", { name: "Remove Cake.jpg" })).toBeVisible();
  const question = (words: string) => (): [string, unknown][] => [["ask_owner", { question: words, choices: [] }]];
  const last = "Which day do you want to say, and what should it say? ".repeat(6).trim();
  await replies(rig, question("Where should it go?"), question("And what are its words? ".repeat(8).trim()), question(last));
  await say(page, "use this photo", touch);
  await say(page, "somewhere nice", touch);
  await say(page, "you choose", touch);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.route("**/owner/uploads/**", async (route) => { await page.waitForTimeout(500); await route.fallback(); });
  await seeChat(page, touch);
  await expect(chat(page).locator("img.chatpic")).toHaveCount(1);
  await expect.poll(() => chat(page).locator("img.chatpic").evaluate((img: HTMLImageElement) => img.complete && img.naturalHeight > 0)).toBe(true);
  await page.waitForTimeout(700);
  const gap = await chat(page).evaluate((dialog) => { const body = dialog.querySelector(".sbody")!; return Math.round(body.scrollHeight - body.scrollTop - body.clientHeight); });
  expect(gap, "nothing of the newest answer is under the edge").toBeLessThanOrEqual(1);
});

test("a photo added to a gallery is shown where it landed, and told by the part it is in", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  // Every picture the gallery shows is a file of the made-up site.
  const files = Object.fromEntries(readdirSync("public/images/examples").map((name) => [`public/images/examples/${name}`, "jpg-bytes"]));
  const rig = await open(page, browserName, ["gallery", "faq"], { files });
  const photo = sent(page, "ask");
  const chooser = page.waitForEvent("filechooser");
  await press(button(page, "Add photo"), touch);
  await chooseFile(page, await chooser, { name: "Cake.jpg", mimeType: "image/jpeg", buffer: PICTURE });
  await expect(editorHost(page).getByRole("button", { name: "Remove Cake.jpg" })).toBeVisible();
  await replies(rig, (...given: unknown[]) => {
    const list = /"list":"(l\d+)","each_item":"Photo"/.exec(JSON.stringify(given).replace(/\\+"/g, '"'))?.[1] ?? "l1";
    return [["add_item", { list, words: [{ name: "image", text: "A made-up wedding cake", target: (photo.at(-1)!.photos as string[])[0] }] }]];
  });
  await say(page, "put this one in the gallery too", touch);
  await expect(editorHost(page).getByText(/A new photo in \u201c[^\u201d]+\u201d on Edit demo, showing \u201cA made-up wedding cake\u201d/).filter({ visible: true }).first()).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(page.locator('[data-block="gallery"]').getByRole("img", { name: "A made-up wedding cake" })).toBeInViewport({ ratio: 0.3 });
});

test("Send to a person holds every word the owner said, the answer to a question too", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await open(page, browserName);
  const first = `I want a loyalty card on the site. ${"It gives a free coffee after ten. ".repeat(12)}`.trim();
  const second = `Only for regulars. ${"They show it at the counter. ".repeat(10)}The end is my own.`;
  await replies(rig, () => [["ask_owner", { question: "Who is it for?", choices: [] }]], () => [["leave_out", { what: "A loyalty card needs a person to set up.", kind: "person" }]]);
  await say(page, first, touch);
  await expect(chat(page).getByText("Who is it for?").first()).toBeVisible();
  await say(page, second, touch);
  await press(chat(page).getByRole("button", { name: "Send to a person", exact: true }).last(), touch);
  await expect(sheet(page, "Send to a person").getByLabel("What do you need? Say it in your own words.")).toHaveValue(`${first}\n${second}`);
});
