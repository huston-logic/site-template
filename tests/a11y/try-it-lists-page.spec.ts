// Lists, on the page (Edit mode build 12), in the demo on the sample page: every kind of Add, the handles, a price, a day and a review,
// all in the tab's memory: nothing is asked of /owner/ and nothing is sent.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, expectNoWrites, isTouch, press, sheet, watch, openSamples } from "./edit-sheet-support";
import { openSample, samplePhoto } from "./taps/driver";

const card = (page: Page): Locator => page.locator("dialog.card[open]");
const cardButton = (page: Page, name: string): Locator => card(page).getByRole("button", { name, exact: true });
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode demo" });
const block = (page: Page, type: string): Locator => page.locator(`[data-block="${type}"]`);
const field = (page: Page, type: string, pointer: string): Locator => block(page, type).locator(`[data-hl-f="${pointer}"]`).first();
/** An Add is heard with the part it stands in ("Add a question to Common questions"); what it shows is the short name. */
const add = (page: Page, type: string, name: string): Locator => block(page, type).getByRole("button", { name: new RegExp(`^${name} to `) }).filter({ hasText: new RegExp(`^${name}$`) });
const closed = async (page: Page): Promise<void> => expect(page.locator("dialog[open]")).toHaveCount(0);
const nextYear = new Date().getFullYear() + 1;

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test("every list and every collection on the sample page ends with its Add", async ({ page, browserName }) => {
  const seen = watch(page);
  await openSample(page, browserName);
  const adds: [string, string][] = [
    ["photo-text", "Add a paragraph"], ["highlights", "Add an item"], ["price-list", "Add an item"], ["gallery", "Add photos"], ["before-after", "Add a pair"], ["testimonials", "Add a review"], ["team", "Add a team member"],
    ["faq", "Add a question"], ["event-list", "Add an event"], ["video-list", "Add a video"], ["latest-posts", "Add a post"], ["hiring", "Add a job"],
  ];
  for (const [type, name] of adds) await expect(add(page, type, name), type).toBeVisible();
  await expect(page.locator("main").getByRole("button", { name: /^Add (an? |photos)/ })).toHaveCount(adds.length);
  await axeClean(page);
  // No Add wraps, at 390 or at 320.
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const [type, name] of adds) expect((await add(page, type, name).boundingBox())!.height, `${name} at ${width}`).toBeLessThanOrEqual(50);
  }
  // A handle covers no price and no words of its own item's first line.
  const price = (await field(page, "price-list", "/items/0/price").boundingBox())!;
  const dots = (await block(page, "price-list").getByRole("button", { name: "Sourdough loaf: options", exact: true }).boundingBox())!;
  expect(dots.y + dots.height).toBeLessThanOrEqual(price.y + 4);
  expectNoWrites(seen);
});

test("a question, a price-list item with its own price, a pair of photos: one change each, kept across a reload, and Undo", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openSample(page, browserName);
  await activate(page, add(page, "faq", "Add a question"), touch);
  await page.keyboard.type("Do you deliver?");
  await activate(page, cardButton(page, "Next"), touch);
  await page.keyboard.type("Yes, within Sample City.");
  await activate(page, cardButton(page, "Done"), touch);
  await closed(page);
  await activate(page, add(page, "price-list", "Add an item"), touch);
  await page.keyboard.type("Plum tart");
  await activate(page, cardButton(page, "Next"), touch);
  // An optional line left empty is left out.
  await expect(card(page).locator("#hl-card-label")).toHaveText("Description (optional)");
  await activate(page, cardButton(page, "Next"), touch);
  await expect(card(page).locator("#hl-card-label")).toHaveText("Price");
  await page.keyboard.type("6.50");
  await activate(page, cardButton(page, "Done"), touch);
  await closed(page);
  const tart = block(page, "price-list").locator('[data-hl-item="new"]');
  await expect(tart).toContainText("$6.50");
  await expect(tart.locator('[data-hl-f$="/detail"]')).toHaveCount(0);
  await activate(page, add(page, "before-after", "Add a pair"), touch);
  for (const i of [0, 1]) {
    const chooser = page.waitForEvent("filechooser");
    await press(cardButton(page, "Choose a photo").nth(i), touch);
    await (await chooser).setFiles(samplePhoto());
    await expect(card(page).locator("textarea:focus")).toHaveCount(1);
    await page.keyboard.type("A bowl of blue fruit on the counter");
  }
  await activate(page, cardButton(page, "Done"), touch);
  await closed(page);
  await expect(block(page, "before-after").locator('[data-hl-item="new"] img')).toHaveCount(2);
  await expect(bar(page).getByText("3 changes", { exact: true })).toBeVisible();
  await axeClean(page);
  await page.reload();
  await expect(bar(page).getByText("3 changes", { exact: true })).toBeVisible();
  await expect(tart).toContainText("$6.50");
  await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect(bar(page).getByText("2 changes", { exact: true })).toBeVisible();
  await expect(block(page, "before-after").locator('[data-hl-item="new"]')).toHaveCount(0);
  expectNoWrites(seen);
});

