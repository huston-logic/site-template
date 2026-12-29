// Format (Edit mode build 13, design section 7), in the demo: the row a heading, a line and a long text show, the row beside words
// picked with a mouse, the shortcuts, a link to a page, a list, and that a tap edit asks nothing. The sample page holds the fields; the link
// is tried on a demo page made here, to whichever page the site has first, so nothing here depends on a site's own pages.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { HAS_SECOND_VOICE } from "../../src/brand/second-voice";
import { activate, axeClean, expectNoWrites, isTouch, openTryDemo, press, sheet, watch } from "./edit-sheet-support";
import { openSample } from "./taps/driver";

const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode demo" });
const toolbar = (page: Page, touch: boolean): Locator => (touch ? page.getByRole("dialog") : page.getByRole("region", { name: "Edit text" }));
const row = (page: Page): Locator => page.getByRole("group", { name: "Format" });
const shot = process.env.HL_SHOTS;

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

/** Starts typing in a field of a block: the marked element itself is what is typed in with a mouse, the card with a finger. */
async function startWords(page: Page, field: Locator, touch: boolean): Promise<Locator> {
  await field.scrollIntoViewIfNeeded();
  await press(field, touch);
  const editor = touch ? page.getByRole("dialog").getByRole("textbox").first() : page.locator("[data-hl-editing][contenteditable]");
  await expect(editor).toBeFocused();
  return editor;
}
const heading = (page: Page): Locator => page.locator('[data-block="hero"] [data-hl-f="/title"]');
const line = (page: Page): Locator => page.locator('[data-block="hero"] [data-hl-f="/eyebrow"]');
const paragraph = (page: Page): Locator => page.locator('[data-block="photo-text"] [data-hl-f="/paragraphs/0/text"]').first();

/** Selects the whole of one word in a typing box, by its place in the box's text. */
async function pick(editor: Locator, word: string): Promise<void> {
  await editor.evaluate((node, wanted) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const at = (walker.currentNode.nodeValue ?? "").indexOf(wanted);
      if (at < 0) continue;
      window.getSelection()!.setBaseAndExtent(walker.currentNode, at, walker.currentNode, at + wanted.length);
      return;
    }
    throw new Error(`no word ${wanted}`);
  }, word);
}

async function openRow(page: Page, touch: boolean): Promise<Locator> {
  await press(toolbar(page, touch).getByRole("button", { name: "Format", exact: true }), touch);
  return row(page);
}

async function finish(page: Page, touch: boolean): Promise<void> {
  await press(toolbar(page, touch).getByRole("button", { name: "Done" }), touch);
  await expect(page.locator("[data-hl-editing]")).toHaveCount(0);
}

test("Format offers only what each field allows: a heading, a line and a long text", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openSample(page, browserName);
  for (const [name, field, buttons] of [
    // A site with one typeface has no accent words, and one mark alone needs no row: it is in the toolbar itself.
    ["heading", heading(page), HAS_SECOND_VOICE ? ["Bold", "Accent"] : ["Bold"]],
    ["line", line(page), ["Bold", "Italic"]],
    ["paragraph", paragraph(page), ["Bold", "Italic", "Link", "List", "New line"]],
  ] as const) {
    await startWords(page, field, touch);
    const alone = buttons.length === 1;
    await expect(toolbar(page, touch).getByRole("button", { name: "Bold", exact: true })).toHaveCount(alone ? 1 : 0);
    await expect(toolbar(page, touch).getByRole("button", { name: "Format", exact: true })).toHaveCount(alone ? 0 : 1);
    const open = alone ? toolbar(page, touch) : await openRow(page, touch);
    if (!alone) await expect(open.getByRole("button")).toHaveText([...buttons]);
    for (const button of await open.getByRole("button").all()) expect((await button.boundingBox())!.height, await button.innerText()).toBeGreaterThanOrEqual(44);
    await axeClean(page);
    if (shot && touch) await page.screenshot({ path: `${shot}/row-390-${name}.png` });
    await press(toolbar(page, touch).getByRole("button", { name: "Cancel" }), touch);
    await expect(page.locator("[data-hl-editing]")).toHaveCount(0);
  }
  expectNoWrites(seen);
});

