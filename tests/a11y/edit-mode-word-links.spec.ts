// Build 13, the taps joined: two words of a paragraph become a link through Format, Link and Where it goes, first to a page and then to a
// spot on a page, and the link comes off again. Signed in over the Worker's real route code, and in the demo. A tap edit never asks the AI.
// Phone width and 1280. A new list item's card has the same Format row as an item that is there already.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, axeClean, expectNoWrites, isTouch, openOwnerDemo, openTryDemo, press, sheet, watch } from "./edit-sheet-support";

const PARAGRAPH = "/paragraphs/0/text";
const paragraph = (page: Page): Locator => page.locator(`[data-block="prose"] [data-hl-f="${PARAGRAPH}"]`).first();
const noAsks = (seen: { url(): string }[]): void => expect(seen.filter((request) => request.url().includes("/edit/ask"))).toHaveLength(0);

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

/** Opens the paragraph's words, picks two of them and opens Where it goes for them. */
async function linkWords(page: Page, touch: boolean, title: string, write: boolean): Promise<Locator> {
  await paragraph(page).scrollIntoViewIfNeeded();
  await press(paragraph(page), touch);
  const box = touch ? page.getByRole("dialog").getByRole("textbox").first() : page.locator("[data-hl-editing][contenteditable]");
  await expect(box).toBeFocused();
  if (write) {
    await box.press("ControlOrMeta+a");
    await page.keyboard.type("Read our price list before you call.");
  }
  await box.evaluate((node) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const at = (walker.currentNode.nodeValue ?? "").indexOf("price list");
      if (at < 0) continue;
      window.getSelection()!.setBaseAndExtent(walker.currentNode, at, walker.currentNode, at + "price list".length);
      return;
    }
    throw new Error("the words are not there");
  });
  const bar = touch ? page.getByRole("dialog") : page.getByRole("region", { name: "Edit text" });
  await press(bar.getByRole("button", { name: "Format", exact: true }), touch);
  await press(page.getByRole("group", { name: "Format" }).getByRole("button", { name: "Link", exact: true }), touch);
  const where = sheet(page, title);
  await expect(where).toBeVisible();
  return where;
}

/** The walk both editors share: a page, then a spot, then off. `stored` reads the words as the draft holds them; `here` is this page's name and path. */
async function walk(page: Page, touch: boolean, here: { name: string; path: string }, stored: () => Promise<string>): Promise<void> {
  // A page of the site: whichever the site has first.
  let where = await linkWords(page, touch, "Where it goes", true);
  await axeClean(page);
  const first = where.getByRole("group", { name: "One of your pages" }).getByRole("button").first();
  await activate(page, first, touch);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(paragraph(page).locator("a")).toHaveText("price list");
  await expect.poll(stored).toMatch(/^Read our \[price list\]\(\/[a-z0-9/-]*\) before you call\.$/);

  // A spot on this page, which has no address yet.
  where = await linkWords(page, touch, "Change where it goes", false);
  await activate(page, where.getByRole("button", { name: "A spot on a page", exact: true }), touch);
  const pages = sheet(page, "Pick the page");
  await activate(page, pages.getByRole("button", { name: here.name, exact: true }), touch);
  const parts = sheet(page, `A spot on ${here.name}`);
  await axeClean(page);
  await activate(page, parts.getByRole("button").filter({ hasNotText: /^(Back|Close)$/ }).last(), touch);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect.poll(stored).toMatch(new RegExp(`^Read our \\[price list\\]\\(${here.path}#[a-z][a-z0-9]*(?:-[a-z0-9]+)*\\) before you call\\.$`));
  await expect(paragraph(page).locator("a")).toHaveAttribute("href", new RegExp(`^${here.path}#[a-z]`));

  // The way back out of a kind of place keeps Take the link off.
  where = await linkWords(page, touch, "Change where it goes", false);
  await activate(page, where.getByRole("button", { name: /^Call (?:a|another) number$/ }), touch);
  await activate(page, sheet(page, /^Call (?:a|another) number$/).getByRole("button", { name: "Back", exact: true }), touch);
  await activate(page, sheet(page, "Change where it goes").getByRole("button", { name: "Take the link off", exact: true }), touch);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(paragraph(page).locator("a")).toHaveCount(0);
  await expect.poll(stored).toBe("Read our price list before you call.");
}

