// Build 13, pull request 2, signed in as the owner over the Worker's real route code: a button added under a section's words and sent
// to a spot on a page, taken out again; a post's title typed where it is listed; a page moved in the menu; a team member put back.
// A tap edit never asks the AI. Phone width and 1280; at 1280 everything is done with the keyboard.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { MAX_HEADER_LINKS } from "../../src/blocks/validate";
import { activate, axeClean, isTouch, openOwnerDemo, openMore, pageFiles, press, sheet, SITE, support, watch } from "./edit-sheet-support";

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

for (const size of [null, { width: 320, height: 480 }]) {
  test(`a third button asks which of the two it replaces, before they are published too, and both are on screen${size ? `, at ${size.width} by ${size.height}` : ""}`, async ({ page, browserName }, testInfo) => {
    test.slow();
    if (size) await page.setViewportSize(size);
    const touch = isTouch(testInfo);
    await openOwnerDemo(page, browserName, ["faq", "steps"], {});
    const heading = block(page, "faq").locator('[data-hl-f="/heading"]');
    const start = async (): Promise<void> => {
      const more = await openMore(page, heading, touch);
      await activate(page, more.getByRole("button", { name: "Add a button", exact: true }), touch);
    };
    for (const [words, number] of [["Call the shop", "555 555 0100"], ["Call the bakery", "555 555 0101"]]) {
      await start();
      const form = sheet(page, "New button");
      await form.getByRole("textbox", { name: "What the button says" }).fill(words);
      await activate(page, form.getByRole("button", { name: "Where it goes", exact: true }), touch);
      await activate(page, sheet(page, "Where it goes").getByRole("button", { name: /^Call a(nother)? number$/ }), touch);
      await page.getByLabel("Phone number", { exact: true }).fill(number);
      await activate(page, page.getByRole("button", { name: "Use this number", exact: true }), touch);
      await activate(page, sheet(page, "New button").getByRole("button", { name: "Save", exact: true }), touch);
      await expect(page.getByRole("button", { name: `New button, not published: ${words}` })).toBeVisible();
      await page.keyboard.press("Escape");
    }
    await start();
    const which = sheet(page, "Add a button");
    await expect(which.getByText("This part has two buttons already. Which one should it replace?")).toBeVisible();
    for (const words of ["Call the shop", "Call the bakery"]) await expect(which.getByRole("button", { name: words, exact: true })).toBeInViewport({ ratio: 1 });
    await axeClean(page);
    await activate(page, which.getByRole("button", { name: "Call the bakery", exact: true }), touch);
    await expect(sheet(page, "This button").getByRole("textbox", { name: "What the button says" })).toHaveValue("Call the bakery");
  });
}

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
  for (const name of ["A spot on a page", /^Call (?:a|another) number$/, /^(?:Send an email|Email another address)$/, "One of your files", "Use this address"]) await expect(where.getByRole("button", { name, exact: true })).toBeVisible();
  await expect(where.getByRole("button", { name: "The demo", exact: true })).toHaveCount(0);
  // The other kinds of place stand apart from the list of pages.
  const other = where.getByRole("group", { name: "Or somewhere else", exact: true });
  for (const name of ["A spot on a page", /^Call (?:a|another) number$/, "One of your files", "Use this address"]) await expect(other.getByRole("button", { name, exact: true })).toBeVisible();
  await expect(where.getByRole("group", { name: "One of your pages", exact: true }).getByRole("button", { name: "A spot on a page", exact: true })).toHaveCount(0);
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

test("a button whose words are cleared is still removed, with nothing said about its words", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["steps"], {});
  const seen = watch(page);
  await expect(count(page, "No changes yet")).toBeVisible();
  await activate(page, block(page, "steps").locator('[data-hl-f="/buttons/0/action/label"]'), touch);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await activate(page, page.getByRole("button", { name: "Remove this button", exact: true }), touch);
  await expect(count(page, "1 change")).toBeVisible();
  await expect(page.getByText("This line can't be empty.")).toHaveCount(0);
  expect(seen.filter((request) => request.url().endsWith("/owner/edit/draft"))).toHaveLength(0);
  noAsks(seen);
});

