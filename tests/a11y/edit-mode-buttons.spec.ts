// Build 13, pull request 2, signed in as the owner over the Worker's real route code: a button added under a section's words and sent
// to a spot on a page, taken out again; a post's title typed where it is listed; a page moved in the menu; a team member put back.
// A tap edit never asks the AI. Phone width and 1280; at 1280 everything is done with the keyboard.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, isTouch, openOwnerDemo, openMore, sheet, SITE, support, watch } from "./edit-sheet-support";

const block = (page: Page, type: string): Locator => page.locator(`[data-block="${type}"]`);
const noAsks = (seen: { url(): string }[]): void => expect(seen.filter((request) => request.url().includes("/owner/edit/ask"))).toHaveLength(0);
const count = (page: Page, words: string): Locator => page.getByRole("region", { name: "Edit mode" }).getByText(words, { exact: true });

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test("a button is added under a section's words, sent to a spot on a page, and taken out again", async ({ page, browserName }, testInfo) => {
  test.slow();
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["faq", "steps"], {});
  const seen = watch(page);
  const heading = block(page, "faq").locator('[data-hl-f="/heading"]');
  const more = await openMore(page, heading, touch);
  await activate(page, more.getByRole("button", { name: "Add a button", exact: true }), touch);
  const form = sheet(page, "New button");
  await expect(form).toBeVisible();
  await form.getByRole("textbox", { name: "What the button says" }).fill("See the steps");
  await axeClean(page);
  await activate(page, form.getByRole("button", { name: "Where it goes", exact: true }), touch);
  const where = sheet(page, "Where it goes");
  await expect(where).toBeVisible();
  await axeClean(page);
  await activate(page, where.getByRole("button", { name: "A spot on a page", exact: true }), touch);
  await activate(page, sheet(page, "Pick the page").getByRole("button", { name: "Edit demo", exact: true }), touch);
  const parts = sheet(page, "A spot on Edit demo");
  await axeClean(page);
  await activate(page, parts.getByRole("button").filter({ hasNotText: /^(Back|Close)$/ }).last(), touch);
  await expect(sheet(page, "New button").getByRole("button", { name: /^Where it goes: Edit demo, at / })).toBeVisible();
  await activate(page, sheet(page, "New button").getByRole("button", { name: "Save", exact: true }), touch);
  const strip = page.getByRole("button", { name: "New button, not published: See the steps" });
  await expect(strip).toBeVisible();
  await expect(count(page, "1 change")).toBeVisible();
  await activate(page, strip, touch);
  const again = sheet(page, "This button");
  await expect(again.getByRole("button", { name: /^Where it goes: Edit demo, at / })).toBeVisible();
  await axeClean(page);
  await activate(page, again.getByRole("button", { name: "Remove this button", exact: true }), touch);
  await expect(strip).toHaveCount(0);
  await expect(count(page, "No changes yet")).toBeVisible();
  noAsks(seen);
});

test("a post's title is typed where the post is listed, and the card says it changes everywhere", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const files = (await support()).blogFiles();
  await openOwnerDemo(page, browserName, ["latest-posts"], { files });
  const seen = watch(page);
  const title = block(page, "latest-posts").locator('li[data-hl-doc] [data-hl-f="/title"]').first();
  // The whole card is the title's link: the words stand above it, so a tap on them types them.
  if (touch) await title.tap();
  else await title.click();
  await expect(page.getByText("This changes the post's title everywhere it shows. Its address stays the same.")).toBeVisible();
  await axeClean(page);
  noAsks(seen);
});

test("a page moves in the menu from the menu screen", async ({ page, browserName }, testInfo) => {
  test.skip(SITE.fixedMenu, "this site's menu is code");
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["faq"], {});
  const seen = watch(page);
  const more = await openMore(page, block(page, "faq").locator('[data-hl-f="/heading"]'), touch);
  await activate(page, more.getByRole("button", { name: "Switch page", exact: true }), touch);
  await activate(page, sheet(page, "Switch page").getByRole("button", { name: "Your menu", exact: true }), touch);
  const menu = sheet(page, "Your menu");
  await expect(menu).toBeVisible();
  await axeClean(page);
  await activate(page, menu.getByRole("button", { name: /^Move later: / }).and(menu.locator(":not([aria-disabled=true])")).first(), touch);
  await expect(count(page, "1 change")).toBeVisible();
  noAsks(seen);
});

test("a team member taken out before is listed by name on the Add screen and put back", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const files = { "src/content/collections/team/sam-reyes.json": `${JSON.stringify({ name: "Sam Reyes", role: "Baker", status: "archived", order: 50 }, null, 2)}\n` };
  await openOwnerDemo(page, browserName, ["team"], { files });
  const seen = watch(page);
  const more = await openMore(page, block(page, "team").locator('[data-hl-f="/heading"]'), touch);
  await activate(page, more.getByRole("button", { name: "Add a team member", exact: true }), touch);
  const form = sheet(page, "Add a team member");
  await axeClean(page);
  await activate(page, form.getByRole("button", { name: "Put back Sam Reyes", exact: true }), touch);
  await expect(count(page, "1 change")).toBeVisible();
  noAsks(seen);
});

test("a button on the page has Remove under its words, and Where it goes offers every kind of place", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["steps"], {});
  const seen = watch(page);
  await expect(count(page, "No changes yet")).toBeVisible();
  const words = block(page, "steps").locator('[data-hl-f="/buttons/0/action/label"]');
  await activate(page, words, touch);
  await activate(page, page.getByRole("button", { name: /^Where it goes: / }), touch);
  const where = sheet(page, "Change where it goes");
  for (const name of ["A spot on a page", "Call a number", "Send an email", "One of your files", "Use this address"]) await expect(where.getByRole("button", { name, exact: true })).toBeVisible();
  await expect(where.getByRole("button", { name: "The demo", exact: true })).toHaveCount(0);
  await axeClean(page);
  await activate(page, where.getByRole("button", { name: "One of your files", exact: true }), touch);
  await expect(sheet(page, "One of your files")).toBeVisible();
  await axeClean(page);
  await page.keyboard.press("Escape");
  await activate(page, words, touch);
  await activate(page, page.getByRole("button", { name: "Remove this button", exact: true }), touch);
  await expect(count(page, "1 change")).toBeVisible();
  noAsks(seen);
});
