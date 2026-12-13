import { expect, test, type Page } from "@playwright/test";
import { assets, axeClean, isTouch, openSheet, ownerSession, pageFiles, press } from "./edit-sheet-support";

// Edit mode build 10 (L3): a page whose file already hides a section and a list item, as the build leaves it for the editor (an empty
// stand-in where the section was; the hidden entries listed in data-hl-hid, the marks numbered by the page). The page here is the
// site's own /services, cut by hand the way the renderer cuts it, with its script files blocked so nothing hydrates over the cut.
const FAQ_TEXT = (s: string) => s.replace(/\[\[([^\]]+)\]\]/g, "$1 here");

/** Cuts the balanced <div> that starts at `from`. */
function cutDiv(html: string, from: number): { before: string; after: string } {
  let depth = 0;
  const re = /<div\b|<\/div>/g;
  re.lastIndex = from;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[0] === "</div>" ? -1 : 1;
    if (depth === 0) return { before: html.slice(0, from), after: html.slice(m.index + 6) };
  }
  throw new Error("unbalanced");
}

async function builtWithHidden(page: Page): Promise<void> {
  // The page's own scripts never load, so nothing hydrates over the cut below; the inline Edit mode loader still runs.
  await page.route("**/_next/static/chunks/**", (route) => (new URL(route.request().url()).pathname.endsWith(".js") ? route.abort() : route.continue()));
  await page.route("**/services", async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    const response = await route.fetch();
    let html = FAQ_TEXT(await response.text());
    // The highlights section becomes the stand-in.
    const open = html.lastIndexOf("<div", html.indexOf('data-block="highlights"'));
    const cutSection = cutDiv(html, open);
    html = `${cutSection.before}<div data-hl-b="1" data-hl-gone="Highlights"></div>${cutSection.after}`;
    // The first question is hidden: its wrapper goes, and the marks of the one left count from 0 (as the page numbers them).
    const firstDetails = html.indexOf("<details", html.indexOf('data-block="faq"'));
    const wrapper = html.lastIndexOf("<div>", firstDetails);
    const cutItem = cutDiv(html, wrapper);
    html = cutItem.before + cutItem.after;
    html = html.replace(/\/items\/1\/(question|answer)/g, "/items/0/$1");
    html = html.replace('data-block="faq" data-hl-b="2"', `data-block="faq" data-hl-b="2" data-hl-hid='[{"p":"/items","h":[{"i":0,"l":"Question 1 here"}]}]'`);
    await route.fulfill({ response, body: html, headers: { ...response.headers(), "content-length": String(Buffer.byteLength(html)) } });
  });
}

test.describe("a page that hides a section and a list item already, signed in, at 390 wide", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const pages = pageFiles();
    const file = JSON.parse(FAQ_TEXT(pages["src/content/pages/services.json"]!)) as { blocks: { type: string; hidden?: boolean; content: { items?: { hidden?: boolean }[] } }[] };
    file.blocks[1]!.hidden = true;
    file.blocks[2]!.content.items![0]!.hidden = true;
    pages["src/content/pages/services.json"] = JSON.stringify(file, null, 2) + "\n";
    await ownerSession(page, context, browserName, pages, { assets });
    await builtWithHidden(page);
  });

  test("each hidden thing is a thin bar with Show again; a shown question's words go to its place in the file", async ({ page }, testInfo) => {
    test.setTimeout(60_000);
    const touch = isTouch(testInfo);
    await page.goto("/services");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible({ timeout: 20_000 });
    const section = page.getByRole("group", { name: "Hidden: Highlights" });
    await expect(section).toBeVisible();
    expect((await section.getByRole("button", { name: /^Show again/ }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const item = page.getByRole("group", { name: /^Hidden: Question 1: Question 1 here/ });
    await expect(item).toBeVisible();
    await axeClean(page);

    // The question on the page is the file's second one: a change to its words is a change at /items/1.
    const question = page.locator('[data-block="faq"] [data-hl-f$="/question"]');
    await expect(question).toHaveCount(1);
    await expect(question).toHaveAttribute("data-hl-f", "/items/1/question");
    await question.scrollIntoViewIfNeeded();
    await openSheet(page, question, touch, "Question");
    await page.keyboard.press("Escape");

    // Show again on the section: nothing shows until publish, so the bar says so and offers Hide again.
    await press(section.getByRole("button", { name: /^Show again/ }), touch);
    const willShow = page.getByRole("group", { name: "Will show when published: Highlights" });
    await expect(willShow).toBeVisible();
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await press(willShow.getByRole("button", { name: /^Hide again/ }), touch);
    await expect(page.getByRole("group", { name: "Hidden: Highlights" })).toBeVisible();
    await expect(bar.getByText("No unpublished changes")).toBeVisible();

    // Show again on the item.
    await press(item.getByRole("button", { name: /^Show again/ }), touch);
    await expect(page.getByRole("group", { name: /^Will show when published: Question 1/ })).toBeVisible();
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await press(bar.getByRole("button", { name: /^Undo/ }), touch);
    await expect(page.getByRole("group", { name: /^Hidden: Question 1/ })).toBeVisible();
  });
});
