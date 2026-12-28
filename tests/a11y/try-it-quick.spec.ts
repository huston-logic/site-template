import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, ADD_JOB, axeClean, comesBack, expectNoWrites, isTouch, sheet, SITE, watch, webkitHeaders } from "./edit-sheet-support";

// Edit mode build 12, PR 3, in try-it mode: Quick changes on the sample business page. Nothing is sent, and no job is a dead end.
const TITLE = "What do you want to do?";
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode demo" });
const list = (page: Page): Locator => sheet(page, TITLE);
const job = (page: Page, id: string): Locator => list(page).locator(`[data-act="job-${id}"]`);

test.beforeEach(async ({ page, browserName }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
  await webkitHeaders(page, browserName);
});

async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(bar(page)).toContainText(/No changes yet|\d+ changes?/);
}
async function openList(page: Page, touch: boolean): Promise<void> {
  await activate(page, bar(page).getByRole("button", { name: "Quick changes", exact: true }), touch);
  await expect(list(page).locator(":focus:not(.sclose)")).toHaveCount(1);
}
async function choose(page: Page, id: string, touch: boolean): Promise<void> {
  if (!(await job(page, id).isVisible())) await activate(page, list(page).getByRole("button", { name: "More things you can do" }), touch);
  await activate(page, job(page, id), touch);
}

test("every job on the sample page goes somewhere, and none sends anything", async ({ page }, testInfo) => {
  test.slow();
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await open(page, "/blocks/sample?try-it");
  await openList(page, touch);
  await expect(list(page).locator('[data-act^="job-"]')).toHaveCount(8);
  await activate(page, list(page).getByRole("button", { name: "More things you can do" }), touch);
  const ids = await list(page).locator('[data-act^="job-"]').evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-act")!.slice(4)));
  // What can be added comes first under "More things you can do".
  expect(ids.slice(8, 12)).toEqual(["write-post", "add-event", "question-answer", "services"]);
  for (const id of ["swap-photo", "gallery-photos", "team-member", "write-post", "add-review", "change-price", "special-offer", "before-and-after", "hiring", "price-list-item"]) expect(ids).toContain(id);
  for (const id of ["booking-days", "catalog-piece", "gift-card-amounts"]) expect(ids).not.toContain(id);
  await axeClean(page);
  await page.keyboard.press("Escape");
  for (const id of ids) {
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await openList(page, touch);
    await choose(page, id, touch);
    await expect(list(page)).toBeHidden();
    /* This one opens the phone's own chooser and nothing of ours. */
    if (id === "gallery-photos") continue;
    const pointing = page.getByText(/^Tap the .* (you want to (change|hide)|that needs a button)\.$/);
    await expect(sheet(page).or(pointing).first()).toBeVisible();
    if ((await page.locator("dialog[open]").count()) > 0) {
      await page.keyboard.press("Escape");
    } else {
      /* The next round's tap on the bar's button ends the pointing. */
      await expect(page.locator("[data-hl-point]").first()).toBeAttached();
    }
  }
  expectNoWrites(seen);
});

