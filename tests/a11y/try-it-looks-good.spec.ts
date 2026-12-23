import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, changeWords as typeWords, expectNoWrites, fromChanges, isTouch, openMore, openScreen, openThing, openTryDemo, sheet, startWords, watch } from "./edit-sheet-support";

// The demo's Publish: the same check, "Before you publish" and review as the owner's, from the tab's own changes. Nothing is written,
// nothing goes to the owner's routes, and Publish only says where publishing is.

const bar = (page: Page): Locator => page.getByRole("region", { name: /^Edit mode/ });
/** Words typed and kept: with a keyboard they are saved in place, a moment after Enter. */
const changeWords = async (page: Page, thing: Locator, touch: boolean, text: string): Promise<void> => {
  await typeWords(page, thing, touch, text);
  await expect(page.locator("[contenteditable]")).toHaveCount(0);
};
const hero = (page: Page): Locator => page.locator('[data-block="hero"] [data-hl-f="/title"]').first();
const publish = (page: Page, touch: boolean): Promise<void> => activate(page, bar(page).getByRole("button", { name: "Publish" }), touch);
const warning = (page: Page, kind: string): Locator => sheet(page, "Before you publish").locator(`[data-warn="${kind}"]`);

test("the check, a warning with its one-tap fix, the review, and a Publish that publishes nothing", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openTryDemo(page, browserName, ["closing-cta"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, hero(page), touch, "WARM   BREAD EVERY DAY");
  await expect(hero(page)).toHaveText("WARM BREAD EVERY DAY");
  await publish(page, touch);
  await expect(warning(page, "caps")).toContainText("This is all capitals. It reads as shouting.");
  await axeClean(page);
  await activate(page, warning(page, "caps").getByRole("button", { name: /^Use normal capitals/ }), touch);
  const ready = sheet(page, "Ready to publish");
  await expect(ready.locator(".lgood")).toBeVisible();
  await expect(ready.getByRole("list", { name: "What will change" })).toContainText("Headline: Warm bread every day");
  await axeClean(page);
  await activate(page, ready.getByRole("button", { name: "Publish" }), touch);
  // The demo's end: its own screen, with nothing left to publish on it.
  const end = sheet(page, "This is a demo");
  await expect(end.getByText("On your own site, this is where your changes go live, in about five minutes.")).toBeVisible();
  await expect(end.getByRole("button", { name: /Publish/ })).toHaveCount(0);
  await axeClean(page);
  await activate(page, end.getByRole("button", { name: "Keep trying things" }), touch);
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  await activate(page, bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect(hero(page)).toHaveText("WARM BREAD EVERY DAY");
  expectNoWrites(seen);
});

test("too long for a phone: the sample shorter version is one step; an outside link is not asked, and the screen says so", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openTryDemo(page, browserName, ["closing-cta"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, hero(page), touch, "Slow bread, honest prices, strong coffee and somewhere warm to sit down on market days");
  const label = page.locator('[data-block="closing-cta"] [data-hl-f$="/label"]').first();
  await startWords(page, label, touch);
  await activate(page, page.getByRole("button", { name: /^Where it goes/ }), touch);
  const goes = sheet(page, "Change where it goes");
  await goes.getByLabel("Web address").fill("https://links.example.org/menu");
  await activate(page, goes.getByRole("button", { name: "Use this address" }), touch);
  await expect(goes).toBeHidden();
  await publish(page, touch);
  await expect(warning(page, "fit")).toContainText(/on a phone/);
  // No note beside the button; the answer it opens says it is a sample.
  await expect(warning(page, "fit").getByText(/sample|uses 1 ask/i)).toHaveCount(0);
  await expect(sheet(page).getByText("On your own site, outside links are checked too.")).toBeVisible();
  await activate(page, warning(page, "fit").getByRole("button", { name: /^Shorten it for me/ }), touch);
  await expect(warning(page, "fit").getByText("Sample answer", { exact: true })).toBeVisible();
  await expect(warning(page, "fit").locator('[data-act="shorter"]')).toHaveText("Slow bread, honest prices, strong coffee");
  await activate(page, warning(page, "fit").locator('[data-act="shorter"]').first(), touch);
  await expect(sheet(page, "Ready to publish")).toBeVisible();
  expect(seen.filter((r) => new URL(r.url()).host === "links.example.org")).toEqual([]);
  expectNoWrites(seen);
});

test("a link to one of the site's own pages that is not there", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openTryDemo(page, browserName, ["closing-cta"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await startWords(page, page.locator('[data-block="closing-cta"] [data-hl-f$="/label"]').first(), touch);
  await activate(page, page.getByRole("button", { name: /^Where it goes/ }), touch);
  await page.route("**/try-demo", (route) => route.fulfill({ status: 404, body: "" }));
  await activate(page, sheet(page, "Change where it goes").getByRole("button", { name: "Try demo", exact: true }), touch);
  await publish(page, touch);
  await expect(warning(page, "link")).toContainText("This button's address doesn't answer: /try-demo");
  await expect(warning(page, "link").getByRole("button", { name: /^Fix the link/ })).toBeVisible();
});

test("the sample page's phone number is refused where it is typed when it is not one", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.goto("/blocks/sample?try-it");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  const view = await openThing(page, page.locator('footer [data-hl-f="/phone"]').first(), touch, "Phone, email and address");
  await view.getByLabel("Phone", { exact: true }).fill("call us");
  await activate(page, view.getByRole("button", { name: "Save", exact: true }), touch);
  await expect(view.getByText("That doesn't look like a phone number. Use numbers, like 555 0142.").filter({ visible: true }).first()).toBeVisible();
});

test("the first change in the demo: Publish says what it does, once; after the demo's end or a Reset it follows the owner's rule", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await page.goto("/blocks/sample?try-it");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  const words = page.locator('[data-hl-f="/title"]').first();
  await changeWords(page, words, touch, "Fresh bread daily");
  const label = page.getByText("On your own site, Publish puts it live", { exact: true });
  await expect(label).toBeVisible();
  await expect(page.getByText("Publish puts it on your site")).toHaveCount(0);
  await expect(bar(page).getByRole("button", { name: "Publish" })).toHaveAccessibleDescription("On your own site, Publish puts it live");
  // Inside the screen on the smallest phone too.
  await page.setViewportSize({ width: 320, height: 700 });
  const box = (await label.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  await page.mouse.click(5, 5);
  await expect(label).toHaveCount(0);
  await page.keyboard.press("Escape");
  await Promise.all([page.waitForEvent("load"), fromChanges(page, "Reset", touch)]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, words, touch, "Fresh bread daily");
  await expect(label).toBeVisible();
  expectNoWrites(seen);
});

test("in the demo a new part's example words are said the same way", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openTryDemo(page, browserName, ["highlights"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  const dlg = await openMore(page, hero(page), touch);
  await openScreen(page, dlg, "New", touch);
  await activate(page, sheet(page, "New").getByRole("button", { name: "Section", exact: true }), touch);
  await activate(page, sheet(page, "Add a section").getByRole("button", { name: /^Questions and answers/ }), touch);
  await expect(page.locator('main [data-block="faq"]')).toBeVisible();
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await publish(page, touch);
  await expect(warning(page, "example")).toContainText("This new part still has 5 lines of example words.");
  await expect(warning(page, "example").getByRole("button")).toHaveCount(1);
  expectNoWrites(seen);
});