test("bold and accent are drawn as they are typed, say their state, and are kept", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openSample(page, browserName);
  const editor = await startWords(page, heading(page), touch);
  await editor.press("ControlOrMeta+a");
  await page.keyboard.type("Good bread daily");
  const open = HAS_SECOND_VOICE ? await openRow(page, touch) : toolbar(page, touch);
  if (HAS_SECOND_VOICE) {
    await pick(editor, "bread");
    await press(open.getByRole("button", { name: "Accent" }), touch);
    await expect(editor.locator(".hl-accent")).toHaveText("bread");
    await expect(open.getByRole("button", { name: "Accent" })).toHaveAttribute("aria-pressed", "true");
  }
  await pick(editor, "daily");
  await press(open.getByRole("button", { name: "Bold" }), touch);
  await expect(editor.locator("strong")).toHaveText("daily");
  await expect(page.getByText("Bold on.").first()).toBeAttached();
  await expect(editor).not.toContainText("=");
  await finish(page, touch);
  await expect(heading(page).locator(".hl-accent")).toHaveText(HAS_SECOND_VOICE ? ["bread"] : []);
  await expect(heading(page).locator("strong")).toHaveText("daily");
  expectNoWrites(seen);
});

test("the demo's welcome never speaks over what the visitor is doing", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  // The welcome is said 400 ms after the demo opens; on a slow machine that is after the first press.
  await page.addInitScript(() => {
    const later = window.setTimeout.bind(window);
    window.setTimeout = ((run: () => void, wait?: number) => later(run, wait === 400 ? 2500 : wait)) as typeof window.setTimeout;
  });
  await openSample(page, browserName);
  const editor = await startWords(page, heading(page), touch);
  const open = HAS_SECOND_VOICE ? await openRow(page, touch) : toolbar(page, touch);
  await pick(editor, "Fresh");
  await press(open.getByRole("button", { name: "Bold" }), touch);
  await expect(page.getByText("Bold on.").first()).toBeAttached();
  await page.waitForTimeout(3000);
  await expect(page.getByText("Bold on.").first()).toBeAttached();
  await expect(page.getByText("Demo. Tap anything on the page to change it. Nothing is saved.")).toHaveCount(0);
});

test("a long text takes new lines and a list of three lines, and a changed word keeps them; nothing is asked of the AI", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openSample(page, browserName);
  let editor = await startWords(page, paragraph(page), touch);
  await editor.press("ControlOrMeta+a");
  await page.keyboard.type("We bake:");
  await page.keyboard.press("Enter");
  await page.keyboard.type("sourdough");
  await page.keyboard.press("Enter");
  await page.keyboard.type("rye");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("rolls");
  const open = await openRow(page, touch);
  await editor.evaluate((node) => {
    const texts: Node[] = [];
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) texts.push(walker.currentNode);
    window.getSelection()!.setBaseAndExtent(texts[1], 0, texts[texts.length - 1], 2);
  });
  await press(open.getByRole("button", { name: "List" }), touch);
  await expect(editor.locator("ul li")).toHaveText(["sourdough", "rye", "rolls"]);
  await expect(open.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
  await finish(page, touch);
  await expect(paragraph(page).locator("ul li")).toHaveText(["sourdough", "rye", "rolls"]);
  // Opened again, one word changed, saved: the list is still a list.
  editor = await startWords(page, paragraph(page).locator("li").nth(1), touch);
  await expect(editor.locator("ul li")).toHaveText(["sourdough", "rye", "rolls"]);
  await pick(editor, "rye");
  await page.keyboard.type("spelt");
  await finish(page, touch);
  await expect(paragraph(page).locator("ul li")).toHaveText(["sourdough", "spelt", "rolls"]);
  await expect(paragraph(page).locator("p")).toHaveText("We bake:");
  // And the list turns back into lines.
  editor = await startWords(page, paragraph(page).locator("li").first(), touch);
  await editor.evaluate((node) => {
    const items = node.querySelectorAll("li");
    window.getSelection()!.setBaseAndExtent(items[0].firstChild!, 0, items[2].firstChild!, 2);
  });
  const again = await openRow(page, touch);
  await press(again.getByRole("button", { name: "List" }), touch);
  await expect(editor.locator("li")).toHaveCount(0);
  await finish(page, touch);
  await expect(paragraph(page).locator("br")).toHaveCount(3);
  expect(seen.filter((request) => /\/ask/.test(new URL(request.url()).pathname))).toEqual([]);
  expectNoWrites(seen);
});