test("a price and two days: the offer's last day, and an event that keeps its length", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openSample(page, browserName);
  const price = field(page, "price-list", "/items/0/price");
  await activate(page, price, touch);
  await card(page).getByRole("textbox", { name: "Price", exact: true }).fill("75");
  await activate(page, cardButton(page, "Done"), touch);
  await expect(card(page).getByText("That's a big change: $7.50 to $75.00. Is that right?")).toBeVisible();
  await activate(page, cardButton(page, "Yes, $75.00"), touch);
  await closed(page);
  await expect(price).toHaveText("$75.00");
  const offer = field(page, "offer", "/endsOn");
  await activate(page, offer, touch);
  await expect(card(page).getByLabel(/^(Starts|Ends)/)).toHaveCount(0);
  await card(page).getByLabel("Day", { exact: true }).fill(`${nextYear}-12-24`);
  await activate(page, cardButton(page, "Done"), touch);
  await expect(offer).toHaveText(`Ends December 24, ${nextYear}`);
  // By its own mark: the list stands by day, so another day moves it.
  const event = page.locator('[data-hl-doc="item:events/bread-class"] [data-hl-f="/start"]');
  await expect(event).toContainText("6:00 PM to 8:00 PM");
  await activate(page, event, touch);
  await axeClean(page);
  await card(page).getByLabel("Day", { exact: true }).fill(`${nextYear}-03-05`);
  await card(page).getByLabel("Starts (optional)", { exact: true }).fill("10:30");
  await expect(card(page).getByLabel("Ends (optional)", { exact: true })).toHaveValue("20:00");
  await card(page).getByLabel("Ends (optional)", { exact: true }).fill("10:00");
  await activate(page, cardButton(page, "Done"), touch);
  await expect(card(page).getByRole("alert")).toHaveText("The end can't be before the start.");
  await expect(card(page).getByLabel("Ends (optional)", { exact: true })).toBeFocused();
  await card(page).getByLabel("Ends (optional)", { exact: true }).fill("12:30");
  await activate(page, cardButton(page, "Done"), touch);
  await closed(page);
  await expect(event).toContainText(`March 5, ${nextYear}, 10:30 AM to 12:30 PM`);
  await press(bar(page).getByRole("button", { name: "3 changes" }), touch);
  await expect(sheet(page, "Your changes").getByRole("listitem").first()).toContainText(new RegExp(`Date: \\w+, March 5, ${nextYear}, 10:30 AM`));
  expectNoWrites(seen);
});

test("an event with no time, a post and a review are drawn at once, open again and can be removed", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openSample(page, browserName);
  await activate(page, add(page, "event-list", "Add an event"), touch);
  const event = sheet(page, "Add an event");
  await expect(event.getByLabel("Name")).toBeFocused();
  await page.keyboard.type("Pie day");
  await activate(page, event.getByRole("button", { name: "Save" }), touch);
  await expect(event.getByRole("alert")).toHaveText('Fill in "Day".');
  await event.getByLabel("Day", { exact: true }).fill(`${nextYear}-03-05`);
  await axeClean(page);
  await activate(page, event.getByRole("button", { name: "Save" }), touch);
  await closed(page);
  const pie = page.locator('[data-hl-newdoc="events/pie-day"]');
  await expect(pie).toContainText(new RegExp(`March 5, ${nextYear}(?!,)`));
  await activate(page, touch ? pie : pie.getByRole("button", { name: /^Pie day, new/ }), touch);
  const again = sheet(page, "Event");
  await expect(again.getByLabel("Day", { exact: true })).toHaveValue(`${nextYear}-03-05`);
  await again.getByLabel("Starts (optional)").fill("09:00");
  await activate(page, again.getByRole("button", { name: "Save" }), touch);
  await expect(pie).toContainText("9:00 AM");
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();

  await activate(page, add(page, "latest-posts", "Add a post"), touch);
  await page.keyboard.type("Warm rolls on Sundays");
  await sheet(page).getByLabel("Summary").fill("Rolls, every Sunday.");
  await sheet(page).getByRole("textbox", { name: "Your post" }).click();
  await page.keyboard.type("Come early.");
  await activate(page, sheet(page).getByRole("button", { name: "Save" }), touch);
  await closed(page);
  const post = page.locator('[data-hl-newdoc="posts/warm-rolls-on-sundays"]');
  await expect(post).toContainText("Rolls, every Sunday.");
  // The paragraph is kept in the tab too.
  await page.reload();
  await activate(page, touch ? post : post.getByRole("button", { name: /^Warm rolls on Sundays, new/ }), touch);
  await expect(sheet(page, "Change this post").getByRole("textbox", { name: "Your post" })).toHaveText("Come early.");
  await activate(page, sheet(page, "Change this post").getByRole("button", { name: "Remove" }), touch);
  await expect(post).toHaveCount(0);

  await activate(page, add(page, "testimonials", "Add a review"), touch);
  const review = sheet(page, "Add a review");
  await expect(review.getByRole("button", { name: "Save" })).toHaveAttribute("aria-disabled", "true");
  await review.getByLabel("What they said").fill("The best rye in town.");
  await review.getByLabel("Their name").fill("Jo Park");
  await review.getByRole("checkbox").check();
  await activate(page, review.getByRole("button", { name: "Save" }), touch);
  await closed(page);
  await expect(page.locator('[data-hl-newdoc="testimonials/jo-park"]')).toContainText("Jo Park");
  await axeClean(page);
  expectNoWrites(seen);
});

test("a review's words are typed by the owner alone: no shorter version, no sample about them", async ({ page, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "the card");
  await openSample(page, browserName);
  const quote = field(page, "testimonials", "/quote");
  await quote.tap();
  await card(page).getByRole("textbox").first().fill("so good ".repeat(90));
  await expect(card(page).locator(".count.bad")).toHaveText(/letters too many/);
  await expect(card(page).getByRole("button", { name: "Shorten it for me" })).toHaveCount(0);
  await cardButton(page, "Cancel").tap();
  const ask = await openSamples(page, quote, true);
  await expect(ask.getByText("For the whole page:")).toBeVisible();
  await expect(ask.getByText("Try a sample:")).toHaveCount(0);
});
