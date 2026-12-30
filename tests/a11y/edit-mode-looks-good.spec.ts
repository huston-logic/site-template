import { registry } from "../../src/blocks/definitions";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, assets, axeClean, changeWords as typeWords, fromChanges, headline, isTouch, JPEG, openChooser, openMore, openOwnerDemo, openScreen, openThing, OTHER_PAGE, otherPageUrl, ownerSession, pageFiles, press, READY, sheet, SITE, toReview, type OwnerRig } from "./edit-sheet-support";

// Edit mode build 12, "Pristine by construction": Publish first checks how the changes look. The page's own HTML is measured in two
// hidden frames under the site's real headers, the Worker looks at the words and the outside links, and what is worth a line stands on
// one screen with the changes and the one publish button. Nothing it says ever blocks. What the frames hold and ask for is in
// edit-mode-looks-frames.spec.ts.

const LONG = "Slow bread, honest prices, strong coffee and somewhere warm to sit down on market days";
const CHECKING = "Checking how it looks\u2026";
const BEFORE = "Before you publish";
const PART = "Some changes could not be checked from this page. You can still publish.";
const GOING = "Going live. About five minutes. You can close this.";

/** The rig's own insides that these specs reach: a draft change without the screen, and the Worker's outside requests. */
interface Inside {
  t: { editor: { editSave(owner: { email: string }, input: { page: string; pointer: string; value: unknown }): Promise<{ isError?: boolean; text: string }>; layoutSave(owner: { email: string }, input: Record<string, unknown>): Promise<{ isError?: boolean; text: string }> } };
  ctx: { fetch?: typeof fetch };
}
const inside = (rig: OwnerRig): Inside => rig as unknown as Inside;
const owner = { email: "owner@example.test" };
async function save(rig: OwnerRig, pointer: string, value: unknown, page = "/edit-demo"): Promise<void> {
  const saved = await inside(rig).t.editor.editSave(owner, { page, pointer, value });
  expect(saved.isError, saved.text).toBeUndefined();
}
/** The Worker's outside requests: every address answers but these, and Access's keys as before. */
function dead(rig: OwnerRig, gone: Record<string, number>): string[] {
  const asked: string[] = [];
  const before = inside(rig).ctx.fetch ?? globalThis.fetch;
  inside(rig).ctx.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (new URL(url).host !== "links.example.org") return before(input, init);
    asked.push(url);
    return new Response(null, { status: gone[url] ?? 200 });
  }) as typeof fetch;
  return asked;
}
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode" });
/** Words typed and kept: with a keyboard they are saved in place, a moment after Enter. */
const changeWords = async (page: Page, thing: Locator, touch: boolean, text: string): Promise<void> => {
  await typeWords(page, thing, touch, text);
  await expect(page.locator("[contenteditable]")).toHaveCount(0);
};
const hero = (page: Page): Locator => page.locator('[data-block="hero"] [data-hl-f="/title"]').first();
const publish = (page: Page, touch: boolean): Promise<void> => activate(page, bar(page).getByRole("button", { name: "Publish" }), touch);
/** What the editor last said aloud. */
const aloud = (page: Page): Promise<string> => page.evaluate(() => document.getElementById("hl-edit-host")!.shadowRoot!.querySelector('.bar .sr[aria-live="polite"]')!.textContent ?? "");
const warning = (page: Page, kind: string): Locator => sheet(page, BEFORE).locator(`[data-warn="${kind}"]`);

test("all quiet: the check, a small Looks good, the review with one button, and going live", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  // What is typed with stray spaces shows tidied, as it is kept.
  await changeWords(page, headline(page), touch, "Fresh  bread   daily ");
  await expect(headline(page)).toHaveText("Fresh bread daily");
  expect(await headline(page).evaluate((n) => n.textContent)).toBe("Fresh bread daily");

  // The check is held at the Worker's answer, so its line can be seen.
  let go = (): void => {};
  const held = new Promise<void>((resolve) => { go = resolve; });
  await page.route("**/owner/edit/looks", async (route) => { await held; await route.fallback(); });
  await publish(page, touch);
  const checking = sheet(page, CHECKING);
  await expect(checking).toBeVisible();
  await expect(checking.getByRole("button", { name: "Skip the check" })).toBeFocused();
  await axeClean(page);
  go();
  const ready = sheet(page, READY);
  await expect(ready.locator(".lgood")).toBeVisible();
  await expect(ready.getByText("It takes about five minutes. You can close this.")).toBeVisible();
  await expect(ready.getByText(/Measured at/)).toHaveCount(0);
  await expect(ready.getByRole("list", { name: "What will change" })).toContainText("Headline: Fresh bread daily");
  await expect(ready.locator(".lfoot").getByRole("button")).toHaveText(["Publish", "See it as visitors will"]);
  await expect(ready.getByRole("button", { name: "Publish" })).toBeFocused();
  // The old and new words are folded away until asked for.
  const fold = ready.getByText("See the old and new words");
  await expect(ready.getByText("Headline, old")).toBeHidden();
  await fold.click();
  await expect(ready.getByText("Headline, new")).toBeVisible();
  await expect(ready.getByRole("definition").last()).toHaveText("Fresh bread daily");
  await axeClean(page);
  await activate(page, ready.getByRole("button", { name: "Publish" }), touch);
  await expect(ready).toBeHidden();
  await expect(bar(page).getByText(GOING)).toBeVisible();
});