test("signed in: two words link to a page, then to a spot on a page, then to nothing", async ({ page, browserName }, testInfo) => {
  test.slow();
  await openOwnerDemo(page, browserName, ["prose", "steps"], {});
  const seen = watch(page);
  const stored = (): Promise<string> =>
    page.evaluate(async (end) => {
      const state = (await (await fetch("/owner/edit/state?path=%2Fedit-demo", { headers: { accept: "application/json" } })).json()) as { draft: { edits: { pointer: string; value: unknown }[] } };
      return String(state.draft.edits.find((edit) => edit.pointer.endsWith(end))?.value);
    }, PARAGRAPH);
  await walk(page, isTouch(testInfo), { name: "Edit demo", path: "/edit-demo" }, stored);
  noAsks(seen);
});

test("in the demo: the same, kept in the tab and sent nowhere", async ({ page, browserName }, testInfo) => {
  test.slow();
  const seen = watch(page);
  await openTryDemo(page, browserName, ["prose", "steps"]);
  const stored = (): Promise<string> =>
    page.evaluate((end) => {
      const draft = JSON.parse(sessionStorage.getItem("hl-try-draft") ?? "{}") as { edits?: Record<string, { pointer: string; value: unknown }> };
      return String(Object.values(draft.edits ?? {}).find((edit) => edit.pointer.endsWith(end))?.value);
    }, PARAGRAPH);
  await walk(page, isTouch(testInfo), { name: "Try demo", path: "/try-demo" }, stored);
  noAsks(seen);
  expectNoWrites(seen);
});

for (const demo of [false, true]) {
  test(`${demo ? "in the demo" : "signed in"}: a new question's lines have Format, and a bold word and a list are kept`, async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    if (demo) await openTryDemo(page, browserName, ["faq"]);
    else await openOwnerDemo(page, browserName, ["faq"], {});
    const seen = watch(page);
    const faq = page.locator('[data-block="faq"]');
    await activate(page, page.getByRole("button", { name: /^Add a question to / }), touch);
    const card = page.locator("dialog.card[open]");
    const box = card.getByRole("textbox").first();
    const format = card.getByRole("group", { name: "Format" });
    const open = async (): Promise<void> => press(card.getByRole("button", { name: "Format", exact: true }), touch);
    const choose = async (name: string): Promise<void> => press(format.getByRole("button", { name, exact: true }), touch);
    await expect(box).toBeFocused();
    await page.keyboard.type("Do you bake daily");
    await open();
    await expect(format.getByRole("button")).toHaveText(["Bold", "Italic"]);
    // The word the caret stands in.
    await choose("Bold");
    await expect(box.locator("strong")).toHaveText("daily");
    await axeClean(page);
    await press(card.getByRole("button", { name: "Next", exact: true }), touch);
    await expect(card.locator("#hl-card-label")).toHaveText("Answer");
    await page.keyboard.type("We make:");
    await page.keyboard.press("Enter");
    await page.keyboard.type("sourdough");
    await open();
    // A link waits until the item is there: its words are saved nowhere yet.
    await expect(format.getByRole("button")).toHaveText(["Bold", "Italic", "List", "New line"]);
    await choose("List");
    await expect(box.locator("ul li")).toHaveText(["sourdough"]);
    await axeClean(page);
    await press(card.getByRole("button", { name: "Done", exact: true }), touch);
    await expect(card).toHaveCount(0);
    const added = faq.locator('[data-hl-f$="/question"]').last();
    await expect(added).toHaveText("Do you bake daily");
    await expect(added.locator("strong")).toHaveText("daily");
    await expect(faq.locator('[data-hl-f$="/answer"]').last().locator("ul li")).toHaveText(["sourdough"]);
    noAsks(seen);
  });
}
