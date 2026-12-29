// Lists, on the page (Edit mode build 12), how one thing leads to the next, in the demo on the sample page: a tap from one card to
// another, a walk that goes back, a last day and what it says, events by their day, a new price as it is typed, and a review's tick.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, expectNoWrites, isTouch, press, sheet, watch } from "./edit-sheet-support";
import { openSample } from "./taps/driver";

const card = (page: Page): Locator => page.locator("dialog.card[open]");
const cardButton = (page: Page, name: string): Locator => card(page).getByRole("button", { name, exact: true });
const label = (page: Page): Locator => card(page).locator("#hl-card-label");
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode demo" });
const block = (page: Page, type: string): Locator => page.locator(`[data-block="${type}"]`);
const field = (page: Page, type: string, pointer: string): Locator => block(page, type).locator(`[data-hl-f="${pointer}"]`).first();
const add = (page: Page, type: string, name: string): Locator => block(page, type).getByRole("button", { name: new RegExp(`^${name} to `) });
const closed = async (page: Page): Promise<void> => expect(page.locator("dialog[open]")).toHaveCount(0);
const nextYear = new Date().getFullYear() + 1;
/** A real tap or click where `target` is on the screen, whatever stands over it: a card makes the page behind it inert. */
async function tapAt(page: Page, target: Locator, touch: boolean): Promise<void> {
  // The card keeps its line in sight, which can move the page for a moment: wait until the target stands still.
  let box = { x: 0, y: -1e6, width: 0, height: 0 };
  await expect
    .poll(async () => {
      const last = box.y;
      box = (await target.boundingBox())!;
      return Math.abs(box.y - last);
    }, { intervals: [250] })
    .toBeLessThan(1);
  const at = { x: box.x + Math.min(12, box.width / 2), y: box.y + Math.min(40, box.height / 2) };
  if (touch) await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
}
/** Brings `target` to the middle of the screen, where no card or bar stands over it. */
const center = (target: Locator): Promise<void> => target.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test("a tap on another thing keeps the open words and opens that thing: words, a price, a day, an Add", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openSample(page, browserName);
  const name = field(page, "price-list", "/items/1/name");
  const price = field(page, "price-list", "/items/1/price");
  await center(name);
  await press(name, touch);
  if (touch) await card(page).getByRole("textbox").first().fill("Dark rye loaf");
  else {
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("Dark rye loaf");
  }
  await tapAt(page, price, touch);
  await expect(label(page)).toHaveText("Price");
  await expect(name).toHaveText("Dark rye loaf");
  await expect(card(page).getByRole("textbox", { name: "Price", exact: true })).toBeFocused();
  // Nothing changed here, and the next thing opens all the same.
  await tapAt(page, name, touch);
  await expect(card(page).or(page.locator("[contenteditable]")).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await closed(page);
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  // Words, then a day.
  // From the part below with a mouse: the small box beside the words stands under them, over what comes next.
  const from = touch ? field(page, "offer", "/heading") : block(page, "photo-text").locator('[data-hl-f$="/heading"],[data-hl-f$="/text"]').first();
  await center(field(page, "offer", "/endsOn"));
  await press(from, touch);
  // The words being typed are brought to the middle, which puts the day under the site's own top bar: scroll up a little, as anyone would.
  if (!touch) await page.mouse.wheel(0, -200);
  await tapAt(page, field(page, "offer", "/endsOn"), touch);
  await expect(card(page).getByLabel("Day", { exact: true })).toBeFocused();
  // A tap on something that cannot change only closes.
  await page.evaluate(() => {
    const plain = document.createElement("p");
    plain.id = "plain-space";
    plain.textContent = "\u00a0";
    plain.style.cssText = "position:fixed;left:0;bottom:120px;width:40px;height:40px;z-index:5";
    document.body.append(plain);
  });
  await tapAt(page, page.locator("#plain-space"), touch);
  await closed(page);
  expectNoWrites(seen);
});