test("a headline too long for a phone: one screen with the warning, the changes and one publish button", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["highlights"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, hero(page), touch, LONG);
  await publish(page, touch);
  const before = sheet(page, BEFORE);
  await expect(warning(page, "fit")).toContainText(/This headline runs to \d+ lines on a phone\. Shorter reads better\./);
  await expect(warning(page, "fit")).toContainText("Headline \u201cSlow bread, honest prices");
  await expect(before.getByText(/Measured at/)).toHaveCount(0);
  await axeClean(page);

  // One screen: the warnings, then the changes, then one publish button beside Keep editing.
  await expect(before.getByRole("heading", { name: "Your changes" })).toBeVisible();
  await expect(before.getByRole("list", { name: "What will change" })).toContainText("Headline: Slow bread");
  await expect(before.locator(".lfoot").getByRole("button")).toHaveText(["Publish anyway", "See it as visitors will", "Keep editing"]);
  // Two presses in all: the bar's Publish, then Publish anyway.
  await activate(page, before.getByRole("button", { name: "Publish anyway" }), touch);
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await expect(bar(page).getByText(GOING)).toBeVisible();
});

test("Show me, then Back to the list: the same screen, at the same row; it goes at the next tap elsewhere", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await openOwnerDemo(page, browserName, ["highlights"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, hero(page), touch, LONG);
  await save(rig, "/blocks/1/content/heading", "WHAT WE BAKE EVERY DAY");
  await publish(page, touch);
  await expect(sheet(page, BEFORE)).toBeVisible();
  let asks = 0;
  page.on("request", (r) => { if (new URL(r.url()).pathname === "/owner/edit/looks") asks += 1; });
  await activate(page, warning(page, "caps").getByRole("button", { name: /^Show me: Headline/ }), touch);
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await expect(page.locator('[data-block="highlights"] [data-hl-found]')).toHaveCount(1);
  const back = bar(page).getByRole("button", { name: "Back to the list" });
  await expect(back).toBeVisible();
  await axeClean(page);
  await activate(page, back, touch);
  await expect(warning(page, "caps").getByRole("button", { name: /^Show me/ })).toBeFocused();
  expect(asks).toBe(0);
  await activate(page, warning(page, "fit").getByRole("button", { name: /^Show me/ }), touch);
  await expect(hero(page)).toHaveAttribute("data-hl-found", "");
  await expect(back).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(back).toHaveCount(0);
});

test("a short headline is quiet; one very long word that runs past the phone's edge is not", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["highlights"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, hero(page), touch, "Bread");
  await publish(page, touch);
  await expect(sheet(page, READY).locator(".lgood")).toBeVisible();
  await page.keyboard.press("Escape");
  // Without the site's own word breaking, a long word stands past its box: the frame says so.
  await page.addStyleTag({ content: '[data-block="hero"] *{overflow-wrap:normal!important;word-break:normal!important;hyphens:none!important}' });
  await changeWords(page, hero(page), touch, "Sauerteigbrotbackstubenmeisterinnen");
  await publish(page, touch);
  await expect(warning(page, "fit")).toContainText("This headline's words don't fit on a phone.");
});

test("a browser that will not make the frames: measured at this screen's width, said so, and never in the way", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.addInitScript(() => { Object.defineProperty(HTMLIFrameElement.prototype, "srcdoc", { set() {}, get() { return ""; } }); });
  await openOwnerDemo(page, browserName, ["highlights"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, hero(page), touch, LONG);
  await publish(page, touch);
  const next = page.getByRole("dialog", { name: touch ? BEFORE : /^(Before you publish|Ready to publish)$/ });
  await expect(next.getByText("Measured at this screen's width only.")).toBeVisible({ timeout: 15_000 });
  await expect(next.getByRole("button", { name: /^Publish/ })).toBeVisible();
});