test("each kind of job lands on its thing", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await open(page, "/blocks/sample?try-it");

  // Photos: straight to the chooser of the gallery, which takes several.
  await openList(page, touch);
  const chooser = page.waitForEvent("filechooser");
  await choose(page, "gallery-photos", touch);
  expect((await chooser).isMultiple()).toBe(true);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator('[data-block="gallery"]').getByRole("button", { name: /^Add photos to / })).toBeInViewport();

  // A post: its whole screen, with Back to the list.
  await openList(page, touch);
  await choose(page, "write-post", touch);
  await expect(sheet(page, "Write a post").getByLabel("Title")).toBeFocused();
  await activate(page, sheet(page, "Write a post").getByRole("button", { name: "Back", exact: true }), touch);
  await expect(job(page, "write-post")).toBeFocused();
  await page.keyboard.press("Escape");

  // A pair: the list's own Add, scrolled into view, and its walk.
  for (const [id, block] of [["before-and-after", "before-after"]] as const) {
    await openList(page, touch);
    await choose(page, id, touch);
    await expect(page.locator("dialog.card[open]"), id).toBeVisible();
    await expect(page.locator(`[data-block="${block}"] [data-hl-item="new"]`), id).toHaveCount(1);
    await axeClean(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  }

  await openList(page, touch);
  await choose(page, "team-member", touch);
  await expect(sheet(page, "Add a team member")).toBeVisible();
  await activate(page, sheet(page, "Add a team member").getByRole("button", { name: "Back", exact: true }), touch);
  await expect(job(page, "team-member")).toBeFocused();
  await page.keyboard.press("Escape");

  // The sample's new sections: an offer's words and its last day, a price list's prices, and "We're hiring".
  for (const [id, line, block] of [["special-offer", "Tap the words you want to change.", "offer"], ["price-list-item", "Tap the price you want to change.", "price-list"], ["hiring", "Tap the part of the page you want to hide.", "hiring"]] as const) {
    await openList(page, touch);
    await choose(page, id, touch);
    await expect(page.getByText(line), id).toBeVisible();
    const inside = await page.locator(`[data-block="${block}"] [data-hl-point], [data-block="${block}"][data-hl-point]`).count();
    expect(inside, id).toBeGreaterThan(0);
    await expect(page.locator("[data-hl-point]"), id).toHaveCount(inside);
    if (id === "special-offer") await expect(page.locator('[data-block="offer"] [data-hl-f="/endsOn"][data-hl-point]')).toHaveCount(1);
  }

  await openList(page, touch);
  await choose(page, "swap-photo", touch);
  await expect(page.getByText("Tap the photo you want to change.")).toBeVisible();
  expect(await page.locator("[data-hl-point]").count()).toBeGreaterThan(1);
  await axeClean(page);
  await activate(page, page.locator('[data-block="photo-text"] [data-hl-f="/image"]'), touch);
  await expect(sheet(page, "Photo")).toBeVisible();
  await expect(page.locator("[data-hl-point]")).toHaveCount(0);
  await page.keyboard.press("Escape");

  await openList(page, touch);
  await choose(page, "button-words", touch);
  await expect(page.getByText("Tap the button you want to change.")).toBeVisible();
  // A tap on the bar ends the pointing too.
  await activate(page, bar(page).getByRole("button", { name: "Quick changes", exact: true }), touch);
  await expect(page.getByText("Tap the button you want to change.")).toBeHidden();
  await expect(page.locator("[data-hl-point]")).toHaveCount(0);
  expectNoWrites(seen);
});

test("on the site's own pages a job goes to the page that has its thing", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await open(page, `${ADD_JOB.from}?try-it`);
  await openList(page, touch);
  await choose(page, ADD_JOB.id, touch);
  await expect(page).toHaveURL(ADD_JOB.page);
  await expect(page.locator("dialog.card[open]")).toBeVisible();
  expectNoWrites(seen);
});

test("a typed sentence the demo cannot run offers the job it names, or says plainly it asks the AI", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await open(page, "/blocks/sample?try-it");
  await openList(page, touch);
  const box = list(page).getByRole("textbox", { name: "Say it in a sentence", exact: true });
  const send = list(page).getByRole("button", { name: "Ask AI", exact: true });
  // Nothing matches: no samples are on this screen, so none are promised.
  await box.fill("make everything feel like spring");
  await activate(page, send, touch);
  await expect(list(page).locator("#hl-line-status")).toHaveText("On your own site, this asks the AI.");
  await expect(list(page).locator('[data-act="own-job"]')).toHaveCount(0);
  await expect(list(page).getByRole("button", { name: "See sample asks", exact: true })).toBeVisible();
  // Nothing typed: the samples are one tap away, and Back comes to the list.
  await box.fill("");
  await activate(page, send, touch);
  await expect(list(page).locator("#hl-line-status")).toHaveText("Type what you would like to change first.");
  await activate(page, list(page).getByRole("button", { name: "See sample asks", exact: true }), touch);
  await expect(sheet(page, "Ask").locator("[data-sample]").first()).toBeVisible();
  await activate(page, sheet(page, "Ask").getByRole("button", { name: "Back", exact: true }), touch);
  await expect(list(page)).toBeVisible();
  // The bare word "page" asks for nothing new.
  await box.fill("make the whole page friendlier");
  await activate(page, send, touch);
  await expect(list(page).locator('[data-act="own-job"]')).toHaveCount(0);
  for (const [said, words] of [["I want a new page about catering", "Make a new page"], ["can you add a page", "Make a new page"], ["we need another page", "Make a new page"], ["We have a new class coming up", "Add an event"], ["The menu still says Home", SITE.fixedMenu ? null : "Rename, add or reorder a menu link"], ["add the soup to our menu", "Change something on our menu or price list"], ["We now offer delivery to Springfield", "Change the towns or areas we serve"], ["People keep asking if we make gluten-free bread. Add that question to the website, with the answer: Yes, every Saturday.", "Add a question and answer"], ["The two-for-one rye loaf offer should stop this Sunday, December 27. Make it go away after that.", "Run a special offer with a last day"]] as const) {
    await box.fill(said);
    await activate(page, send, touch);
    // A site whose menu is code has no menu job to offer.
    if (words === null) await expect(list(page).locator('[data-act="own-job"]'), said).toHaveCount(0);
    else await expect(list(page).locator('[data-act="own-job"]'), said).toHaveText(words);
  }
  await box.fill("We have a new Instagram page");
  await activate(page, send, touch);
  await expect(list(page).locator("#hl-line-status")).toHaveText("You can do that yourself:");
  const own = list(page).getByRole("button", { name: "Change our social media links", exact: true }).first();
  await expect(list(page).locator('[data-act="own-job"]')).toHaveText("Change our social media links");
  await expect(own).toBeVisible();
  await axeClean(page);
  await activate(page, list(page).locator('[data-act="own-job"]'), touch);
  await expect(sheet(page, "Social media links").getByRole("textbox", { name: "Instagram", exact: true })).toBeVisible();
  expectNoWrites(seen);
});