test("Your menu stays where it is after a tap, and after a page is renamed", async ({ page, browserName }, testInfo) => {
  test.skip(SITE.fixedMenu, "this site's menu is code");
  test.slow();
  const touch = isTouch(testInfo);
  const more4 = Object.fromEntries(["Alpha", "Bravo", "Charlie"].map((name, at) => [`src/content/pages/${name.toLowerCase()}.json`, `${JSON.stringify({ path: `/${name.toLowerCase()}`, title: `${name} page`, description: `The ${name} page says a fair amount about itself, so this description is long enough.`, status: "live", menu: { label: name, order: 900 + at * 10, places: ["footer"] }, blocks: [{ type: "hero", content: { title: name } }] }, null, 2)}\n`]));
  await openOwnerDemo(page, browserName, ["faq"], { files: more4 });
  const seen = watch(page);
  const more = await openMore(page, block(page, "faq").locator('[data-hl-f="/heading"]'), touch);
  await activate(page, more.getByRole("button", { name: "Switch page", exact: true }), touch);
  await activate(page, sheet(page, "Switch page").getByRole("button", { name: "Your menu", exact: true }), touch);
  const menu = sheet(page, "Your menu");
  const earlier = menu.getByRole("button", { name: "Move earlier: Charlie", exact: true });
  await earlier.scrollIntoViewIfNeeded();
  const top = async () => (await earlier.boundingBox())?.y ?? -1;
  const before = await top();
  for (const changes of [1, 2]) {
    const saved = page.waitForResponse((response) => response.url().endsWith("/owner/edit/draft"));
    await activate(page, earlier, touch);
    await saved;
    const names = changes === 1 ? ["Alpha", "Charlie", "Bravo"] : ["Charlie", "Alpha", "Bravo"];
    await expect.poll(async () => (await menu.getByRole("heading", { level: 3 }).allTextContents()).filter((name) => names.includes(name))).toEqual(names);
    await expect(earlier).toBeFocused();
    expect(Math.abs((await top()) - before), "the button stays under the finger").toBeLessThan(3);
  }
  await activate(page, menu.getByRole("button", { name: "Change its name: Charlie", exact: true }), touch);
  await activate(page, sheet(page, "Name in the menu").getByRole("button", { name: "Back", exact: true }), touch);
  await activate(page, menu.getByRole("button", { name: "Change its name: Charlie", exact: true }), touch);
  await sheet(page, "Name in the menu").getByRole("textbox").first().fill("Charles");
  await activate(page, sheet(page, "Name in the menu").getByRole("button", { name: "Save", exact: true }), touch);
  await expect(menu.getByRole("button", { name: "Change its name: Charles", exact: true })).toBeFocused();
  await expect(menu.getByRole("button", { name: "Change its name: Charles", exact: true })).toBeInViewport();
  noAsks(seen);
});