test("all capitals: Use normal capitals is one tap and one step of Undo, then all is quiet", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, headline(page), touch, "WARM BREAD EVERY DAY");
  await publish(page, touch);
  await expect(warning(page, "caps")).toContainText("This is all capitals. It reads as shouting.");
  await axeClean(page);
  await activate(page, warning(page, "caps").getByRole("button", { name: /^Use normal capitals/ }), touch);
  const ready = sheet(page, READY);
  await expect(ready.locator(".lgood")).toBeVisible();
  await expect(ready.getByRole("list", { name: "What will change" })).toContainText("Warm bread every day");
  await page.keyboard.press("Escape");
  await expect(headline(page)).toHaveText("Warm bread every day");
  await activate(page, bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect(headline(page)).toHaveText("WARM BREAD EVERY DAY");
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
});

test("an outside link that does not answer: the address, and Fix the link opens where it goes", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await openOwnerDemo(page, browserName, ["closing-cta"]);
  const asked = dead(rig, { "https://links.example.org/menu": 404 });
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, hero(page), touch, "Fresh bread daily");
  await save(rig, "/blocks/1/content/action/href", "https://links.example.org/menu");
  await publish(page, touch);
  await expect(warning(page, "link")).toContainText("This button's address doesn't answer: links.example.org/menu");
  expect(asked).toEqual(["https://links.example.org/menu"]);
  await activate(page, warning(page, "link").getByRole("button", { name: /^Fix the link/ }), touch);
  const goes = sheet(page, "Change where it goes");
  await expect(goes.getByLabel("Web address")).toHaveValue("https://links.example.org/menu");
  await goes.getByLabel("Web address").fill("https://links.example.org/bread");
  await activate(page, goes.getByRole("button", { name: "Use this address" }), touch);
  await expect(goes).toBeHidden();
  await publish(page, touch);
  await expect(sheet(page, READY).locator(".lgood")).toBeVisible();
  expect(asked[asked.length - 1]).toBe("https://links.example.org/bread");
});

test("example words left in a new part, worst first and at most eight; a new photo with the old description", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  // The page's file has a placeholder for its headline: the editor lets one stay, never a new one.
  const rig = await openOwnerDemo(page, browserName, ["photo-text"], { fileBlocks: (blocks) => blocks.map((b, i) => (i === 0 ? { ...b, content: { ...b.content, title: "[[Hero headline]]" } } : b)) });
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  const photo = page.locator('[data-block="photo-text"] [data-hl-f="/image"]').first();
  const dlg = await openThing(page, photo, touch, "Photo");
  await openChooser(page, dlg, touch, { name: "shop.jpg", mimeType: "image/jpeg", buffer: Buffer.from(JPEG) });
  await expect(dlg.getByText("Does the description still fit?")).toBeVisible();
  await page.keyboard.press("Escape");
  await publish(page, touch);
  await expect(warning(page, "alt")).toContainText("New photo, old description. Still right?");
  await axeClean(page);
  await activate(page, warning(page, "alt").getByRole("button", { name: /^Change the description/ }), touch);
  await expect(sheet(page, "Describe it").getByLabel("Describe the photo")).toBeFocused();
  await page.keyboard.press("Escape");

  // A new price list comes with example prices of nothing.
  const added = await inside(rig).t.editor.layoutSave(owner, { page: "/edit-demo", action: "add", after: "0", type: "price-list", variant: "list" });
  expect(added.isError, added.text).toBeUndefined();
  await save(rig, "/blocks/0/content/title", "Bread from [[Hero headline]]");
  await publish(page, touch);
  const before = sheet(page, BEFORE);
  await expect(before.getByText("This price is still the example's. Type the real one.").first()).toBeVisible();
  await expect(before.getByText("This still says [[Hero headline]].")).toBeVisible();
  const kinds = await before.locator("[data-warn]").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-warn")!));
  const rank = ["fit", "link", "placeholder", "example", "zero-price", "caps", "alt"];
  expect(kinds.length).toBeLessThanOrEqual(8);
  expect(kinds).toEqual([...kinds].sort((a, b) => rank.indexOf(a) - rank.indexOf(b)));
  // A price has no fix but the owner's own: Show me goes to it.
  await expect(warning(page, "zero-price").first().getByRole("button")).toHaveCount(1);
  await activate(page, warning(page, "zero-price").first().getByRole("button", { name: /^Show me/ }), touch);
  await expect(page.locator('[data-block="price-list"] [data-hl-found]')).toHaveCount(1);
});