test("a refused save stays open and says why, and the tapped thing does not open", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  const price = field(page, "price-list", "/items/1/price");
  const name = field(page, "price-list", "/items/1/name");
  await center(price);
  await press(price, touch);
  await card(page).getByRole("textbox", { name: "Price", exact: true }).fill("a lot");
  await tapAt(page, name, touch);
  await expect(label(page)).toHaveText("Price");
  const box = card(page).getByRole("textbox", { name: "Price", exact: true });
  await expect(card(page).getByRole("alert")).toHaveText("Type the price as a number, like 45 or 12.50.");
  await expect(box).toHaveAttribute("aria-invalid", "true");
  await expect(box).toBeFocused();
  // The currency beside the box is heard with it, and the big-change question goes away when another number is typed.
  await expect(box).toHaveAttribute("aria-describedby", "hl-price-before hl-card-err");
  await box.fill("900");
  await expect(box).not.toHaveAttribute("aria-invalid", "true");
  await press(cardButton(page, "Done"), touch);
  await expect(card(page).getByText(/^That's a big change/)).toBeVisible();
  await expect(cardButton(page, "Done")).toBeHidden();
  await box.fill("9");
  await expect(card(page).getByText(/^That's a big change/)).toBeHidden();
  await expect(cardButton(page, "Done")).toBeVisible();
});

test("a form with something typed in it is saved by a tap on another thing", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  await activate(page, add(page, "team", "Add a team member"), touch);
  const form = sheet(page, "Add a team member");
  await form.getByLabel("Name").fill("Bea Coles");
  await form.getByLabel("Role").fill("Baker");
  // A thing neither the sheet nor the site's own bar covers, found the way a finger finds it.
  const target = await page.evaluate(() => {
    const head = document.querySelector("header")!.getBoundingClientRect().bottom;
    const open = [...document.querySelectorAll("*")].flatMap((n) => (n.shadowRoot ? [...n.shadowRoot.querySelectorAll("dialog[open]")] : []))[0]!.getBoundingClientRect();
    for (const node of document.querySelectorAll<HTMLElement>('main [data-hl-f]')) {
      const r = node.getBoundingClientRect();
      const [x, y] = [r.left + 8, r.top + r.height / 2];
      if (r.width < 20 || y < Math.max(5, head) || y > innerHeight - 5 || (x > open.left && x < open.right && y > open.top && y < open.bottom)) continue;
      return { x, y };
    }
    return null;
  });
  test.skip(target === null, "the sheet covers every thing on this screen");
  if (touch) await page.touchscreen.tap(target!.x, target!.y);
  else await page.mouse.click(target!.x, target!.y);
  await expect(page.locator('[data-hl-newdoc="team/bea-coles"]')).toContainText("Baker");
  await expect(form).toHaveCount(0);
});

test("a walk goes back with both lines kept, names its boxes, and takes a price as it is typed", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  await activate(page, add(page, "price-list", "Add an item"), touch);
  await expect(label(page)).toHaveText("Name");
  await expect(cardButton(page, "Back")).toHaveCount(0);
  await page.keyboard.type("Plum tart");
  await activate(page, cardButton(page, "Next"), touch);
  await expect(label(page)).toHaveText("Description (optional)");
  await page.keyboard.type("With cream.");
  await axeClean(page);
  await activate(page, cardButton(page, "Back"), touch);
  await expect(label(page)).toHaveText("Name");
  await expect(card(page).getByRole("textbox").first()).toHaveText("Plum tart");
  await activate(page, cardButton(page, "Next"), touch);
  await expect(card(page).getByRole("textbox").first()).toHaveText("With cream.");
  await activate(page, cardButton(page, "Next"), touch);
  await expect(label(page)).toHaveText("Price");
  await page.keyboard.type("from 45");
  await activate(page, cardButton(page, "Done"), touch);
  await closed(page);
  const tart = block(page, "price-list").locator('[data-hl-item="new"]');
  await expect(tart).toContainText("Plum tart");
  await expect(tart).toContainText("With cream.");
  await expect(tart).toContainText("from $45");
});

test("a last day says what happens after it, one that has passed says so, and half a day is asked for again", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  const ends = field(page, "offer", "/endsOn");
  await activate(page, ends, touch);
  const day = card(page).getByLabel("Day", { exact: true });
  await day.fill(`${nextYear}-12-27`);
  const line = `It shows through December 27, ${nextYear}. After that it comes down the next time you publish a change.`;
  await expect(card(page).getByRole("status")).toHaveText(line);
  await axeClean(page);
  await activate(page, cardButton(page, "Done"), touch);
  await closed(page);
  await press(bar(page).getByRole("button", { name: "1 change" }), touch);
  const row = sheet(page, "Your changes").getByRole("listitem").first();
  await expect(row).toContainText(`Special offer: ends December 27, ${nextYear}`);
  await expect(row).toContainText(line);
  await page.keyboard.press("Escape");
  await closed(page);
  await activate(page, ends, touch);
  await day.fill("2020-01-05");
  await expect(card(page).getByRole("status")).toHaveText("That day has passed. It comes down as soon as you publish.");
  if (browserName === "chromium") {
    await day.fill("");
    await day.focus();
    await page.keyboard.type("12");
    await press(cardButton(page, "Done"), touch);
    await expect(card(page).getByRole("alert")).toHaveText("Pick a real day.");
    await expect(day).toBeFocused();
  }
  await page.keyboard.press("Escape");
  await closed(page);
});

