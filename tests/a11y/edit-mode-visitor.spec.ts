import { expect, test, type Page } from "@playwright/test";
import { formatDates } from "../../src/settings/special-hours";
import { activate, askBox, axeClean, fromChanges, isTouch, press, say, sheet, toReview, watch } from "./edit-sheet-support";
import { back, BAKERY, bar, changeEverything, dayFrom, editorSeen, type Methods, openBakery, OWNER, pageHtml, TODAY, view, at } from "./visitor-support";

// "See it as visitors will" (docs/EDITING.md, the part of that name), signed in, over the Worker's real routes: the page with every kind
// of change in the draft, and nothing of the editor's on it but one small bar. Its demo is in try-it-visitor.spec.ts.

const SEE = "See it as visitors will";
const said = (page: Page) => view(page).getByRole("status");
const block = (page: Page, type: string) => page.locator(`main [data-block="${type}"]`);

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test("with one of every kind of change, the page is drawn as visitors will see it and nothing of the editor is left but one bar", async ({ page, context, browserName }, testInfo) => {
  test.slow();
  const touch = isTouch(testInfo);
  await openBakery(page, context, browserName, { change: changeEverything });
  // The same question finds plenty while the editor is on, so an empty answer means something.
  expect((await editorSeen(page)).length).toBeGreaterThan(20);
  await activate(page, bar(page).getByRole("button", { name: /^\d+ changes$/ }), touch);
  const see = sheet(page, "Your changes").getByRole("button", { name: SEE, exact: true });
  await expect(see).toBeVisible();
  await expect(sheet(page).locator(":focus:not(.sclose)")).toHaveCount(1);
  const before = await pageHtml(page);
  await press(see, touch);
  await expect(back(page)).toBeFocused();
  await expect(sheet(page)).toHaveCount(0);
  await expect(bar(page)).toHaveCount(0);
  await expect(askBox(page)).toBeHidden();
  expect(await editorSeen(page)).toEqual([]);

  const day = dayFrom(TODAY(), 9);
  // What was changed shows as it will, and what is gone left nothing where it stood.
  await expect(block(page, "hero").locator("h1")).toHaveText("Warm bread before eight");
  await expect(block(page, "hero").locator('[data-hl-f="/eyebrow"]')).toHaveCount(0);
  await expect(block(page, "faq").locator("summary")).toHaveText(["How early should a cake be ordered?", "Can I pay by card?", "Is there anything without nuts?", "Do you deliver?"]);
  await expect(block(page, "faq").locator("details[open]")).toHaveCount(0);
  await expect(block(page, "highlights").locator("li")).toHaveCount(2);
  await expect(block(page, "price-list")).not.toContainText("Seeded rye");
  await expect(block(page, "steps").first()).toBeVisible();
  await expect(block(page, "before-after")).toHaveCount(0);
  await expect(block(page, "video-list")).toHaveCount(0);
  await expect(block(page, "team")).toContainText("Robin Rye");
  await expect(block(page, "team")).not.toContainText("Sam Sample");
  await expect(page.getByRole("region", { name: "Notice" }).getByText("The oven is new. Come and see it.")).toBeVisible();
  await expect(block(page, "business-details")).toContainText(formatDates(day, day, TODAY()));
  await expect(block(page, "business-details")).toContainText("(555) 010-0199");
  // A new button stands in the site's own row of them: the first filled, one beside the part's own a text link.
  const call = block(page, "faq").getByRole("link", { name: "Call the shop" });
  await expect(call).toHaveAttribute("href", "tel:+15550100143");
  await expect(call).toHaveAttribute("data-hl-look", "button");
  await expect(block(page, "closing-cta").getByRole("link", { name: "See the hours" })).toHaveAttribute("data-hl-look", "link");
  await expect(block(page, "closing-cta").getByRole("link")).toHaveText(["Ask about a cake", "See the hours"]);

  // The bar is a labelled region with one button, large enough for a finger, and the page's foot stands clear of it.
  expect((await back(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(view(page).getByRole("button")).toHaveCount(1);
  await expect(view(page).locator("[aria-live=polite]")).toHaveText("Showing the page as visitors will see it.");
  await axeClean(page);
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
  const foot = await page.evaluate(() => { const r = [...document.querySelectorAll("footer")].at(-1)!.getBoundingClientRect(); return { bottom: r.bottom, bar: document.getElementById("hl-visit-host")!.shadowRoot!.querySelector(".bar")!.getBoundingClientRect().top }; });
  expect(Math.abs(foot.bottom - foot.bar), "the page ends where the bar starts").toBeLessThan(2);
  await axeClean(page);

  // And the editor comes back as it was, to the last mark.
  await press(back(page), touch);
  await expect(view(page)).toHaveCount(0);
  await expect(see).toBeFocused();
  expect(await pageHtml(page)).toEqual(before);
});

test("the keyboard never stops on a thing that is not a visitor's", async ({ page, context, browserName }, testInfo) => {
  test.skip(isTouch(testInfo), "a keyboard's own test");
  test.slow();
  await openBakery(page, context, browserName, { change: changeEverything });
  await fromChanges(page, SEE, false);
  await expect(back(page)).toBeFocused();
  const stops: string[] = [];
  for (let i = 0; i < 120; i += 1) {
    await page.keyboard.press("Tab");
    const now = await page.evaluate(() => { const n = document.activeElement!; return n.id === "hl-visit-host" ? "back" : n === document.body ? "end" : n.matches("a[href], button, summary, iframe, input, select, textarea") && n.checkVisibility() ? "ok" : `${n.tagName} ${n.className} ${n.textContent?.slice(0, 40)}`; });
    stops.push(now);
    if (now === "back") break;
  }
  expect(stops.filter((stop) => !["ok", "end", "back"].includes(stop))).toEqual([]);
  expect(stops.at(-1)).toBe("back");
  expect(stops.length).toBeGreaterThan(10);
});

for (const way of ["button", "escape", "back"] as const) {
  test(`before publishing: the view, and the ${way === "button" ? "button" : way === "escape" ? "Escape key" : "phone's own Back"}, back to the same screen with no second check and no request`, async ({ page, context, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await openBakery(page, context, browserName, { change: async (editor) => { await editor.editSave(OWNER, { page: BAKERY, pointer: `/blocks/${at("hero")}/content/title`, value: "Warm bread before eight" }); } });
    await page.evaluate(() => window.scrollTo({ top: 900, behavior: "instant" }));
    const place = await page.evaluate(() => window.scrollY);
    const ready = await toReview(page, touch);
    const title = await ready.locator("h2").first().innerText();
    const words = await ready.locator(".sbody").innerText();
    const seen = watch(page);
    await activate(page, ready.getByRole("button", { name: SEE, exact: true }), touch);
    await expect(back(page)).toBeFocused();
    await page.evaluate(() => window.scrollTo({ top: 2000, behavior: "instant" }));
    if (way === "button") await activate(page, back(page), touch);
    else if (way === "escape") await page.keyboard.press("Escape");
    else await page.goBack();
    const again = sheet(page, title);
    await expect(again).toBeVisible();
    expect(await again.locator(".sbody").innerText()).toBe(words);
    await expect(again.getByRole("button", { name: SEE, exact: true })).toBeFocused();
    await expect(view(page)).toHaveCount(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(place);
    expect(seen.filter((r) => new URL(r.url()).pathname.startsWith("/owner/")).map((r) => r.url())).toEqual([]);
    // The screen still leads where it did.
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();
    expect(new URL(page.url()).pathname).toBe(BAKERY);
    await expect(bar(page)).toBeVisible();
  });
}

test("asked for in words, it costs nothing and comes back to the page; a tap in it changes nothing", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openBakery(page, context, browserName, { ai: {}, change: async (editor) => { await editor.editSave(OWNER, { page: BAKERY, pointer: `/blocks/${at("hero")}/content/title`, value: "Warm bread before eight" }); } });
  const seen = watch(page);
  await say(page, "Show it as visitors will see it", touch);
  await expect(back(page)).toBeFocused();
  await press(block(page, "hero").locator("h1"), touch);
  await press(block(page, "photo-text").locator("img"), touch);
  await expect(page.locator("dialog[open], [contenteditable]")).toHaveCount(0);
  // The page's own: a folded question opens.
  await press(block(page, "faq").locator("summary").first(), touch);
  await expect(block(page, "faq").locator("details[open]")).toHaveCount(1);
  await activate(page, back(page), touch);
  await expect(bar(page)).toBeVisible();
  await expect(askBox(page)).toHaveValue("");
  expect(seen.filter((r) => r.url().includes("/owner/edit/ask") && r.method() !== "GET").map((r) => r.url())).toEqual([]);
  await say(page, "preview", touch);
  await expect(back(page)).toBeFocused();
});

test("a link that leaves the page says so, and a form, a call and an email start nothing", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const change = async (editor: Methods, today: string): Promise<void> => {
    await changeEverything(editor, today);
    expect((await editor.layoutSave(OWNER, { page: BAKERY, action: "add-item", block: at("photo-text"), list: "/buttons", content: { action: { label: "Try the demo", href: "/?try-it" } } })).isError).toBeUndefined();
  };
  await openBakery(page, context, browserName, { change, site: { tryIt: true } });
  await fromChanges(page, SEE, touch);
  await expect(back(page)).toBeFocused();
  const seen = watch(page);
  await press(block(page, "faq").getByRole("link", { name: "Call the shop" }), touch);
  await expect(said(page)).toHaveText("For a visitor, this starts a phone call. It does nothing here.");
  await press(page.getByRole("link", { name: "hello@example.com" }).first(), touch);
  await expect(said(page)).toHaveText("For a visitor, this starts an email. It does nothing here.");
  await press(page.getByRole("link", { name: /Instagram/i }).first(), touch);
  await expect(said(page)).toHaveText("For a visitor, this opens another website. It does nothing here.");
  await press(block(page, "photo-text").getByRole("link", { name: "Try the demo" }), touch);
  await expect(said(page)).toHaveText("For a visitor, this opens the demo. It does nothing here.");
  await axeClean(page);
  expect(context.pages()).toHaveLength(1);
  expect(new URL(page.url()).pathname).toBe(BAKERY);
  expect(seen.filter((r) => r.isNavigationRequest() && r.frame() === page.mainFrame())).toEqual([]);
});

test("another page of the site opens in the same view, and Back to editing leads home, to the screen it came from", async ({ page, context, browserName }, testInfo) => {
  test.slow();
  const touch = isTouch(testInfo);
  await openBakery(page, context, browserName, { change: changeEverything });
  await page.evaluate(() => window.scrollTo({ top: 500, behavior: "instant" }));
  await fromChanges(page, SEE, touch);
  await expect(back(page)).toBeFocused();
  await press(block(page, "hero").getByRole("link", { name: "Order a cake" }), touch);
  await page.waitForURL("**/contact");
  await expect(back(page)).toBeVisible();
  await expect(page.locator("main form").first()).toBeVisible();
  expect(await editorSeen(page)).toEqual([]);
  // Nothing is sent, and the check for robots is not even loaded.
  const seen = watch(page);
  await page.locator('main form :is(input[type="text"], input[type="email"], textarea):visible').first().fill("Sam Example");
  await page.locator('main form button[type="submit"]').click();
  await expect(said(page)).toHaveText("For a visitor, this sends what they filled in. It does nothing here.");
  expect(seen.filter((r) => /\/api\/|challenges\.cloudflare/.test(r.url())).map((r) => r.url())).toEqual([]);
  // The phone's Back goes to the page before, still in the view.
  await page.goBack();
  await expect(block(page, "hero").locator("h1")).toHaveText("Warm bread before eight");
  await expect(back(page)).toBeVisible();
  expect(await editorSeen(page)).toEqual([]);
  await press(block(page, "hero").getByRole("link", { name: "Order a cake" }), touch);
  await page.waitForURL("**/contact");
  await activate(page, back(page), touch);
  await page.waitForURL(`**${BAKERY}`);
  await expect(sheet(page, "Your changes")).toBeVisible();
  await expect(sheet(page, "Your changes").getByRole("button", { name: SEE, exact: true })).toBeFocused();
  await expect(view(page)).toHaveCount(0);
  await expect(bar(page)).toBeVisible();
});

test("an announcement the page had no place for is drawn as the site draws one", async ({ page, context, browserName }, testInfo) => {
  await openBakery(page, context, browserName, { notice: { text: "", endsOn: null }, change: async (editor) => { await editor.editSave(OWNER, { page: "settings:notice", pointer: "/text", value: "Closed on Friday" }); } });
  await fromChanges(page, SEE, isTouch(testInfo));
  const notice = page.getByRole("region", { name: "Notice" });
  await expect(notice).toHaveText("Closed on Friday");
  expect((await notice.boundingBox())!.y).toBe(0);
  expect(await editorSeen(page)).toEqual([]);
});

test("with nothing changed it can still be asked for, and Back to editing leads to the page", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openBakery(page, context, browserName, { ai: {} });
  const before = await pageHtml(page);
  await say(page, "preview", touch);
  await expect(back(page)).toBeFocused();
  expect(await editorSeen(page)).toEqual([]);
  await activate(page, back(page), touch);
  await expect(bar(page)).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(await pageHtml(page)).toEqual(before);
});

test("what only a publish can draw is said in the bar", async ({ page, context, browserName }, testInfo) => {
  await openBakery(page, context, browserName, { change: async (editor) => { expect((await editor.editSave(OWNER, { page: BAKERY, pointer: `/blocks/${at("highlights")}/variant`, value: "two-column" })).isError).toBeUndefined(); } });
  await fromChanges(page, SEE, isTouch(testInfo));
  await expect(view(page).getByText("One change shows only once you publish: a part's new look.")).toBeVisible();
  await axeClean(page);
});