test("a change on another page is measured from that page, and shown there", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await page.goto(OTHER_PAGE.path);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  // As long as that page's headline holds: cut back to a whole word.
  const shout = "SLOW BREAD HONEST PRICES STRONG COFFEE AND SOMEWHERE WARM TO SIT ON MARKET DAYS";
  const max = OTHER_PAGE.text.max ?? shout.length;
  await changeWords(page, page.locator(OTHER_PAGE.text.selector).first(), touch, shout.length <= max ? shout : shout.slice(0, shout.lastIndexOf(" ", max)));
  await page.goto("/");
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  await publish(page, touch);
  await expect(warning(page, "caps")).toBeVisible();
  await expect(warning(page, "fit")).toContainText(/runs to \d+ lines on a phone/);
  await activate(page, warning(page, "caps").getByRole("button", { name: /^Show me/ }), touch);
  await expect(page).toHaveURL(otherPageUrl());
  await expect(page.locator(OTHER_PAGE.text.selector).first()).toHaveAttribute("data-hl-found", "");
});

test("the check can be skipped or closed, a hard stop still says its own sentence, and Undo last change shows the same review", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, headline(page), touch, "Fresh bread daily");
  let hold = true;
  await page.route("**/owner/edit/looks", async (route) => { if (hold) return; await route.fallback(); });
  await publish(page, touch);
  await activate(page, sheet(page, CHECKING).getByRole("button", { name: "Skip the check" }), touch);
  await expect(sheet(page, READY)).toBeVisible();
  await expect(sheet(page, READY).getByText("Looks good.")).toHaveCount(0);
  await expect(sheet(page, READY).getByText("You skipped the check.", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bar(page).getByRole("button", { name: "Publish" })).toBeFocused();
  // Closed while it is checking: nothing opens later by itself.
  await publish(page, touch);
  await expect(sheet(page, CHECKING)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  hold = false;
  await page.route("**/owner/edit/review", (route) => route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ ok: false, message: "This line can't be empty.", problems: ["This line can't be empty."] }) }));
  await publish(page, touch);
  await expect(bar(page).getByText("This line can't be empty.")).toBeVisible();
  await expect(page.locator("dialog.sheet")).toBeHidden();
});

test("going live ends in It's live.", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await ownerSession(page, context, browserName);
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, headline(page), touch, "Fresh bread daily");
  const ready = await toReview(page, touch);
  await page.clock.install();
  await activate(page, ready.getByRole("button", { name: "Publish" }), touch);
  await expect(bar(page).getByText(GOING)).toBeVisible();
  rig.t.github.merge(1);
  await page.clock.fastForward(16_000);
  rig.t.assets.commit = rig.t.github.pulls[0].mergeCommitSha;
  await page.clock.fastForward(16_000);
  await expect(bar(page).getByText("It's live.")).toBeVisible();
  await fromChanges(page, "Undo last change", touch);
  await expect(sheet(page, READY).getByText("This takes back your last published change.")).toBeVisible();
});

test("a phone number that is not one is refused where it is typed", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  const view = await openThing(page, page.locator('footer [data-hl-f="/phone"]'), touch, "Phone, email and address");
  await view.getByLabel("Phone", { exact: true }).fill("call us");
  await press(view.getByRole("button", { name: "Save", exact: true }), touch);
  await expect(view.getByText("That doesn't look like a phone number. Use numbers, like 555 0142.").filter({ visible: true }).first()).toBeVisible();
  await expect(view.getByRole("button", { name: /save it/i })).toHaveCount(0);
  await expect(view.getByText("Saved, not published.")).toHaveCount(0);
});

test("Shorten it for me uses an ask and says so; the version picked is one step of Undo", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["highlights"], { ai: {} });
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, hero(page), touch, LONG);
  await page.route("**/owner/edit/ask/suggest", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, outcome: "options", options: ["Slow bread and strong coffee", "Bread, coffee and a warm seat"], message: "" }) }));
  await publish(page, touch);
  const fit = warning(page, "fit");
  await expect(fit.getByText(/^This uses 1 of your asks\. \d+ left this month\.$/)).toBeVisible();
  await activate(page, fit.getByRole("button", { name: /^Shorten it for me/ }), touch);
  // Refused, or with no connection: the cursor stays on this warning, on a button that shows.
  await page.route("**/owner/edit/draft", (route) => route.abort());
  await activate(page, fit.getByRole("button", { name: "Slow bread and strong coffee" }), touch);
  await expect(sheet(page).getByRole("alert").filter({ hasText: "Couldn't reach the site." })).toBeVisible();
  await expect(fit.getByRole("button", { name: /^Shorten it for me/ })).toBeFocused();
  await page.unroute("**/owner/edit/draft");
  await activate(page, fit.getByRole("button", { name: /^Shorten it for me/ }), touch);
  await activate(page, fit.getByRole("button", { name: "Slow bread and strong coffee" }), touch);
  await expect(sheet(page, READY).locator(".lgood")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(hero(page)).toHaveText("Slow bread and strong coffee");
  await activate(page, bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect(hero(page)).toHaveText(LONG);
});