test("photos of recent work, for a gallery on another page: its Add is ringed there, and one line says to tap it", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await open(page, "/blocks/sample?try-it");
  // What a job leaves for the page it goes to.
  await page.evaluate(() => sessionStorage.setItem("hl-edit-job", JSON.stringify({ id: "gallery-photos", path: "/blocks/sample" })));
  await page.reload();
  const add = page.locator('[data-block="gallery"]').getByRole("button", { name: /^Add photos to / });
  await expect(page.getByText("Tap Add photos.", { exact: true })).toBeVisible();
  await expect(add).toBeInViewport();
  await expect(page.locator("[data-hl-point]")).toHaveCount(1);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await axeClean(page);
  const chooser = page.waitForEvent("filechooser");
  await activate(page, add, touch);
  await chooser;
  await expect(page.locator("[data-hl-point]")).toHaveCount(0);
  expectNoWrites(seen);
});

test("New lists what this site can add, above Section and Page, each straight to its Add and Back to New", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await open(page, "/blocks/sample?try-it");
  const news = async (): Promise<Locator> => {
    await openList(page, touch);
    await activate(page, list(page).getByRole("button", { name: "New", exact: true }), touch);
    return sheet(page, "New");
  };
  const screen = await news();
  const adds = screen.getByRole("group", { name: "Things to add" }).getByRole("button");
  await expect(adds).toHaveText(["A post or some news", "An event", "A team member", "A question and answer", "Photos", "A review", "A service", "A video", "Before and after photos"]);
  const rows = await screen.locator("[data-act]").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-act")));
  expect(rows.indexOf("section")).toBeGreaterThan(rows.indexOf("new-before-and-after"));
  for (const row of await adds.all()) expect((await row.boundingBox())!.height).toBeLessThanOrEqual(56);
  await axeClean(page);
  await activate(page, screen.getByRole("button", { name: "A post or some news" }), touch);
  await expect(sheet(page, "Write a post").getByLabel("Title")).toBeFocused();
  await activate(page, sheet(page, "Write a post").getByRole("button", { name: "Back", exact: true }), touch);
  await expect(sheet(page, "New")).toBeVisible();
  const chooser = page.waitForEvent("filechooser");
  await activate(page, sheet(page, "New").getByRole("button", { name: "Photos", exact: true }), touch);
  await chooser;
  expectNoWrites(seen);
});

test("in the demo too, a job's address that comes back is cleaned again and never run again", async ({ page }) => {
  test.slow();
  const seen = watch(page);
  await comesBack(page, "/?try-it#hl-job=list", TITLE);
  expectNoWrites(seen);
});

test("the link question has one Back, also when the post was opened from Quick changes", async ({ page }, testInfo) => {
  const touch = isTouch(testInfo);
  await open(page, "/blocks/sample?try-it");
  await openList(page, touch);
  await choose(page, "write-post", touch);
  const post = sheet(page, "Write a post");
  const backs = post.getByRole("button", { name: "Back", exact: true }).filter({ visible: true });
  await expect(backs).toHaveCount(1);
  await activate(page, post.getByRole("button", { name: "Link", exact: true }), touch);
  await expect(post.getByRole("textbox", { name: "Where should it go? Web address", exact: true })).toBeFocused();
  await expect(backs).toHaveCount(1);
  await activate(page, backs, touch);
  await expect(post.getByRole("textbox", { name: /^Your post/ })).toBeFocused();
  await expect(backs, "the way back to the list is there again").toHaveCount(1);
});
