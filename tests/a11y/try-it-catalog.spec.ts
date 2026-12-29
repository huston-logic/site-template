import { expect, test, type Locator, type Page } from "@playwright/test";
import { exampleCatalog } from "../../src/catalog/example";
import { scaleChoice } from "../../src/catalog/scale";
import { shownPrice } from "../../src/catalog/shown-price";
import { activate, axeClean, chooseFile, isTouch, PNG, press, sheet, tile, webkitHeaders, newestTurn, editorHost } from "./edit-sheet-support";

// Catalog editing in try-it mode (docs/superpowers/specs/2026-12-20-catalog-editing-design.md, K4): the showcase's example catalog on
// /blocks?try-it, with no sign-in. The changes stay in this tab (sessionStorage), and nothing is asked of /owner.
const FIRST = exampleCatalog.items[0]!;
const FIRST_NAME = String(FIRST.data["name"]);
const UNAVAILABLE = exampleCatalog.items.find((item) => item.data["available"] === false)!;
async function openAt(page: Page, thing: Locator, touch: boolean): Promise<Locator> {
  await thing.scrollIntoViewIfNeeded();
  await press(thing, touch);
  const dlg = sheet(page);
  await expect(dlg).toBeVisible();
  await expect(dlg.locator(":focus:not(.sclose)")).toHaveCount(1);
  return dlg;
}
/** The Piece screen is titled with the item word; the piece's full name is its first line. */
const PIECE = /^Piece$/;
const nameLine = (view: Locator): Locator => view.locator(".pname");
const card = (page: Page, slug: string): Locator => page.locator(`[data-hl-doc="item:catalog/${slug}"]`).first();