test("closing after Skip the check cancels the review: nothing opens by itself", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, headline(page), touch, "Fresh bread daily");
  let go = (): void => {};
  const held = new Promise<void>((resolve) => { go = resolve; });
  await page.route("**/owner/edit/review", async (route) => { await held; await route.fallback(); });
  const asked = page.waitForRequest("**/owner/edit/review");
  await publish(page, touch);
  await activate(page, sheet(page, CHECKING).getByRole("button", { name: "Skip the check" }), touch);
  await asked;
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  const answered = page.waitForResponse("**/owner/edit/review");
  go();
  await answered;
  await page.waitForTimeout(500);
  await expect(page.locator("dialog.sheet")).toBeHidden();
});

test("while a fix is saved and looked at again, nothing else can be pressed; then the title and the button change in place", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await openOwnerDemo(page, browserName, ["highlights"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, hero(page), touch, "WARM BREAD EVERY DAY");
  await save(rig, "/blocks/1/content/heading", "WHAT WE BAKE EVERY DAY");
  await publish(page, touch);
  const before = sheet(page, BEFORE);
  await expect(before.locator("[data-warn]")).toHaveCount(2);
  await expect.poll(() => aloud(page)).toBe("2 things to look at before you publish");
  // Each warning is an item of a list, and its buttons are named for the thing and described by its sentence.
  await expect(before.getByRole("list", { name: "Things to look at" }).getByRole("listitem")).toHaveCount(2);
  await expect(warning(page, "caps").first().getByRole("button", { name: "Show me: Headline \u201cWARM BREAD EVERY DAY\u201d" })).toHaveAccessibleDescription("This is all capitals. It reads as shouting.");
  let go = (): void => {};
  let held = new Promise<void>((resolve) => { go = resolve; });
  await page.route("**/owner/edit/looks", async (route) => { await held; await route.fallback(); });
  await activate(page, warning(page, "caps").first().getByRole("button", { name: /^Use normal capitals/ }), touch);
  await expect(warning(page, "caps").first().getByText("Checking\u2026")).toBeVisible();
  await expect.poll(() => aloud(page)).toBe("Checking\u2026");
  const anyway = before.getByRole("button", { name: "Publish anyway" });
  await expect(anyway).toHaveAttribute("aria-disabled", "true");
  await expect(warning(page, "caps").last().getByRole("button", { name: /^Use normal capitals/ })).toHaveAttribute("aria-disabled", "true");
  let published = 0;
  page.on("request", (r) => { if (new URL(r.url()).pathname === "/owner/edit/publish") published += 1; });
  await anyway.click({ force: true });
  go();
  await expect(before.locator("[data-warn]")).toHaveCount(1);
  await expect.poll(() => aloud(page)).toBe("1 left");
  expect(published).toBe(0);
  held = Promise.resolve();
  await activate(page, warning(page, "caps").getByRole("button", { name: /^Use normal capitals/ }), touch);
  const ready = sheet(page, READY);
  await expect(ready.locator(".lgood")).toBeVisible();
  await expect.poll(() => aloud(page)).toBe("Looks good.");
  await expect(ready.locator(".lfoot").getByRole("button")).toHaveText(["Publish", "See it as visitors will"]);
  await expect(ready.getByRole("list", { name: "What will change" })).toContainText("What we bake every day");
  await activate(page, ready.getByRole("button", { name: "Publish" }), touch);
  await expect(bar(page).getByText(GOING)).toBeVisible();
});

test("words that could not be measured from this page: no Looks good, and one line that says so", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await ownerSession(page, context, browserName, undefined, { assets });
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, headline(page), touch, "Fresh bread daily");
  const added = await inside(rig).t.editor.layoutSave(owner, { page: OTHER_PAGE.path, action: "add", after: "0", type: "highlights", variant: "two-column" });
  expect(added.isError, added.text).toBeUndefined();
  await publish(page, touch);
  // (The new part's example words are a warning of their own.)
  const ready = sheet(page, BEFORE);
  await expect(ready.getByText("Some changes could not be checked from this page. You can still publish.", { exact: true })).toBeVisible();
  await expect(ready.getByText("Looks good.")).toHaveCount(0);
});

