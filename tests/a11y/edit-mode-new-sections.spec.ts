// A section just added is changed in every way one on the site can be, before anything is published: its lists, its design, whether it
// shows, its buttons (docs/EDITING.md, "A new part is a whole part"). Signed in as the owner over the Worker's real routes, and in the
// demo. Phone (390 wide, touch) and 1280 by 800.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, isTouch, openMore, openOwnerDemo, openScreen, openTryDemo, press, sheet } from "./edit-sheet-support";

const card = (page: Page): Locator => page.locator("dialog.card[open]");
const cardButton = (page: Page, name: string): Locator => card(page).getByRole("button", { name, exact: true });
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode" });
const fresh = (page: Page): Locator => page.locator('[data-hl-b^="@"]');
const questions = (page: Page): Locator => fresh(page).locator('[data-hl-f$="/question"]').filter({ visible: true });
const addButton = (page: Page, name: string): Locator => fresh(page).getByRole("button", { name: new RegExp(`^${name} to `) });

/** A new Questions and answers section under the page's steps. */
async function addSection(page: Page, touch: boolean, title: RegExp): Promise<void> {
  const dlg = await openMore(page, page.locator('[data-block="steps"] [data-hl-f="/heading"]').first(), touch);
  const news = await openScreen(page, dlg, "New", touch);
  await press(news.getByRole("button", { name: "Section", exact: true }), touch);
  await press(sheet(page, "Add a section").getByRole("button", { name: title }), touch);
  await expect(fresh(page)).toBeVisible();
}
async function item(page: Page, words: RegExp, action: string, touch: boolean): Promise<void> {
  await press(fresh(page).getByRole("button", { name: new RegExp(`^${words.source}.*: options$`) }), touch);
  await press(page.getByRole("dialog").getByRole("button", { name: action, exact: true }), touch);
}

for (const demo of [false, true]) {
  test.describe(demo ? "in the demo" : "signed in", () => {
    test.beforeEach(async ({ page, browserName }, testInfo) => {
      await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
      await (demo ? openTryDemo : openOwnerDemo)(page, browserName, ["steps"]);
    });

    test("its questions are added, moved, hidden and taken out", async ({ page }, testInfo) => {
      const touch = isTouch(testInfo);
      await addSection(page, touch, /^Questions and answers/);
      const count = await questions(page).count();
      await activate(page, addButton(page, "Add a question"), touch);
      await page.keyboard.type("Do you deliver?");
      await activate(page, cardButton(page, "Next"), touch);
      await page.keyboard.type("Yes, within a day.");
      await activate(page, cardButton(page, "Done"), touch);
      await expect(questions(page)).toHaveCount(count + 1);
      await expect(questions(page).last()).toHaveText("Do you deliver?");
      await expect(questions(page).last()).toBeFocused();
      await axeClean(page);
      await item(page, /Do you deliver/, "Move up", touch);
      await expect(questions(page).nth(count - 1)).toHaveText("Do you deliver?");
      await expect(page.getByRole("dialog").getByRole("button", { name: "Move up", exact: true })).toBeFocused();
      await page.keyboard.press("Escape");
      await item(page, /Do you deliver/, "Hide", touch);
      await expect(questions(page)).toHaveCount(count);
      await press(fresh(page).getByRole("button", { name: /^Show again/ }), touch);
      await expect(questions(page)).toHaveCount(count + 1);
      await item(page, /Do you deliver/, "Remove", touch);
      await expect(questions(page)).toHaveCount(count);
      await expect(bar(page).getByText(/Undo brings it back/)).toBeAttached();
      await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
      await expect(questions(page).nth(count - 1)).toHaveText("Do you deliver?");
    });

    test("words typed before stay when its list changes, and the part is hidden and shown again", async ({ page }, testInfo) => {
      const touch = isTouch(testInfo);
      await addSection(page, touch, /^Questions and answers/);
      const words = questions(page).first();
      await activate(page, words, touch);
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type("Where are you?");
      await press(page.getByRole("button", { name: "Done", exact: true }), touch);
      await expect(words).toHaveText("Where are you?");
      const second = String(await questions(page).nth(1).textContent());
      await item(page, new RegExp(second.slice(0, 12).replace(/[^A-Za-z ]/g, ".")), "Move up", touch);
      await page.keyboard.press("Escape");
      await expect(questions(page).nth(1)).toHaveText("Where are you?");
      const dlg = await openMore(page, questions(page).nth(1), touch);
      await press(dlg.getByRole("group", { name: "This part of the page" }).getByRole("button", { name: "Hide", exact: true }), touch);
      await expect(fresh(page)).toBeHidden();
      await press(page.getByRole("button", { name: /^Show again/ }), touch);
      await expect(questions(page).nth(1)).toHaveText("Where are you?");
      await axeClean(page);
    });

    test("it takes a button, and another design", async ({ page }, testInfo) => {
      const touch = isTouch(testInfo);
      await addSection(page, touch, /^Numbered steps/);
      let dlg = await openMore(page, fresh(page).locator('[data-hl-f="/heading"]').first(), touch);
      await press(dlg.getByRole("button", { name: "Add a button", exact: true }), touch);
      const made = sheet(page, "New button");
      await made.getByLabel("What the button says").fill("Call the shop");
      await press(made.getByRole("button", { name: "Where it goes", exact: true }), touch);
      await press(sheet(page, "Where it goes").getByRole("button", { name: /^(Edit|Try) demo$/ }), touch);
      await press(sheet(page, "New button").getByRole("button", { name: "Save", exact: true }), touch);
      await expect(fresh(page).getByText("Call the shop")).toBeVisible();
      await axeClean(page);
      dlg = await openMore(page, fresh(page).locator('[data-hl-f="/heading"]').first(), touch);
      await expect(dlg.getByRole("button", { name: "How this part looks", exact: true })).toBeEnabled();
    });
  });
}