test.describe("catalog editing in try-it mode, at 390 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });

  test("a card's name changes and it is marked unavailable; a reload keeps both; nothing is asked of the owner's address", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const owner: string[] = [];
    page.on("request", (request) => { if (new URL(request.url()).pathname.startsWith("/owner")) owner.push(request.url()); });
    await page.goto("/blocks?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await openAt(page, card(page, FIRST.slug), touch);
    const view = sheet(page, PIECE);
    await expect(view).toBeVisible();
    await expect(nameLine(view)).toHaveText(FIRST_NAME);
    await expect(view.getByText("Visitors see: ")).toBeVisible();
    await axeClean(page);
    await activate(page, view.getByRole("button", { name: /^Name:/ }), touch);
    const words = sheet(page, "Name");
    await words.getByLabel("Name").fill("Tall jug, tried here");
    await press(words.getByRole("button", { name: "Save" }), touch);
    const again = sheet(page, PIECE);
    await expect(again).toBeVisible();
    await expect(nameLine(again)).toHaveText("Tall jug, tried here");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await press(again.getByRole("button", { name: "Mark unavailable" }), touch);
    await expect(again.getByText("Not available right now", { exact: true })).toBeVisible();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(bar.getByRole("button", { name: /^Undo/ })).toBeVisible();

    await page.reload();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await openAt(page, card(page, FIRST.slug), touch);
    const kept = sheet(page, PIECE);
    await expect(nameLine(kept)).toHaveText("Tall jug, tried here");
    await expect(kept.getByText("Not available right now", { exact: true })).toBeVisible();
    // The example's own unavailable piece can be made available again.
    await page.keyboard.press("Escape");
    await openAt(page, card(page, UNAVAILABLE.slug), touch);
    const free = sheet(page, PIECE);
    await press(free.getByRole("button", { name: "Mark available" }), touch);
    await expect(free.getByRole("button", { name: "Mark unavailable" })).toBeVisible();
    expect(owner).toEqual([]);
  });

  test("a new piece starts as a draft in the tab, is shown and hidden, and is found under Catalog", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/blocks?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const dlg = await openAt(page, card(page, FIRST.slug), touch);
    await activate(page, tile(dlg, "More"), touch);
    await activate(page, tile(sheet(page, "More"), "Catalog"), touch);
    const list = sheet(page, "Your pieces");
    await expect(list.getByText("Nothing here.")).toBeVisible();
    await axeClean(page);
    await activate(page, list.getByRole("button", { name: "New piece" }), touch);
    const form = sheet(page, "New piece");
    await form.getByLabel("Name", { exact: true }).fill("Tried bowl");
    await form.getByLabel("Description").fill("A bowl added in the demo.");
    const chooser = page.waitForEvent("filechooser");
    await activate(page, form.getByRole("button", { name: "Choose a photo" }), touch);
    await chooseFile(page, await chooser, { name: "bowl.png", mimeType: "image/png", buffer: PNG });
    await expect(form.getByText("Photo added.")).toBeVisible();
    await form.getByLabel("Describe the photo").fill("A bowl on a table");
    await form.getByLabel("Lowest price").fill("40");
    await form.getByLabel("Highest price").fill("55");
    await axeClean(page);
    await press(form.getByRole("button", { name: "Add as a draft" }), touch);
    const piece = sheet(page, PIECE);
    await expect(nameLine(piece)).toHaveText("Tried bowl");
    await expect(piece.getByText("Draft: not on your site yet")).toBeVisible();
    await expect(piece.getByText("Visitors see: $40 to $55")).toBeVisible();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await press(piece.getByRole("button", { name: "Show on the site", exact: true }), touch);
    await expect(piece.getByRole("button", { name: "Hide from the site" })).toBeVisible();
    await press(piece.getByRole("button", { name: "Hide from the site" }), touch);
    await expect(piece.getByText("Hidden from your site")).toBeVisible();
    await press(piece.getByRole("button", { name: "Back" }), touch);
    await activate(page, tile(sheet(page, "More"), "Catalog"), touch);
    const again = sheet(page, "Your pieces");
    await expect(again.getByRole("button", { name: "Tried bowl" })).toHaveAccessibleDescription("Hidden");
  });

  test("a base price changes, the visitor price follows, and a reload keeps it", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/blocks?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    // The demo is ready (its tap listener is attached) once the bar says so; a tap before that follows the card's own link.
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await openAt(page, card(page, FIRST.slug), touch);
    const view = sheet(page, PIECE);
    await expect(nameLine(view)).toHaveText(FIRST_NAME);
    const prices = view.getByRole("group", { name: "Prices" });
    await prices.getByLabel("Lowest price").fill("70");
    await prices.getByLabel("Highest price").fill("90");
    await expect(prices.getByText("Visitors see: $70 to $90")).toBeVisible();
    await expect(prices.getByText("This changes the price of 1 piece.", { exact: true })).toBeVisible();
    await expect(prices.getByRole("status")).toHaveText("This changes the price of 1 piece. Ready to save.");
    await expect(prices.locator(".nowlist li").first()).toHaveText(/\(.+\): was .+, now .+/);
    await axeClean(page);
    await press(prices.getByRole("button", { name: "Save prices" }), touch);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await page.reload();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await openAt(page, card(page, FIRST.slug), touch);
    await expect(sheet(page, PIECE).getByText("Visitors see: $70 to $90").first()).toBeVisible();
  });

  test("the catalog sample ask says how many prices move, Build raises them as one step, the Piece screen shows the new price, and Undo puts it back", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    // The sample raises the Small size by 5%; the cards show the first choices, so a piece with a size option shows a new price.
    const asked = "Raise every small size price by 5%";
    const scaled = scaleChoice(exampleCatalog.pricing, "size", "small", 5, 1);
    if (!scaled.ok) throw new Error(scaled.problem);
    const priced = (item: (typeof exampleCatalog.items)[number], table = exampleCatalog.pricing): string => shownPrice({ price: item.data["price"] as never, options: item.data["options"] as string[], perPerson: item.data["perPerson"] === true }, table, item.slug);
    const moved = exampleCatalog.items.filter((item) => priced(item) !== priced(item, scaled.table));
    expect(moved.length).toBeGreaterThan(10);
    const piece = moved[0]!;
    const name = String(piece.data["name"]);
    const before = priced(piece);
    const after = priced(piece, scaled.table);
    expect(after).not.toBe(before);
    const owner: string[] = [];
    page.on("request", (request) => { if (new URL(request.url()).pathname.startsWith("/owner")) owner.push(request.url()); });

    await page.goto("/blocks?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await openAt(page, card(page, piece.slug), touch);
    await activate(page, editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
    const dlg = sheet(page, "Ask");
    await expect(dlg.getByRole("group", { name: "Try a sample:" }).getByRole("button", { name: new RegExp("^" + asked + " ?Sample$") })).toBeVisible();
    await activate(page, dlg.getByRole("button", { name: new RegExp("^" + asked + " ?Sample$") }), touch);

    const say = newestTurn(page);
    await expect(say.getByText("Here is what I think you want:")).toBeVisible();
    await expect(say.getByRole("listitem").filter({ hasText: "Small: up 5%, on its multiplier, added amounts and exact prices" })).toBeVisible();
    const count = say.getByText(/^This changes the price of \d+ pieces\.$/);
    await expect(count).toBeVisible();
    expect(Number(/\d+/.exec((await count.textContent()) ?? "")![0])).toBeGreaterThanOrEqual(moved.length);
    await expect(say.locator(".warnbox").getByText("That's a lot of prices. Look at the preview before you publish.")).toBeVisible();
    await expect(say.getByText("This uses 5 of your asks. Build it?")).toBeVisible();
    // The page moved up to keep the piece above the sheet, which can leave its Filters button half under the site's own bar: it goes
    // off the screen first, so the scan measures no target nobody can reach.
    const filters = await page.locator('#showcase-catalog-grid [data-trigger="mobile"]').boundingBox();
    if (filters && filters.y + filters.height > 0) await page.evaluate((by) => window.scrollBy(0, by), Math.ceil(filters.y + filters.height));
    await axeClean(page);
    await activate(page, say.getByRole("button", { name: "Build", exact: true }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();

    const open = async (): Promise<Locator> => {
      await openAt(page, card(page, piece.slug), touch);
      const view = sheet(page, PIECE);
      await expect(view).toBeVisible();
      await expect(nameLine(view)).toHaveText(name);
      return view;
    };
    const changed = await open();
    await expect(changed.getByText(`Visitors see: ${after}`).first()).toBeVisible();
    await axeClean(page);
    await page.keyboard.press("Escape");
    await activate(page, bar.getByRole("button", { name: /^Undo: prices$/ }), touch);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const back = await open();
    await expect(back.getByText(`Visitors see: ${before}`).first()).toBeVisible();
    expect(owner).toEqual([]);
  });
});