test("nothing found, but not everything could be checked: the line is read out, and the keyboard is on Publish", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, headline(page), touch, "Fresh bread daily");
  // The Worker's part of the check never answers.
  await page.route("**/owner/edit/looks", (route) => route.abort());
  await publish(page, touch);
  const ready = sheet(page, READY);
  await expect(ready.locator("p.help").getByText(PART, { exact: true })).toBeVisible();
  await expect.poll(() => aloud(page)).toBe(PART);
  await expect(ready.getByRole("button", { name: "Publish" })).toBeFocused();
});

test("an eleventh outside link is asked in the next look, never taken as answering", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  // Four small pages with three buttons each: eleven of them get an outside address, inside one publish's five pages.
  const example = (type: string): Record<string, unknown> => registry.find((d) => d.type === type)!.example as Record<string, unknown>;
  const names = ["one", "two", "three", "four"];
  const files = Object.fromEntries(names.map((name) => [`src/content/pages/links-${name}.json`, `${JSON.stringify({ path: `/links-${name}`, title: `Links page ${name}`, description: `A page with three buttons for the test of the outside links, number ${name}.`, status: "live", blocks: [{ type: "hero", content: { title: `Links ${name}`, action: { label: "Order bread today", href: "/contact" } } }, { type: "hiring", content: example("hiring") }, { type: "closing-cta", content: example("closing-cta") }] }, null, 2)}\n`]));
  const rig = await ownerSession(page, context, browserName, { ...pageFiles(), ...files });
  await page.goto("/");
  // Whichever address is the eleventh in the first request is the dead one.
  const gone: Record<string, number> = {};
  const asked = dead(rig, gone);
  let last = "";
  page.on("request", (r) => {
    if (new URL(r.url()).pathname !== "/owner/edit/looks" || last !== "") return;
    last = (r.postDataJSON() as { links: string[] }).links[10];
    gone[last] = 404;
  });
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, headline(page), touch, "WARM BREAD EVERY DAY");
  for (let n = 0; n < 11; n += 1) await save(rig, `/blocks/${n % 3}/content/action/href`, `https://links.example.org/${n + 1}`, `/links-${names[Math.floor(n / 3)]}`);
  await publish(page, touch);
  await expect(warning(page, "caps")).toBeVisible();
  await expect(warning(page, "link")).toHaveCount(0);
  await expect(sheet(page, BEFORE).getByText("Some changes could not be checked from this page. You can still publish.")).toBeVisible();
  await activate(page, warning(page, "caps").getByRole("button", { name: /^Use normal capitals/ }), touch);
  await expect(warning(page, "link")).toContainText(new URL(last).host + new URL(last).pathname);
  expect(asked[asked.length - 1]).toBe(last);
});

