// A whole post (Edit mode build 12, section 7.4) in the demo: the owner's own screen, a post kept in the tab, and Tidy it up answered with
// a prepared post marked Sample; nothing is asked of /owner/ and nothing is sent.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, BLOG_BUILT, expectNoWrites, isTouch, press, sheet, watch, webkitHeaders } from "./edit-sheet-support";
import { demoReady, openSample } from "./taps/driver";

const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode demo" });
const closed = async (page: Page): Promise<void> => expect(page.locator("dialog[open]")).toHaveCount(0);
const body = (page: Page): Locator => page.getByRole("dialog").getByRole("textbox", { name: "Your post", exact: true });
const button = (page: Page, name: string): Locator => page.getByRole("dialog").getByRole("button", { name, exact: true });

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test("notes become a sample post and go back; a post with a list is kept across a reload, opens again whole and can be removed", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openSample(page, browserName);
  await activate(page, page.locator('[data-block="latest-posts"]').getByRole("button", { name: /^Add a post to / }), touch);
  const view = sheet(page, "Write a post");
  await expect(view.getByText("Turns your notes into a post in your site's voice. Sample. On your own site this uses 2 of your monthly AI asks.")).toBeVisible();
  await page.keyboard.type("Warm rolls on Sundays");
  await body(page).click();
  await page.keyboard.type("Rolls every Sunday");
  await activate(page, button(page, "Tidy it up"), touch);
  await expect(view.getByLabel("Title")).toHaveValue("A busy week at the shop");
  await expect(view.getByRole("status").filter({ hasText: "Sample answer. This post is not made from your notes." })).toBeVisible();
  await expect(body(page).locator("h3")).toHaveText("What is new");
  await axeClean(page);
  await activate(page, button(page, "Put my notes back"), touch);
  await expect(view.getByLabel("Title")).toHaveValue("Warm rolls on Sundays");
  await expect(body(page)).toHaveText("Rolls every Sunday");
  await body(page).click();
  await activate(page, button(page, "List"), touch);
  await activate(page, button(page, "Save"), touch);
  await closed(page);
  const post = page.locator('[data-hl-newdoc="posts/warm-rolls-on-sundays"]');
  await expect(post).toContainText("Rolls every Sunday");
  // Drawn as the site shows a post without a photo: no empty box, the day in sight.
  await expect(post.locator("img, [data-hl-bare]")).toHaveCount(0);
  await expect(post.locator("time").filter({ visible: true })).toHaveCount(1);
  if (touch) expect((await post.locator("h3").boundingBox())!.y - (await post.locator("article").boundingBox())!.y).toBeLessThan(70);
  await page.reload();
  await activate(page, touch ? post : post.getByRole("button", { name: /^Warm rolls on Sundays, new/ }), touch);
  await expect(sheet(page, "Change this post").locator(".pbox ul > li")).toHaveText("Rolls every Sunday");
  await activate(page, button(page, "Remove"), touch);
  await expect(post).toHaveCount(0);
  expectNoWrites(seen);
});

test("at 320 wide no button of the post screen wraps or is cut off", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "a phone's width");
  await openSample(page, browserName);
  await page.setViewportSize({ width: 320, height: 640 });
  await activate(page, page.locator('[data-block="latest-posts"]').getByRole("button", { name: /^Add a post to / }), true);
  for (const name of ["Heading", "Bold", "List", "Link", "Choose a photo", "Tidy it up", "Save"]) expect((await button(page, name).boundingBox())!.height, name).toBeLessThanOrEqual(50);
  expect(await sheet(page).evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
});

test("typing straight after the screen opens from Quick changes is never lost", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "a phone's width");
  await openSample(page, browserName);
  await page.setViewportSize({ width: 320, height: 640 });
  await bar(page).getByRole("button", { name: "Quick changes" }).tap();
  await button(page, "New").tap();
  await button(page, "A post or some news").tap();
  await body(page).tap();
  await page.keyboard.type("Rye is back this week.");
  await expect(body(page)).toHaveText("Rye is back this week.");
  await expect(sheet(page).getByLabel("Summary")).toHaveValue("Rye is back this week.");
});

test("a post on its own page changes in the tab: its words, its title, one Undo, and the old quote kept", async ({ page, browserName }, testInfo) => {
  test.skip(!BLOG_BUILT, "this site builds no post pages");
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await webkitHeaders(page, browserName);
  await page.goto("/blog/example?try-it");
  await demoReady(page);
  const words = page.locator('[data-hl-doc="item:posts/example"] [data-hl-f="/body"]');
  const figures = await words.locator("figure").count();
  await activate(page, page.getByRole("button", { name: "Change this post", exact: true }), touch);
  await sheet(page, "Change this post").getByLabel("Title").fill("A better title");
  await body(page).click();
  await page.keyboard.press("ControlOrMeta+Home");
  await page.keyboard.type("Now ");
  await activate(page, button(page, "Save"), touch);
  await closed(page);
  await expect(words).toContainText(/^Now /);
  await expect(words.locator("figure")).toHaveCount(figures);
  await expect(bar(page).getByText("2 changes", { exact: true })).toBeVisible();
  await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect(words).not.toContainText(/^Now /);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  expectNoWrites(seen);
});