test("with a mouse, picked words show the same row beside them, and Ctrl or Cmd with B, I and K work", async ({ page, browserName }, testInfo) => {
  test.skip(isTouch(testInfo), "a mouse");
  await openSample(page, browserName);
  const editor = await startWords(page, paragraph(page), false);
  await editor.press("ControlOrMeta+a");
  await page.keyboard.type("Good bread baked here daily");
  const beside = page.getByRole("region", { name: "Selected words" });
  await expect(beside).toHaveCount(0);
  await pick(editor, "baked");
  await expect(beside.getByRole("button")).toHaveText(["Bold", "Italic", "Link", "List", "New line"]);
  const rows = (await beside.boundingBox())!;
  const words = await editor.evaluate(() => window.getSelection()!.getRangeAt(0).getBoundingClientRect().toJSON() as { top: number; bottom: number; left: number; right: number });
  expect(rows.y + rows.height <= words.top || rows.y >= words.bottom, "the row is not over the words").toBe(true);
  await axeClean(page);
  if (shot) await page.screenshot({ path: `${shot}/selection-1280.png` });
  await page.keyboard.press("ControlOrMeta+b");
  await expect(editor.locator("strong")).toHaveText("baked");
  await expect(beside).toHaveCount(1);
  await pick(editor, "here");
  await page.keyboard.press("ControlOrMeta+i");
  await expect(editor.locator("em")).toHaveText("here");
  await page.keyboard.press("ArrowRight");
  await expect(beside).toHaveCount(0);
  // Cmd or Ctrl with K opens where the link goes.
  await pick(editor, "bread");
  await page.keyboard.press("ControlOrMeta+k");
  await expect(sheet(page, "Where it goes")).toBeVisible();
});

test("words become a link to a page, and the link can be taken off", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const seen = watch(page);
  await openTryDemo(page, browserName, ["prose"]);
  const address = page.url();
  const long = page.locator('[data-block="prose"] [data-hl-f="/paragraphs/0/text"]').first();
  const editor = await startWords(page, long, touch);
  await editor.press("ControlOrMeta+a");
  await page.keyboard.type("Read our prices today");
  const open = await openRow(page, touch);
  await pick(editor, "prices");
  await press(open.getByRole("button", { name: "Link" }), touch);
  const where = sheet(page, "Where it goes");
  await expect(where).toBeVisible();
  await axeClean(page);
  await activate(page, where.getByRole("group", { name: "One of your pages" }).getByRole("button").first(), touch);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(long.locator("a")).toHaveText("prices");
  await expect(long.locator("a")).toHaveAttribute("href", /^\/[a-z0-9/-]*$/);
  // Tapping the link opens the words, not the page it points to.
  const again = await startWords(page, long.locator("a"), touch);
  expect(page.url()).toBe(address);
  const once = await openRow(page, touch);
  await pick(again, "prices");
  await press(once.getByRole("button", { name: "Link" }), touch);
  await activate(page, sheet(page, "Change where it goes").getByRole("button", { name: "Take the link off" }), touch);
  await expect(long.locator("a")).toHaveCount(0);
  await expect(long).toHaveText("Read our prices today");
  await expect(bar(page)).toContainText("1 change");
  expectNoWrites(seen);
});

test("a hostile address typed in the words is never made a link, and is refused", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  const editor = await startWords(page, paragraph(page), touch);
  await editor.press("ControlOrMeta+a");
  await page.keyboard.type("See [this](javascript:alert(1)) and [that](//evil.example) and [data](data:text/html,x)");
  await expect(page.locator('a[href^="javascript:"], a[href^="data:"], a[href^="//"]')).toHaveCount(0);
  await press(toolbar(page, touch).getByRole("button", { name: "Done" }), touch);
  await expect(toolbar(page, touch).getByRole("alert")).toContainText("That link can't be used");
  await expect(page.locator('a[href^="javascript:"], a[href^="data:"], a[href^="//"]')).toHaveCount(0);
});

test("an outside link written in words is one of the links Publish checks", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openSample(page, browserName);
  const editor = await startWords(page, paragraph(page), touch);
  await editor.press("ControlOrMeta+a");
  await page.keyboard.type("Order from [our supplier](https://supplier.example/bread) today.");
  await finish(page, touch);
  await activate(page, bar(page).getByRole("button", { name: "Publish" }), touch);
  await expect(page.getByRole("dialog").getByText("On your own site, outside links are checked too.")).toBeVisible();
});