test("a font picked in Style is the one the words are measured in", async ({ page, context, browserName }, testInfo) => {
  test.skip(SITE.fixedBrand, "this site's fonts are set by Huston Logic");
  const touch = isTouch(testInfo);
  // Each measuring frame says, as it goes, which fonts it held and what its headline was drawn in.
  await page.addInitScript(() => {
    const seen: { fonts: string[]; family: string }[] = [];
    (window as unknown as { hlSeen: typeof seen }).hlSeen = seen;
    const remove = Element.prototype.remove;
    Element.prototype.remove = function (this: Element) {
      if (this instanceof HTMLIFrameElement && this.contentDocument) {
        const node = this.contentDocument.querySelector("[data-hl-m]");
        seen.push({ fonts: Array.from(this.contentDocument.fonts).filter((f) => f.status === "loaded").map((f) => f.family.replace(/["']/g, "")), family: node ? this.contentWindow!.getComputedStyle(node).fontFamily : "" });
      }
      remove.call(this);
    };
  });
  await ownerSession(page, context, browserName);
  await page.goto(OTHER_PAGE.path);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, page.locator(OTHER_PAGE.text.selector).first(), touch, "Fresh bread, over there");
  await page.goto("/");
  await expect(bar(page).getByText("1 change", { exact: true })).toBeVisible();
  await changeWords(page, headline(page), touch, "Fresh bread daily");
  await openMore(page, headline(page), touch);
  const style = await openScreen(page, sheet(page), "Style", touch);
  await activate(page, style.getByRole("button", { name: /^Headings: / }), touch);
  await sheet(page).locator('.sbody button[aria-pressed="false"]').first().click();
  await expect(bar(page).getByText("3 changes", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await publish(page, touch);
  await expect(page.getByRole("dialog", { name: /^(Before you publish|Ready to publish)$/ })).toBeVisible({ timeout: 15_000 });
  const seen = await page.evaluate(() => (window as unknown as { hlSeen: { fonts: string[]; family: string }[] }).hlSeen);
  expect(seen.length).toBe(4);
  for (const frame of seen) {
    const drawn = /"(HL Edit [^"]+)"/.exec(frame.family)?.[1];
    expect(drawn, frame.family).toBeDefined();
    expect(frame.fonts).toContain(drawn);
  }
});

test("on a small phone, what holds focus is never under the publish button, and a fix keeps its place", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.setViewportSize({ width: 320, height: 700 });
  const rig = await openOwnerDemo(page, browserName, ["highlights"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, hero(page), touch, LONG);
  const added = await inside(rig).t.editor.layoutSave(owner, { page: "/edit-demo", action: "add", after: "0", type: "price-list", variant: "list" });
  expect(added.isError, added.text).toBeUndefined();
  await save(rig, "/blocks/1/content/heading", "WHAT WE BAKE EVERY DAY");
  await save(rig, "/blocks/1/content/items/0/title", "RYE BREAD EVERY DAY");
  await publish(page, touch);
  await expect(sheet(page, BEFORE)).toBeVisible();
  const clear = (): Promise<string> => page.evaluate(() => {
    const root = document.getElementById("hl-edit-host")!.shadowRoot!;
    const on = root.activeElement!;
    const body = root.querySelector(".sbody")!.getBoundingClientRect();
    const foot = root.querySelector(".lfoot")!;
    const r = on.getBoundingClientRect();
    return foot.contains(on) || (r.top >= body.top - 1 && r.bottom <= foot.getBoundingClientRect().top + 1) ? "" : `${on.textContent} ${r.top} to ${r.bottom}`;
  });
  for (let i = 0; i < 12; i += 1) {
    expect(await clear()).toBe("");
    await page.keyboard.press("Tab");
  }
  await activate(page, warning(page, "caps").last().getByRole("button", { name: /^Use normal capitals/ }), touch);
  await expect(warning(page, "caps")).toHaveCount(1);
  expect(await clear()).toBe("");
  // The fold's sign is drawn, not read out.
  expect(await sheet(page).locator(".lfold summary").evaluate((n) => getComputedStyle(n, "::before").content)).toMatch(/\/ ""$/);
});

test("the first change of a session: Publish says what it does, until the next tap, and never again once published", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  const label = page.getByText("Publish puts it on your site", { exact: true });
  await expect(label).toHaveCount(0);
  await changeWords(page, headline(page), touch, "Fresh bread daily");
  await expect(label).toBeVisible();
  const go = bar(page).getByRole("button", { name: "Publish" });
  await expect(go).toHaveAccessibleDescription("Publish puts it on your site");
  // Read once, with the button: the label itself is hidden from a screen reader, takes no taps and covers neither the button nor the edge.
  await expect(label).toHaveAttribute("aria-hidden", "true");
  await expect(label).toHaveCSS("pointer-events", "none");
  const [l, b] = [(await label.boundingBox())!, (await go.boundingBox())!];
  expect(l.y + l.height).toBeLessThanOrEqual(b.y);
  expect(l.x).toBeGreaterThanOrEqual(0);
  expect(l.x + l.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await axeClean(page);
  await page.mouse.click(5, 5);
  await expect(label).toHaveCount(0);
  await page.keyboard.press("Escape");
  await changeWords(page, headline(page), touch, "Fresh bread every day");
  await expect(bar(page).getByText("Saved. It goes on your site when you tap Publish.")).toBeVisible();
  await expect(label).toHaveCount(0);
  const ready = await toReview(page, touch);
  await activate(page, ready.getByRole("button", { name: "Publish" }), touch);
  await expect(bar(page).getByText(GOING)).toBeVisible();
  // A new session on the same phone: this owner has published, so it does not come back.
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await expect(bar(page)).toBeVisible();
  await changeWords(page, headline(page), touch, "Fresh bread at seven");
  await expect(bar(page).getByText("Saved. It goes on your site when you tap Publish.")).toBeVisible();
  await expect(label).toHaveCount(0);
});

test("what was saved together is one row with its parts under it, as in Your changes", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, headline(page), touch, "Fresh bread daily");
  // A day off that also says so at the top of the site: one save, one row.
  const kept = await page.evaluate(async () => {
    const { today } = (await (await fetch("/owner/edit/state?path=%2F")).json()) as { today: string };
    const day = new Date(Date.parse(`${today}T12:00:00Z`) + 5 * 86_400_000).toISOString().slice(0, 10);
    const response = await fetch("/owner/edit/closure", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ entry: { from: day, to: day, closed: true }, announce: true }) });
    return response.status;
  });
  expect(kept).toBe(200);
  await page.reload();
  await activate(page, bar(page).getByRole("button", { name: /^\d+ changes$/ }), touch);
  const rows = (list: Locator): Promise<string[]> => list.locator(".ctext").evaluateAll((nodes) => nodes.map((n) => [...n.children].map((c) => c.textContent).join(" | ")));
  const changes = sheet(page, "Your changes");
  await expect(changes.locator(".cpart")).not.toHaveCount(0);
  const there = await rows(changes);
  await page.keyboard.press("Escape");
  const ready = await toReview(page, touch);
  expect(await rows(ready.getByRole("list", { name: "What will change" }))).toEqual(there);
});

