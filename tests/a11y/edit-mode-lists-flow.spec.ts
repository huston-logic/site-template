// Lists, on the page (Edit mode build 12), how one thing leads to the next, signed in as the owner over the Worker's real route code:
// a tap from one thing to another, a thing whose last day has passed, the ask line on one person, a change going live,
// an answer that is lost after the change is in, and a review's tick.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, isTouch, openOwnerDemo, press, sheet } from "./edit-sheet-support";

const card = (page: Page): Locator => page.locator("dialog.card[open]");
const cardButton = (page: Page, name: string): Locator => card(page).getByRole("button", { name, exact: true });
const label = (page: Page): Locator => card(page).locator("#hl-card-label");
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode" });
const block = (page: Page, type: string): Locator => page.locator(`[data-block="${type}"]`);
const add = (page: Page, name: string): Locator => page.getByRole("button", { name: new RegExp(`^${name} to `) });
const closed = async (page: Page): Promise<void> => expect(page.locator("dialog[open]")).toHaveCount(0);
const ready = async (page: Page): Promise<void> => expect(bar(page).getByText("No changes yet")).toBeVisible();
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
const center = (target: Locator): Promise<void> => target.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test("one tap goes from words to other words and to a photo; an empty line stays and says why", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["team"], {});
  await ready(page);
  const team = block(page, "team");
  const names = team.locator('[data-hl-f="/name"]');
  const roles = team.locator('[data-hl-f="/role"]');
  // A neighbor on the other side of the line, so the small buttons beside the words being typed never stand over it.
  const next = touch ? roles.first() : names.first();
  const from = touch ? names.first() : roles.first();
  await center(roles.first());
  await press(from, touch);
  if (touch) {
    await card(page).getByRole("textbox").fill("");
    await tapAt(page, next, touch);
    await expect(card(page).getByRole("alert")).toHaveText("This line can't be empty.");
    await expect(label(page)).toHaveText("Name");
    await card(page).getByRole("textbox").fill("Bea Coles");
  } else {
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("Bea Coles");
  }
  await tapAt(page, next, touch);
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  await expect(from).toHaveText("Bea Coles");
  if (touch) await expect(label(page)).toHaveText("Role");
  else await expect(next).toBeFocused();
  // From the heading on to a photo below it (a card keeps its own line just under itself, so what stands above is behind it).
  await page.keyboard.press("Escape");
  await closed(page);
  const heading = team.locator('[data-hl-f="/heading"]');
  await heading.evaluate((node) => node.scrollIntoView({ block: "start", behavior: "instant" }));
  await press(heading, touch);
  const photo = team.locator("img").first();
  await tapAt(page, photo, touch);
  await expect(sheet(page, "Photo")).toBeVisible();
});

test("a part whose last day has passed has a quiet bar where it stood, with another day and Remove", async ({ page, browserName }, testInfo) => {
  test.slow();
  const touch = isTouch(testInfo);
  const past = `${new Date().getFullYear() - 1}-12-01`;
  await openOwnerDemo(page, browserName, ["faq", "offer"], {
    fileBlocks: (blocks) => blocks.map((b) => (b.type === "offer" ? { ...b, content: { ...b.content, endsOn: past } } : b)),
    // What a build leaves of a part that has ended: an empty, hidden stand-in.
    domTweak: async (p) => {
      await p.evaluate((day) => {
        const wrap = document.querySelector('[data-block="offer"]')!.closest<HTMLElement>("[data-hl-b]")!;
        wrap.replaceChildren();
        wrap.setAttribute("data-hl-gone", "Special offer");
        wrap.setAttribute("data-hl-ended", day);
        wrap.hidden = true;
      }, past);
    },
  });
  await ready(page);
  const ended = page.getByRole("group", { name: `Special offer, ended December 1, ${past.slice(0, 4)}` });
  await expect(ended).toBeVisible();
  await axeClean(page);
  await activate(page, ended.getByRole("button", { name: "Change the last day: Special offer" }), touch);
  const day = card(page).getByLabel("Day", { exact: true });
  await expect(day).toHaveValue(past);
  await expect(card(page).getByRole("status")).toHaveText("That day has passed. It comes down as soon as you publish.");
  const year = new Date().getFullYear() + 1;
  await day.fill(`${year}-12-27`);
  await press(cardButton(page, "Done"), touch);
  await closed(page);
  const next = page.getByRole("group", { name: `Special offer: ends December 27, ${year}` });
  await expect(next).toBeVisible();
  await expect(next.getByRole("button", { name: "Change the last day: Special offer" })).toBeFocused();
  await press(bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect(ended).toBeVisible();
  await activate(page, ended.getByRole("button", { name: "Remove: Special offer" }), touch);
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  await expect(ended).toHaveCount(0);
});

test("the ask line on one person takes out that person alone, and hides or moves nothing", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["team"]);
  await ready(page);
  const people = block(page, "team").locator('[data-hl-f="/name"]');
  const count = await people.count();
  await activate(page, block(page, "team").getByRole("button", { name: `${await people.first().innerText()}: options`, exact: true }), touch);
  await press(sheet(page, "Team member").getByRole("button", { name: "Ask", exact: true }), touch);
  const ask = sheet(page, "Ask");
  await expect(ask.getByText("About this team member")).toBeVisible();
  const box = ask.getByRole("textbox").first();
  for (const words of ["hide this", "move this up"]) {
    await box.fill(words);
    await page.keyboard.press("Enter");
    await expect(ask.getByText("That only works on a section or a list item. Use Remove to take this out.")).toBeVisible();
    await expect(bar(page).getByText("No changes yet")).toBeAttached();
  }
  await box.fill("take out");
  await page.keyboard.press("Enter");
  await closed(page);
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  await expect(block(page, "team")).toBeVisible();
  await expect(block(page, "team").getByRole("button", { name: /: options$/ })).toHaveCount(count - 1);
});