test("events stand by their day: a new one, and one whose day changes, move at once", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  const names = block(page, "event-list").locator("li h3");
  const before = await names.allInnerTexts();
  expect(before.length).toBeGreaterThan(2);
  await activate(page, add(page, "event-list", "Add an event"), touch);
  const form = sheet(page, "Add an event");
  await expect(form.locator(".sbody label")).toHaveText(["Name", "Day", "Starts (optional)", "Ends (optional)", "Where (optional)", "Description (optional)"]);
  await page.keyboard.type("Pie day");
  await form.getByLabel("Day", { exact: true }).fill("2000-01-01");
  await form.getByLabel("Ends (optional)").fill("12:00");
  await activate(page, form.getByRole("button", { name: "Save" }), touch);
  await expect(form.getByRole("alert")).toHaveText("Type when it starts too.");
  await expect(form.getByLabel("Starts (optional)")).toBeFocused();
  await form.getByLabel("Starts (optional)").fill("13:00");
  await activate(page, form.getByRole("button", { name: "Save" }), touch);
  await expect(form.getByRole("alert")).toHaveText("The end can't be before the start.");
  await expect(form.getByLabel("Ends (optional)")).toBeFocused();
  await form.getByLabel("Ends (optional)").fill("15:00");
  await form.getByLabel("Where (optional)").fill("At the shop");
  await axeClean(page);
  await activate(page, form.getByRole("button", { name: "Save" }), touch);
  await closed(page);
  await expect(names).toHaveText(["Pie day", ...before]);
  await expect(page.locator('[data-hl-newdoc="events/pie-day"]')).toContainText("1:00 PM to 3:00 PM");
  await expect(block(page, "event-list").getByRole("button", { name: "Pie day: options", exact: true })).toBeAttached();
  // The first of the published ones goes last.
  const first = page.locator('[data-hl-doc="item:events/bread-class"] [data-hl-f="/start"]');
  await activate(page, first, touch);
  await card(page).getByLabel("Day", { exact: true }).fill(`${nextYear + 5}-03-05`);
  await activate(page, cardButton(page, "Done"), touch);
  await closed(page);
  await expect(names).toHaveText(["Pie day", ...before.slice(1), before[0]!]);
  await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect(names).toHaveText(["Pie day", ...before]);
});

test("a new post comes first, a new video's play button is nobody's, and each Add and handle says its part", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  await expect(add(page, "faq", "Add a question")).toHaveAccessibleName(`Add a question to ${await field(page, "faq", "/heading").innerText()}`);
  await activate(page, add(page, "latest-posts", "Add a post"), touch);
  await page.keyboard.type("Warm rolls on Sundays");
  await sheet(page).getByLabel("Summary").fill("Rolls, every Sunday.");
  await sheet(page).getByRole("textbox", { name: "Your post" }).click();
  await page.keyboard.type("Come early.");
  await activate(page, sheet(page).getByRole("button", { name: "Save" }), touch);
  await closed(page);
  const published = await block(page, "latest-posts").evaluate((part) => {
    const fresh = part.querySelector('[data-hl-newdoc^="posts/"]')!;
    return [...part.querySelectorAll('[data-hl-doc^="item:posts/"]')].filter((n) => !fresh.contains(n)).map((n) => (fresh.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
  });
  expect(published.length).toBeGreaterThan(0);
  expect(published).not.toContain(false);
  await activate(page, add(page, "video-list", "Add a video"), touch);
  await page.keyboard.type("Oven day");
  await sheet(page).getByLabel(/address|link/i).first().fill("https://vimeo.com/76979871");
  await activate(page, sheet(page).getByRole("button", { name: "Save" }), touch);
  await closed(page);
  const video = page.locator('[data-hl-newdoc^="videos/"]');
  await expect(video).toContainText("Oven day");
  await expect(video.getByRole("button", { name: /play/i })).toHaveCount(0);
  await axeClean(page);
});

test("a published review's words are kept only with the owner's tick", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  const quote = field(page, "testimonials", "/quote");
  await center(quote);
  await press(quote, touch);
  await card(page).getByRole("textbox").first().fill("The best rye in town.");
  await press(cardButton(page, "Done"), touch);
  await expect(card(page).getByRole("alert")).toHaveText("Tick the box to say these are a real customer's words.");
  await axeClean(page);
  await card(page).getByRole("checkbox", { name: "These are a real customer's words and they said I can use them." }).check();
  await press(cardButton(page, "Done"), touch);
  await closed(page);
  await expect(quote).toContainText("The best rye in town.");
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
});