test("a new part's example words are one row, just under a placeholder; Show me goes to the first; it never blocks", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await openOwnerDemo(page, browserName, ["highlights"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, hero(page), touch, "Fresh bread daily");
  // The live section has the same example's words: they are never compared.
  await publish(page, touch);
  await expect(sheet(page, READY).locator(".lgood")).toBeVisible();
  await page.keyboard.press("Escape");
  const added = await inside(rig).t.editor.layoutSave(owner, { page: "/edit-demo", action: "add", after: "0", type: "faq", variant: "default" });
  expect(added.isError, added.text).toBeUndefined();
  await publish(page, touch);
  const row = warning(page, "example");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("This new part still has 5 lines of example words.");
  await expect(row.getByRole("button")).toHaveCount(1);
  await axeClean(page);
  await activate(page, row.getByRole("button", { name: /^Show me: Headline/ }), touch);
  await expect(page.locator('[data-block="faq"] [data-hl-f="/heading"]')).toHaveAttribute("data-hl-found", "");
  const next = await toReview(page, touch);
  await activate(page, next.getByRole("button", { name: "Publish anyway" }), touch);
  await expect(bar(page).getByText(GOING)).toBeVisible();
});

test("the editor's own Add buttons and dots are in no measuring frame, and gone while a change goes live", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.addInitScript(() => {
    const seen: number[] = [];
    (window as unknown as { hlFur: number[] }).hlFur = seen;
    const remove = Element.prototype.remove;
    Element.prototype.remove = function (this: Element) {
      if (this instanceof HTMLIFrameElement && this.contentDocument) seen.push(this.contentDocument.querySelectorAll("[data-hl-strip],#hl-edit-host").length);
      remove.call(this);
    };
  });
  await openOwnerDemo(page, browserName, ["highlights"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  const furniture = page.locator("[data-hl-strip]").filter({ visible: true });
  await expect(furniture).not.toHaveCount(0);
  await changeWords(page, hero(page), touch, "Fresh bread daily");
  const ready = await toReview(page, touch);
  expect(await page.evaluate(() => (window as unknown as { hlFur: number[] }).hlFur)).toEqual([0, 0]);
  await activate(page, ready.getByRole("button", { name: "Publish" }), touch);
  await expect(bar(page).getByText(GOING)).toBeVisible();
  await expect(furniture).toHaveCount(0);
});

test("a first save inside a sheet: the label on Publish shows once the sheet is closed", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  const label = page.getByText("Publish puts it on your site", { exact: true });
  const view = await openThing(page, page.locator('footer [data-hl-f="/phone"]'), touch, "Phone, email and address");
  await view.getByLabel("Phone", { exact: true }).fill("555 0188");
  await press(view.getByRole("button", { name: "Save", exact: true }), touch);
  await expect(view.locator(".savebar").getByText("Saved, not published.", { exact: true })).toBeVisible();
  await expect(label).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await expect(label).toBeVisible();
  await expect(bar(page).getByRole("button", { name: "Publish" })).toHaveAccessibleDescription("Publish puts it on your site");
});

test("a warning about a business detail this page does not show opens the screen that holds it", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const rig = await ownerSession(page, context, browserName);
  await page.goto("/");
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, headline(page), touch, "Fresh bread daily");
  await page.evaluate(() => document.querySelectorAll('[data-hl-doc="settings:business"] [data-hl-f^="/address"]').forEach((n) => n.remove()));
  await save(rig, "/address", ["12 HIGH STREET WEST"], "settings:business");
  await publish(page, touch);
  await activate(page, warning(page, "caps").getByRole("button", { name: /^Show me: / }), touch);
  await expect(sheet(page, "Phone, email and address").getByLabel("Address line 1")).toHaveValue("12 HIGH STREET WEST");
});