test("while a change goes live nothing can be added, and the page waits for an open card before it reloads", async ({ page, browserName }, testInfo) => {
  test.slow();
  const touch = isTouch(testInfo);
  const rig = await openOwnerDemo(page, browserName, ["faq"]);
  await ready(page);
  const question = block(page, "faq").locator('[data-hl-f="/items/0/question"]');
  await activate(page, question, touch);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Do you bake daily?");
  await page.keyboard.press("Enter");
  await closed(page);
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  await activate(page, bar(page).getByRole("button", { name: "Publish" }), touch);
  await expect(sheet(page, "Ready to publish")).toContainText("Do you bake daily?");
  await page.clock.install();
  await activate(page, sheet(page, "Ready to publish").getByRole("button", { name: "Publish" }), touch);
  await expect(bar(page).getByText("Going live. About five minutes. You can close this.")).toBeVisible();
  await expect(add(page, "Add a question")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /: options$/ })).toHaveCount(0);
  // Words are still typed, and the page waits for the card before it reloads itself.
  await activate(page, question, touch);
  let loads = 0;
  page.on("framenavigated", () => (loads += 1));
  rig.t.github.merge(1);
  rig.t.assets.commit = rig.t.github.pulls[0]!.mergeCommitSha;
  await page.clock.fastForward(16_000);
  await expect(bar(page).getByText("It's live.")).toBeAttached();
  await page.clock.fastForward(5_000);
  await expect(add(page, "Add a question")).toHaveCount(0);
  expect(loads).toBe(0);
  await page.keyboard.press("Escape");
  await expect.poll(() => loads).toBe(1);
});

test("a change that is in but cannot be drawn is never sent twice", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["faq"]);
  await ready(page);
  let sent = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/owner/edit/layout") sent += 1;
  });
  await activate(page, add(page, "Add a question"), touch);
  await page.keyboard.type("Do you deliver?");
  await press(cardButton(page, "Next"), touch);
  await page.keyboard.type("Yes.");
  await page.route("**/owner/edit/state**", (route) => route.abort());
  await press(cardButton(page, "Done"), touch);
  await closed(page);
  await expect(bar(page).getByText("Saved, but the page can't show it yet. Check your connection.")).toBeAttached();
  expect(sent).toBe(1);
  await page.unroute("**/owner/edit/state**");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(block(page, "faq").getByText("Do you deliver?")).toBeVisible();
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  expect(sent).toBe(1);
});

test("a published review's words and name are sent with the owner's tick, by touch and by mouse", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const bodies: Record<string, unknown>[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/owner/edit/draft") bodies.push(JSON.parse(request.postData() ?? "{}") as Record<string, unknown>);
  });
  await openOwnerDemo(page, browserName, ["testimonials"]);
  await ready(page);
  const name = block(page, "testimonials").locator('[data-hl-f="/name"]').first();
  await press(name, touch);
  await card(page).getByRole("textbox").fill("Kim V.");
  await press(cardButton(page, "Done"), touch);
  await expect(card(page).getByRole("alert")).toHaveText("Tick the box to say these are a real customer's words.");
  expect(bodies).toEqual([]);
  await card(page).getByRole("checkbox").check();
  await axeClean(page);
  await press(cardButton(page, "Done"), touch);
  await closed(page);
  expect(bodies).toHaveLength(1);
  expect(bodies[0]).toMatchObject({ pointer: "/name", value: "Kim V.", consent: true });
  await expect(name).toContainText("Kim V.");
});

test("words in an offer with no last day give it one in one tap; an empty line stays and says why", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["offer"]);
  await ready(page);
  await activate(page, block(page, "offer").locator('[data-hl-f="/heading"]'), touch);
  const give = page.getByRole("button", { name: "Give it a last day", exact: true });
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Delete");
  await press(give, touch);
  await expect(page.getByRole("alert").filter({ hasText: "This line can't be empty." })).toBeVisible();
  await expect(card(page).getByLabel("Day", { exact: true })).toHaveCount(0);
  await page.keyboard.type("Two for one");
  await press(give, touch);
  await expect(card(page).getByLabel("Day", { exact: true })).toBeFocused();
  await expect(block(page, "offer").locator('[data-hl-f="/heading"]')).toHaveText("Two for one");
});