test("a handle stays out of the words above it", async ({ page, browserName }) => {
  await openSample(page, browserName);
  const over = await page.evaluate(() => {
    const bad: string[] = [];
    for (const host of document.querySelectorAll("*")) {
      for (const b of host.shadowRoot?.querySelectorAll<HTMLElement>("button.dots") ?? []) {
        const r = b.getBoundingClientRect();
        const wrap = host.closest("[data-hl-b]");
        const own = [...(wrap?.querySelectorAll("[data-hl-f]") ?? [])];
        for (const node of own) {
          const x = node.getBoundingClientRect();
          // Above the handle's own middle, in its column, and reaching into the target.
          if (x.width > 0 && x.right > r.left && x.left < r.right && x.top < r.top && x.bottom > r.top + 1 && x.bottom < r.top + 22) bad.push(`${b.getAttribute("aria-label")} over ${node.getAttribute("data-hl-f")}`);
        }
      }
    }
    return bad;
  });
  expect(over).toEqual([]);
});

test("words in a part that ends offer its last day in one tap, and what was typed is kept", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  const heading = field(page, "offer", "/heading");
  await activate(page, heading, touch);
  // In the card on a touch screen, in the small box beside the words with a mouse or keys.
  const offer = page.getByRole("button", { name: "Change the last day", exact: true });
  await expect(offer).toBeVisible();
  await expect(page.getByText(/^Ends [A-Z][a-z]+ \d+(, \d{4})?$/)).toHaveCount(2);
  expect((await offer.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await axeClean(page);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("A smaller cake offer");
  await press(offer, touch);
  const day = card(page).getByLabel("Day", { exact: true });
  await expect(day).toBeFocused();
  await expect(heading).toHaveText("A smaller cake offer");
  await day.fill(`${nextYear}-12-24`);
  await press(cardButton(page, "Done"), touch);
  await closed(page);
  await expect(field(page, "offer", "/endsOn")).toHaveText(`Ends December 24, ${nextYear}`);
  await expect(bar(page).getByText("2 changes", { exact: true })).toBeVisible();
  // Words in a part that never ends have no such button.
  await activate(page, field(page, "faq", "/heading"), touch);
  await expect(page.getByRole("button", { name: /last day$/ })).toHaveCount(0);
});

test("a new item shows only what was typed: pale bars for the rest, and a skipped line is gone at once", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  await activate(page, add(page, "price-list", "Add an item"), touch);
  const row = block(page, "price-list").locator('[data-hl-item="new"]');
  const bars = row.locator("[data-hl-standin]");
  await expect(bars).toHaveCount(3);
  expect((await row.innerText()).trim()).toBe("");
  for (const bare of await bars.all()) {
    const box = (await bare.boundingBox())!;
    expect(box.width).toBeGreaterThan(20);
    expect(box.height).toBeGreaterThan(10);
  }
  await axeClean(page);
  await page.keyboard.type("Plum tart");
  expect((await row.innerText()).trim()).toBe("Plum tart");
  await press(cardButton(page, "Next"), touch);
  await press(cardButton(page, "Next"), touch);
  await expect(row.locator("[data-hl-skipped]")).toBeHidden();
  await expect(bars.filter({ visible: true })).toHaveCount(1);
  // Back brings the skipped line's bar back.
  await press(cardButton(page, "Back"), touch);
  await expect(row.locator("[data-hl-skipped]")).toHaveCount(0);
  await press(cardButton(page, "Next"), touch);
  // A half-written amount is written the way the list writes its others.
  await page.keyboard.type("6.5");
  await press(cardButton(page, "Done"), touch);
  await closed(page);
  await expect(row).toContainText("$6.50");
});

test("a saved new item is in sight with its tag, from a walk and from a form, and stays there", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  const inSight = async (item: Locator): Promise<void> => {
    // The sheet's own step back in the history must not put the page back where it was.
    await page.waitForTimeout(700);
    const box = (await item.boundingBox())!;
    const low = (await bar(page).boundingBox())!.y;
    expect(box.y).toBeGreaterThan(70);
    expect(Math.min(box.y + box.height, box.y + 200)).toBeLessThan(low);
  };
  await activate(page, add(page, "faq", "Add a question"), touch);
  await page.keyboard.type("Do you deliver?");
  await press(cardButton(page, "Next"), touch);
  await page.keyboard.type("Yes.");
  await press(cardButton(page, "Done"), touch);
  await closed(page);
  await inSight(block(page, "faq").locator('[data-hl-item="new"]'));
  for (const [type, name, first] of [["latest-posts", "Add a post", "Warm rolls on Sundays"], ["event-list", "Add an event", "Pie day"]] as const) {
    await activate(page, add(page, type, name), touch);
    await page.keyboard.type(first);
    if (type === "event-list") await sheet(page).getByLabel("Day", { exact: true }).fill("2001-01-01");
    else {
      await sheet(page).getByLabel("Summary").fill("Rolls, every Sunday.");
      await sheet(page).getByRole("textbox", { name: "Your post" }).click();
      await page.keyboard.type("Come early.");
    }
    await activate(page, sheet(page).getByRole("button", { name: "Save" }), touch);
    await closed(page);
    await inSight(block(page, type).locator("[data-hl-newdoc]"));
  }
});