test("Your menu with no room left at the top says so under the page it was about, in view", async ({ page, browserName }, testInfo) => {
  test.skip(SITE.fixedMenu, "this site's menu is code");
  const touch = isTouch(testInfo);
  // The site's own pages at the top, filled up to the limit, and one page more that is in no menu.
  const atTop = Object.values(pageFiles()).map((text) => JSON.parse(text) as { status: string; menu?: { places?: string[] } }).filter((file) => file.status === "live" && file.menu && (file.menu.places ?? ["header"]).includes("header")).length;
  const names = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot"].slice(0, MAX_HEADER_LINKS - atTop);
  const file = (name: string, order: number | null): [string, string] => [`src/content/pages/${name.toLowerCase()}.json`, `${JSON.stringify({ path: `/${name.toLowerCase()}`, title: `${name} page`, description: `The ${name} page says a fair amount about itself, so this description is long enough.`, status: "live", ...(order === null ? {} : { menu: { label: name, order, places: ["header"] } }), blocks: [{ type: "hero", content: { title: name } }] }, null, 2)}\n`];
  await openOwnerDemo(page, browserName, ["faq"], { files: Object.fromEntries([...names.map((name, at) => file(name, 900 + at * 10)), file("Zulu", null)]) });
  const more = await openMore(page, block(page, "faq").locator('[data-hl-f="/heading"]'), touch);
  await activate(page, more.getByRole("button", { name: "Switch page", exact: true }), touch);
  await activate(page, sheet(page, "Switch page").getByRole("button", { name: "Your menu", exact: true }), touch);
  const menu = sheet(page, "Your menu");
  const group = menu.getByRole("group").filter({ has: page.getByRole("switch", { name: "In the menu: No, Zulu page" }) });
  const on = group.getByRole("switch");
  await expect(on).toHaveAttribute("aria-checked", "false");
  await activate(page, on, touch);
  const said = group.getByRole("alert");
  await expect(said).toHaveText(`The top of the site has room for ${MAX_HEADER_LINKS} pages. Take one out of the menu first.`);
  await expect(said).toBeInViewport({ ratio: 1 });
  await expect(menu.getByRole("alert").filter({ hasText: "has room for" })).toHaveCount(1);
  await expect(on).toHaveAttribute("aria-checked", "false");
  await expect(count(page, "No changes yet")).toBeVisible();
  await axeClean(page);
});

test("a review taken out before goes back only once the owner ticks that it is real", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const files = { "src/content/collections/testimonials/jo-marsh.json": `${JSON.stringify({ quote: "They fixed the oven the same day and were kind about it.", name: "Jo Marsh", status: "archived", order: 50 }, null, 2)}\n` };
  await openOwnerDemo(page, browserName, ["testimonials"], { files, site: { reviews: true } });
  const seen = watch(page);
  const more = await openMore(page, block(page, "testimonials").locator('[data-hl-f="/heading"]'), touch);
  await activate(page, more.getByRole("button", { name: "Add a review", exact: true }), touch);
  const form = sheet(page, "Add a review");
  const back = form.getByRole("button", { name: "Put back Jo Marsh", exact: true });
  await activate(page, back, touch);
  await expect(form.getByRole("alert")).toHaveText("Tick the box to say these are a real customer's words.");
  await expect(form.getByRole("checkbox")).toBeFocused();
  await press(form.getByRole("checkbox"), touch);
  await activate(page, back, touch);
  await expect(count(page, "1 change")).toBeVisible();
  noAsks(seen);
});

test("a section that lists people is offered a button too, under the whole list, and gives it up again", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["team"], {});
  const seen = watch(page);
  const more = await openMore(page, block(page, "team").locator('[data-hl-f="/heading"]'), touch);
  await activate(page, more.getByRole("button", { name: "Add a button", exact: true }), touch);
  await sheet(page, "New button").getByRole("textbox", { name: "What the button says" }).fill("Meet everyone");
  await activate(page, sheet(page, "New button").getByRole("button", { name: "Where it goes", exact: true }), touch);
  await activate(page, sheet(page, "Where it goes").getByRole("group", { name: "One of your pages", exact: true }).getByRole("button").first(), touch);
  await activate(page, sheet(page, "New button").getByRole("button", { name: "Save", exact: true }), touch);
  const strip = page.getByRole("button", { name: "New button, not published: Meet everyone" });
  await expect(strip).toBeVisible();
  const list = await block(page, "team").locator("[data-hl-doc]").last().boundingBox();
  expect((await strip.boundingBox())!.y).toBeGreaterThanOrEqual(list!.y + list!.height - 1);
  await activate(page, strip, touch);
  await activate(page, sheet(page, "This button").getByRole("button", { name: "Remove this button", exact: true }), touch);
  await expect(strip).toHaveCount(0);
  noAsks(seen);
});
