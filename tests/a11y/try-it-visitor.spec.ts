import { expect, test, type Page } from "@playwright/test";
import { activate, axeClean, changeWords, expectNoWrites, fromChanges, headline, isTouch, openMore, openScreen, press, sheet, tile, toReview, watch } from "./edit-sheet-support";
import { openSample } from "./taps/driver";
import { back, editorSeen, pageHtml, view } from "./visitor-support";

// "See it as visitors will" in the demo (docs/EDITING.md, the part of that name): the same view as the owner's (edit-mode-visitor.spec.ts),
// on changes made by hand, with nothing sent.

const SEE = "See it as visitors will";
const bar = (page: Page) => page.getByRole("region", { name: "Edit mode demo" });
const block = (page: Page, type: string) => page.locator(`main [data-block="${type}"]`);

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test("the sample page with changes on it is drawn without the editor, from the publish screen and back, and nothing is sent", async ({ page, browserName }, testInfo) => {
  test.slow();
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openSample(page, browserName);
  await changeWords(page, block(page, "hero").locator("h1"), touch, "Warm bread before eight");
  await activate(page, block(page, "faq").getByRole("button", { name: /^Add a question to / }), touch);
  await page.keyboard.type("Do you deliver?");
  await activate(page, page.locator("dialog.card[open]").getByRole("button", { name: "Next", exact: true }), touch);
  await page.keyboard.type("Yes, within Sample City.");
  await activate(page, page.locator("dialog.card[open]").getByRole("button", { name: "Done", exact: true }), touch);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await press(tile(await openMore(page, block(page, "gallery").getByRole("heading").first(), touch), "Hide"), touch);
  await expect(bar(page).getByRole("button", { name: "3 changes" })).toBeVisible();
  // The room under the page follows the bar's own lines, the mouse draws an outline, and the question opened below stays open.
  const settled = async (): Promise<string[]> => (await pageHtml(page)).filter((line) => !/<(?:body|details) /.test(line)).map((line) => line.replace(' data-hl-hover=""', ""));
  const before = await settled();

  const ready = await toReview(page, touch);
  await activate(page, ready.getByRole("button", { name: SEE, exact: true }), touch);
  await expect(back(page)).toBeFocused();
  expect(await editorSeen(page)).toEqual([]);
  await expect(block(page, "hero").locator("h1")).toHaveText("Warm bread before eight");
  await expect(block(page, "gallery")).toHaveCount(0);
  const added = block(page, "faq").locator("details").last();
  await expect(added.locator("summary")).toHaveText("Do you deliver?");
  await expect(added).not.toHaveAttribute("open");
  await press(added.locator("summary"), touch);
  await expect(added).toHaveAttribute("open");
  await expect(added).toContainText("Yes, within Sample City.");
  await axeClean(page);
  await activate(page, back(page), touch);
  await expect(ready.getByRole("button", { name: SEE, exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(await settled()).toEqual(before);
  expectNoWrites(seen);
});

test("a link opens another page of the site in the same view, and Back to editing leads home", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openSample(page, browserName);
  await changeWords(page, block(page, "hero").locator("h1"), touch, "Warm bread before eight");
  await fromChanges(page, SEE, touch);
  await expect(back(page)).toBeFocused();
  await press(block(page, "hero").getByRole("link").first(), touch);
  await page.waitForURL((url) => url.pathname !== "/blocks/sample");
  await expect(back(page)).toBeVisible();
  expect(await editorSeen(page)).toEqual([]);
  await activate(page, back(page), touch);
  await page.waitForURL((url) => url.pathname === "/blocks/sample");
  await expect(sheet(page, "Your changes").getByRole("button", { name: SEE, exact: true })).toBeFocused();
  await expect(view(page)).toHaveCount(0);
  await expect(block(page, "hero").locator("h1")).toHaveText("Warm bread before eight");
  expectNoWrites(seen);
});

test("a page that is new is drawn as visitors will see it, without its strip", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.goto("/?try-it");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await openScreen(page, await openMore(page, headline(page), touch), "New", touch);
  await press(sheet(page, "New").getByRole("button", { name: "Page", exact: true }), touch);
  await sheet(page, "New page").getByLabel("What is the page about?").fill("Our classes");
  await activate(page, sheet(page, "New page").getByRole("button", { name: "Make the page" }), touch);
  const fresh = page.locator('[data-hl-page="/our-classes"]');
  await expect(fresh.getByRole("heading", { level: 1 })).toHaveText("Our classes");
  await fromChanges(page, SEE, touch);
  await expect(back(page)).toBeFocused();
  expect(await editorSeen(page)).toEqual([]);
  expect((await fresh.innerText()).trim()).toBe("Our classes");
  await expect(page.getByText("New page, not published")).toHaveCount(0);
  await activate(page, back(page), touch);
  await expect(sheet(page, "Your changes")).toBeVisible();
  await expect(page.getByRole("group", { name: "New page, not published" })).toBeAttached();
});
