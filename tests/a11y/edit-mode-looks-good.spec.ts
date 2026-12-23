import { expect, test, type Frame, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, changeWords as typeWords, fromChanges, headline, isTouch, JPEG, openChooser, openOwnerDemo, openThing, OTHER_PAGE, otherPageUrl, ownerSession, press, READY, sheet, startWords, toReview, type OwnerRig } from "./edit-sheet-support";

// Edit mode build 12, "Pristine by construction": Publish first checks how the changes look. The page's own HTML is measured in two
// hidden frames under the site's real headers, the Worker looks at the words and the outside links, and what is worth a line stands on
// one screen before the review. Nothing it says ever blocks.

const LONG = "Slow bread, honest prices, strong coffee and somewhere warm to sit down on market days";
const CHECKING = "Checking how it looks\u2026";
const BEFORE = "Before you publish";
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
  await expect(ready.getByText("Looks good.", { exact: true })).toBeVisible();
  await expect(ready.getByText("It takes about five minutes. You can close this.")).toBeVisible();
  await expect(ready.getByText(/Measured at/)).toHaveCount(0);
  await expect(ready.getByRole("list", { name: "What will change" })).toContainText("Headline: Fresh bread daily");
  await expect(ready.locator(".lfoot").getByRole("button")).toHaveText(["Publish"]);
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

test("a headline too long for a phone: measured at both widths in frames that run nothing and ask the owner's routes for nothing", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["highlights"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, hero(page), touch, LONG);
  const inFrames: { url: string; type: string }[] = [];
  const frames: Frame[] = [];
  const said: string[] = [];
  page.on("console", (message) => { if (/script|refused|blocked/i.test(message.text())) said.push(message.text()); });
  page.on("frameattached", (frame) => frames.push(frame));
  page.on("request", (request) => { if (request.frame() !== page.mainFrame()) inFrames.push({ url: request.url(), type: request.resourceType() }); });
  await publish(page, touch);
  const before = sheet(page, BEFORE);
  await expect(warning(page, "fit")).toContainText(/This headline runs to \d+ lines on a phone\. Shorter reads better\./);
  await expect(warning(page, "fit")).toContainText("Headline \u201cSlow bread, honest prices");
  await expect(before.getByText(/Measured at/)).toHaveCount(0);
  expect(frames.length).toBe(2);
  expect(inFrames.filter((r) => new URL(r.url).pathname.startsWith("/owner/") || new URL(r.url).origin !== new URL(page.url()).origin)).toEqual([]);
  expect(inFrames.filter((r) => !["stylesheet", "font", "image"].includes(r.type))).toEqual([]);
  expect(said).toEqual([]);
  // They leave nothing behind.
  await expect.poll(() => page.frames().length).toBe(1);
  await axeClean(page);

  // Show me closes the screen and outlines the words; Publish anyway is always there.
  await activate(page, warning(page, "fit").getByRole("button", { name: /^Show me: Headline/ }), touch);
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await expect(hero(page)).toHaveAttribute("data-hl-found", "");
  await publish(page, touch);
  await activate(page, sheet(page, BEFORE).getByRole("button", { name: "Publish anyway" }), touch);
  await expect(sheet(page, READY).getByText("Looks good.")).toHaveCount(0);
  await activate(page, sheet(page, READY).getByRole("button", { name: "Publish" }), touch);
  await expect(bar(page).getByText(GOING)).toBeVisible();
});

test("a short headline is quiet; one very long word that runs past the phone's edge is not", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["highlights"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, hero(page), touch, "Bread");
  await publish(page, touch);
  await expect(sheet(page, READY).getByText("Looks good.", { exact: true })).toBeVisible();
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
  await expect(ready.getByText("Looks good.", { exact: true })).toBeVisible();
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
  await expect(sheet(page, READY).getByText("Looks good.", { exact: true })).toBeVisible();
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
  const rank = ["fit", "link", "placeholder", "zero-price", "caps", "alt"];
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
  await changeWords(page, page.locator(OTHER_PAGE.text.selector).first(), touch, "SLOW BREAD HONEST PRICES STRONG COFFEE AND SOMEWHERE WARM TO SIT ON MARKET DAYS");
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
  const phone = page.locator('footer [data-hl-f="/phone"]');
  const box = await startWords(page, phone, touch);
  await box.press("Control+A");
  await page.keyboard.type("call us");
  await page.keyboard.press("Enter");
  await expect(page.getByText("That doesn't look like a phone number. Use numbers, like 555 0142.").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /save it/i })).toHaveCount(0);
  await press(page.getByRole("button", { name: "Cancel" }), touch);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
});

test("Shorten it for me uses an ask and says so; the version picked is one step of Undo", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["highlights"], { ai: {} });
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await changeWords(page, hero(page), touch, LONG);
  await page.route("**/owner/edit/ask/suggest", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, outcome: "options", options: ["Slow bread and strong coffee", "Bread, coffee and a warm seat"], message: "" }) }));
  await publish(page, touch);
  const fit = warning(page, "fit");
  await expect(fit.getByText("uses 1 ask")).toBeVisible();
  await activate(page, fit.getByRole("button", { name: /^Shorten it for me/ }), touch);
  await activate(page, fit.getByRole("button", { name: "Slow bread and strong coffee" }), touch);
  await expect(sheet(page, READY).getByText("Looks good.", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(hero(page)).toHaveText("Slow bread and strong coffee");
  await activate(page, bar(page).getByRole("button", { name: /^Undo/ }), touch);
  await expect(hero(page)).toHaveText(LONG);
});
