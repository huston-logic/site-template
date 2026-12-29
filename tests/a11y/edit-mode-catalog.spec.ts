import { expect, test, type Locator, type Page } from "@playwright/test";
import { exampleCardPaths, exampleCatalog } from "../../src/catalog/example";
import { activate, assets, axeClean, chooseFile, isTouch, JPEG, ownerSession, pageFiles, press, SITE, sheet, tile, askBox, editorHost, newestTurn, halfSheet, leaveChat } from "./edit-sheet-support";

// Catalog editing in Edit mode, PR 1 (docs/superpowers/specs/2026-12-20-catalog-editing-design.md: E1 to E3, P1, P2, P4, Q7) as the owner
// sees it, on the showcase's example catalog (/blocks and /blocks/catalog/<piece>): tap a piece, the Piece tile first, its screen, a new
// draft piece, and hiding and showing. Every /owner/** request is answered by the real Worker route code over the editor's fakes.
const json = (value: unknown): string => JSON.stringify(value, null, 2) + "\n";
const ITEMS = exampleCatalog.items;
const FIRST = ITEMS[0]!;
/** A piece that has amounts of its own for its glaze colour (the example has none), so its Prices part has rows to change. */
const AMOUNTS = ITEMS.find((item) => item.slug === "small-jug-cobalt-glaze")!;
const FIRST_NAME = String(FIRST.data["name"]);
const MUG = ITEMS.find((item) => item.slug.includes("mug"))!;
const MANY = ITEMS.find((item) => (item.data["photos"] as unknown[]).length === 4)!;
const MANY_PHOTOS = MANY.data["photos"] as { src: string; alt: string }[];

/** The Worker's copy of the site: the template's pages, a live catalog page, the catalog's settings and pricing, and the example's pieces as piece files. */
function files(): Record<string, string> {
  const out: Record<string, string> = {
    ...pageFiles(),
    "src/content/catalog.json": json(exampleCatalog.settings),
    "src/content/pricing.json": json({ ...exampleCatalog.pricing, amounts: { [AMOUNTS.slug]: { "glaze-colour": { ash: 0, celadon: 20, cobalt: 35, rust: 25 } } } }),
    "src/content/pages/catalog.json": json({ path: "/catalog", title: "Catalog", description: "Pieces made to order.", status: "live", blocks: [{ type: "hero", content: { title: "The catalog" } }, { type: "catalog", content: { heading: "Pieces" } }] }),
  };
  for (const path of exampleCardPaths) out[`public${path}`] = "card-bytes";
  for (const item of ITEMS) {
    out[`src/content/collections/catalog/${item.slug}.json`] = json({ status: "live", ...item.data });
    for (const photo of item.data["photos"] as { src: string }[]) out[`public${photo.src}`] = "image-bytes";
  }
  return out;
}

async function expectTargets(scope: Locator): Promise<void> {
  const boxes = await scope.locator("button:visible, input:not([type=checkbox]):visible, textarea:visible, label.opt:visible").evaluateAll((nodes) => nodes.map((n) => ({ name: (n.getAttribute("aria-label") ?? n.textContent ?? n.tagName).trim().slice(0, 40), h: n.getBoundingClientRect().height, w: n.getBoundingClientRect().width })));
  for (const box of boxes) {
    expect(box.h, `${box.name} is tall enough`).toBeGreaterThanOrEqual(44);
    expect(box.w, `${box.name} is wide enough`).toBeGreaterThanOrEqual(44);
  }
}

async function start(page: Page, context: Parameters<typeof ownerSession>[1], browserName: string, testInfo: Parameters<typeof isTouch>[0], path = "/blocks", ai?: object): Promise<{ bar: Locator; touch: boolean }> {
  if (isTouch(testInfo)) await page.setViewportSize({ width: 390, height: 844 });
  await ownerSession(page, context, browserName, files(), { assets, site: { ...SITE, catalog: true }, ...(ai ? { ai } : {}) });
  await page.goto(path);
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No changes yet")).toBeVisible();
  return { bar, touch: isTouch(testInfo) };
}

/** The Piece screen is titled with the item word; the piece's full name is its first line. */
const PIECE = /^Piece$/;
const nameLine = (view: Locator): Locator => view.locator(".pname");

/** Taps a gallery card (or, on a piece's own page, its heading) and its Piece screen is what opens. */
async function openPiece(page: Page, thing: Locator, touch: boolean, name: string): Promise<Locator> {
  await openAt(page, thing, touch);
  const view = sheet(page, PIECE);
  await expect(view).toBeVisible();
  await expect(nameLine(view)).toHaveText(name);
  return view;
}
/** A card or a heading is not a field, so the keyboard cannot open the sheet there: a tap on a touch screen, a click with the mouse. */
async function openAt(page: Page, thing: Locator, touch: boolean): Promise<Locator> {
  await thing.scrollIntoViewIfNeeded();
  await press(thing, touch);
  const dlg = sheet(page);
  await expect(dlg).toBeVisible();
  await expect(dlg.locator(":focus:not(.sclose)")).toHaveCount(1);
  return dlg;
}
const card = (page: Page, slug: string): Locator => page.locator(`[data-hl-doc="item:catalog/${slug}"]`).first();
const photoAlts = (view: Locator): Promise<string[]> => view.locator(".frows img").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("alt") ?? ""));

test("a card opens its Piece screen; it is axe-clean with big targets, and the name changes", async ({ page, context, browserName }, testInfo) => {
  const { bar, touch } = await start(page, context, browserName, testInfo);
  const view = await openPiece(page, card(page, FIRST.slug), touch, FIRST_NAME);
  await expect(view.getByText("Visitors see:")).toBeVisible();
  // The title is the item word and the full name is the first line, with heading levels in order: the title, then the parts.
  await expect(sheet(page).getByRole("heading", { level: 2 })).toHaveText("Piece");
  await expect(view.locator("h3").first()).toHaveText("Words");
  for (const part of ["Words", "Photos", "Filters", "This piece"]) await expect(view.getByRole("group", { name: part })).toBeVisible();
  await expect(view.getByRole("button", { name: "Add a photo" })).toBeVisible();
  await expect(view.getByRole("button", { name: "Mark unavailable" })).toBeVisible();
  await expect(view.getByRole("button", { name: "Hide from the site" })).toBeVisible();
  await axeClean(page);
  await expectTargets(view);
  if (touch) expect((await sheet(page).boundingBox())!.height).toBeLessThanOrEqual(halfSheet(844, 0.55));

  await activate(page, view.getByRole("button", { name: /^Name:/ }), touch);
  const words = sheet(page, "Name");
  await words.getByLabel("Name").fill("");
  await press(words.getByRole("button", { name: "Save" }), touch);
  await expect(words.getByRole("alert")).toContainText("1 to 80");
  await words.getByLabel("Name").fill("Tall jug, ash glaze (new)");
  await axeClean(page);
  await press(words.getByRole("button", { name: "Save" }), touch);
  const again = sheet(page, PIECE);
  await expect(again).toBeVisible();
  await expect(nameLine(again)).toHaveText("Tall jug, ash glaze (new)");
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await expect(again.getByRole("button", { name: /^Name: Tall jug, ash glaze \(new\)/ })).toBeFocused();

  // The piece's own page opens the same tile, and Undo takes the change back.
  await page.keyboard.press("Escape");
  await bar.getByRole("button", { name: /^Undo/ }).click();
  await expect(bar.getByText("No changes yet")).toBeVisible();
});

test("photos: make cover, earlier and later reorder them, Remove keeps at least one, and Add a photo uploads", async ({ page, context, browserName }, testInfo) => {
  const { bar, touch } = await start(page, context, browserName, testInfo, `/blocks/catalog/${MANY.slug}`);
  const view = await openPiece(page, page.locator("h1").first(), touch, String(MANY.data["name"]));
  const rows = view.locator(".frows li");
  await expect(rows).toHaveCount(4);
  const [a, b, c, d] = MANY_PHOTOS.map((photo) => photo.alt);
  expect(await photoAlts(view)).toEqual([a, b, c, d]);
  await expect(view.getByRole("group", { name: "Photo 1 of 4, the cover" }).getByRole("button")).toHaveText(["Later", "Remove"]);
  await expect(view.getByRole("group", { name: "Photo 4 of 4" }).getByRole("button")).toHaveText(["Make cover", "Earlier", "Remove"]);

  await activate(page, view.getByRole("group", { name: "Photo 3 of 4" }).getByRole("button", { name: "Make cover" }), touch);
  await expect.poll(() => photoAlts(view)).toEqual([c, a, b, d]);
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await activate(page, view.getByRole("group", { name: "Photo 1 of 4, the cover" }).getByRole("button", { name: "Later" }), touch);
  await expect.poll(() => photoAlts(view)).toEqual([a, c, b, d]);
  await activate(page, view.getByRole("group", { name: "Photo 4 of 4" }).getByRole("button", { name: "Earlier" }), touch);
  await expect.poll(() => photoAlts(view)).toEqual([a, c, d, b]);
  await activate(page, view.getByRole("group", { name: "Photo 2 of 4" }).getByRole("button", { name: "Remove" }), touch);
  await expect.poll(() => photoAlts(view)).toEqual([a, d, b]);
  await expect(view.locator(":focus")).toHaveCount(1);
  await axeClean(page);

  const chooser = page.waitForEvent("filechooser");
  await activate(page, view.getByRole("button", { name: "Add a photo" }), touch);
  await chooseFile(page, await chooser, { name: "new.jpg", mimeType: "image/jpeg", buffer: Buffer.from(JPEG) });
  const add = sheet(page, "Add a photo");
  await expect(add.getByText("Photo added.")).toBeVisible();
  await add.getByRole("button", { name: "Add photo" }).click();
  await expect(add.getByRole("alert")).toContainText("Describe the photo");
  await add.getByLabel("Describe the photo").fill("The jug on a table, from above");
  await axeClean(page);
  await press(add.getByRole("button", { name: "Add photo" }), touch);
  await expect.poll(() => photoAlts(sheet(page, PIECE))).toEqual([a, d, b, "The jug on a table, from above"]);
});

test("filters save as one change, and a piece is marked unavailable and available again", async ({ page, context, browserName }, testInfo) => {
  const { bar, touch } = await start(page, context, browserName, testInfo);
  const name = FIRST_NAME;
  const view = await openPiece(page, card(page, FIRST.slug), touch, name);
  const size = view.getByRole("group", { name: "Filters" }).getByRole("group", { name: "Size" });
  const sizes = FIRST.data["filters"] as Record<string, string[]>;
  const other = exampleCatalog.settings.filters.find((f) => f.id === "size")!.values.find((v) => v.id !== sizes["size"]![0])!;
  await expect(size.getByRole("checkbox", { name: other.label })).not.toBeChecked();
  await size.getByRole("checkbox", { name: other.label }).check();
  await press(view.getByRole("button", { name: "Save filters" }), touch);
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await expect(view.getByRole("button", { name: "Save filters" })).toBeFocused();
  await expect(size.getByRole("checkbox", { name: other.label })).toBeChecked();

  await press(view.getByRole("button", { name: "Mark unavailable" }), touch);
  await expect(view.getByText("Not available right now", { exact: true })).toBeVisible();
  await expect(view.getByRole("button", { name: "Mark available" })).toBeFocused();
  await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
  await axeClean(page);
  await press(view.getByRole("button", { name: "Mark available" }), touch);
  await expect(view.getByText("Not available right now", { exact: true })).toHaveCount(0);
  await expect(view.getByRole("button", { name: "Mark unavailable" })).toBeFocused();
});

test("a hidden piece is found under Catalog, Not on your site, and shown again; nothing is deleted", async ({ page, context, browserName }, testInfo) => {
  const { bar, touch } = await start(page, context, browserName, testInfo);
  const view = await openPiece(page, card(page, FIRST.slug), touch, FIRST_NAME);
  await press(view.getByRole("button", { name: "Hide from the site" }), touch);
  await expect(view.getByText("Hidden from your site")).toBeVisible();
  await expect(view.getByRole("button", { name: "Show on the site again" })).toBeFocused();
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await press(tile(view, "More"), touch);
  await activate(page, tile(sheet(page, "More"), "Catalog"), touch);
  const list = sheet(page, "Your pieces");
  await expect(list).toBeVisible();
  await expect(list.getByRole("button", { name: "New piece" })).toBeVisible();
  const row = list.getByRole("button", { name: FIRST_NAME });
  await expect(row).toHaveAccessibleDescription("Hidden");
  await axeClean(page);
  await expectTargets(list);
  await activate(page, row, touch);
  const piece = sheet(page, PIECE);
  await press(piece.getByRole("button", { name: "Show on the site again" }), touch);
  await expect(piece.getByText("Hidden from your site")).toHaveCount(0);
  await expect(piece.getByRole("button", { name: "Hide from the site" })).toBeVisible();
});

test("New, Piece: a short form with a photo starts a draft, and Show on the site makes it ready", async ({ page, context, browserName }, testInfo) => {
  const { bar, touch } = await start(page, context, browserName, testInfo);
  const dlg = await openAt(page, card(page, FIRST.slug), touch);
  await activate(page, tile(dlg, "More"), touch);
  await activate(page, tile(sheet(page, "More"), "New"), touch);
  const menu = sheet(page, "New");
  await activate(page, menu.getByRole("button", { name: "Piece", exact: true }), touch);
  const form = sheet(page, "New piece");
  await expect(form).toBeVisible();
  await axeClean(page);
  await expectTargets(form);
  await form.getByRole("button", { name: "Add as a draft" }).click();
  await expect(form.getByRole("alert")).toContainText("name");
  await expect(form.getByLabel("Name", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(form.getByLabel("Name", { exact: true })).toBeFocused();
  await form.getByLabel("Name", { exact: true }).fill("Garnet pendant");
  await form.getByLabel("Description").fill("A garnet on a fine chain.");
  const chooser = page.waitForEvent("filechooser");
  await activate(page, form.getByRole("button", { name: "Choose a photo" }), touch);
  await chooseFile(page, await chooser, { name: "garnet.jpg", mimeType: "image/jpeg", buffer: Buffer.from(JPEG) });
  await expect(form.getByText("Photo added.")).toBeVisible();
  await form.getByLabel("Describe the photo").fill("A garnet pendant on a white cloth");
  await form.getByLabel("Lowest price").fill("300");
  await form.getByLabel("Highest price").fill("200");
  await form.getByRole("button", { name: "Add as a draft" }).click();
  await expect(form.getByRole("alert")).toContainText("The highest price can't be below the lowest.");
  await expect(form.getByLabel("Highest price")).toHaveAttribute("aria-invalid", "true");
  await expect(form.getByLabel("Highest price")).toBeFocused();
  await form.getByLabel("Price on request").check();
  await expect(form.getByLabel("Lowest price")).toBeDisabled();
  await press(form.getByRole("button", { name: "Add as a draft" }), touch);
  const piece = sheet(page, PIECE);
  await expect(piece).toBeVisible();
  await expect(nameLine(piece)).toHaveText("Garnet pendant");
  await expect(piece.getByText("Added as a draft. Choose Show on the site, then publish, when it's ready.")).toBeVisible();
  await expect(piece.getByText("Draft: not on your site yet")).toBeVisible();
  await expect(piece.getByText("Visitors see: Price on request")).toBeVisible();
  await expect(piece.getByRole("button", { name: "Hide from the site" })).toHaveCount(0);
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await axeClean(page);
  await press(piece.getByRole("button", { name: "Show on the site", exact: true }), touch);
  await expect(piece.getByText("Draft: not on your site yet")).toHaveCount(0);
  await expect(piece.getByRole("button", { name: "Hide from the site" })).toBeVisible();
});

test("a piece's amount shows the new visitor price and saves as one step with Undo; a refused change says why and keeps Save off", async ({ page, context, browserName }, testInfo) => {
  const { bar, touch } = await start(page, context, browserName, testInfo);
  const view = await openPiece(page, card(page, AMOUNTS.slug), touch, String(AMOUNTS.data["name"]));
  const prices = view.getByRole("group", { name: "Prices" });
  const save = prices.getByRole("button", { name: "Save prices" });
  await expect(save).toHaveAttribute("aria-disabled", "true");
  const first = prices.getByLabel("Adds with Ash");
  await expect(first).toHaveValue("0");
  const before = (await view.getByText(/^Visitors see:/).first().textContent()) ?? "";
  await first.fill("10");
  await expect(save).not.toHaveAttribute("aria-disabled", "true");
  await expect(prices.getByText(/^Visitors see:/)).toBeVisible();
  await expect(prices.getByText("This changes the price of 1 piece.", { exact: true })).toBeVisible();
  // One short sentence is the live region; the details are outside any live region.
  const status = prices.getByRole("status");
  await expect(status).toHaveCount(1);
  await expect(status).toHaveText("This changes the price of 1 piece. Ready to save.");
  await expect(prices.locator("[aria-live], [role=status] ul, [role=alert] ul")).toHaveCount(0);
  const was = prices.locator(".nowlist li").first();
  await expect(was).toHaveText(/\(.+\): was .+, now .+/);
  await axeClean(page);
  await expectTargets(view);
  if (touch) expect((await sheet(page).boundingBox())!.height).toBeLessThanOrEqual(halfSheet(844, 0.55));
  await press(save, touch);
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await expect(view.getByLabel("Adds with Ash")).toHaveValue("10");
  await expect(view.getByLabel("Adds with Ash")).toBeFocused();
  await expect.poll(async () => (await view.getByText(/^Visitors see:/).first().textContent()) ?? "").not.toBe(before);
  await page.keyboard.press("Escape");
  await bar.getByRole("button", { name: /^Undo/ }).click();
  await expect(bar.getByText("No changes yet")).toBeVisible();

  const again = await openPiece(page, card(page, AMOUNTS.slug), touch, String(AMOUNTS.data["name"]));
  const ash = again.getByRole("group", { name: "Prices" }).getByLabel("Adds with Ash");
  await ash.fill("");
  const refusal = again.getByRole("group", { name: "Prices" }).locator(".warnbox p").filter({ hasText: /Ash/ });
  await expect(refusal).toBeVisible();
  await expect(ash).toHaveAttribute("aria-invalid", "true");
  expect(await ash.getAttribute("aria-describedby")).toContain((await refusal.getAttribute("id")) ?? "none");
  // Only the field the problem names is invalid, and the one live sentence names the problem.
  await expect(again.getByRole("group", { name: "Prices" }).getByRole("status")).toHaveText(/^Not saved yet: .*Ash first/);
  await expect(again.getByRole("group", { name: "Prices" }).locator("[aria-invalid=true]")).toHaveCount(1);
  await expect(again.getByRole("button", { name: "Save prices" })).toHaveAttribute("aria-disabled", "true");
  // Save pressed on a refused check takes the owner to the field that needs fixing.
  await again.getByLabel("Lowest price").focus();
  await again.getByRole("button", { name: "Save prices" }).dispatchEvent("click");
  await expect(ash).toBeFocused();
  await axeClean(page);

  // Option groups are tick boxes: ticking one shows its rows, and the group and its first amount save as one step with Undo.
  await page.goto(`/blocks/catalog/${MUG.slug}`);
  await expect(bar.getByText("No changes yet")).toBeVisible();
  const mug = await openPiece(page, page.locator("h1").first(), touch, String(MUG.data["name"]));
  const mugPrices = mug.getByRole("group", { name: "Prices" });
  const sizeBox = mugPrices.getByRole("group", { name: "Option groups" }).getByRole("checkbox", { name: "Size" });
  await expect(sizeBox).not.toBeChecked();
  await expect(mugPrices.getByLabel("Adds with Small")).toBeHidden();
  await sizeBox.check();
  await mugPrices.getByLabel("Adds with Small").fill("5");
  await expect(mugPrices.getByRole("status")).toHaveText(/Ready to save\.$/);
  await press(mugPrices.getByRole("button", { name: /^(Save prices|Change \d+ prices)$/ }), touch);
  await expect(bar.getByText("2 changes", { exact: true })).toBeVisible(); // the options and the amounts: two edits, one Undo step
  await expect(mug.getByRole("group", { name: "Option groups" }).getByRole("checkbox", { name: "Size" })).toBeChecked();
  await expect(mug.getByLabel("Adds with Small")).toHaveValue("5");
  await page.keyboard.press("Escape");
  await bar.getByRole("button", { name: /^Undo/ }).click();
  await expect(bar.getByText("No changes yet")).toBeVisible();
});

test("the Prices screen: a change that moves ten or more prices warns and says how many, and still saves", async ({ page, context, browserName }, testInfo) => {
  const { bar, touch } = await start(page, context, browserName, testInfo);
  const dlg = await openAt(page, card(page, FIRST.slug), touch);
  await activate(page, tile(dlg, "More"), touch);
  await activate(page, tile(sheet(page, "More"), "Catalog"), touch);
  const list = sheet(page, "Your pieces");
  await activate(page, list.getByRole("button", { name: "Prices", exact: true }), touch);
  const view = sheet(page, "Prices");
  await expect(view).toBeVisible();
  for (const part of ["Options", "Estimate", "Each piece's prices"]) await expect(view.getByRole("group", { name: part, exact: true })).toBeVisible();
  const celadon = view.getByRole("group", { name: "Celadon", exact: true });
  const amount = celadon.getByLabel("Amount");
  await expect(amount).toHaveValue("20");
  // A choice is one group named by its label, with a unit beside the number and a hint tied to it.
  await expect(celadon.getByLabel("How it changes the price")).toHaveValue("add");
  await expect(celadon.locator(".unit")).toHaveText("$");
  await expect(amount).toHaveAccessibleDescription("Added to the base price");
  await axeClean(page);
  await expectTargets(view);
  await celadon.getByLabel("How it changes the price").selectOption("multiply");
  await expect(celadon.locator(".unit")).toHaveText("×");
  await expect(amount).toHaveAccessibleDescription("The price is multiplied by this");
  await celadon.getByLabel("How it changes the price").selectOption("add");
  await amount.fill("25");
  await expect(view.getByText("That's a lot of prices. Look at the preview before you publish.")).toBeVisible();
  await expect(view.getByText(/^This changes the price of \d+ pieces\.$/)).toBeVisible();
  await expect(view.getByRole("status").filter({ hasText: /Ready to save\.$/ })).toHaveText(/^This changes the price of \d+ pieces/);
  const save = view.getByRole("button", { name: /^Change \d+ prices$/ });
  await expect(save).not.toHaveAttribute("aria-disabled", "true");
  await axeClean(page);
  await amount.fill("2x");
  await expect(view.locator(".warnbox p").filter({ hasText: /Celadon needs/ })).toBeVisible();
  await expect(view.getByRole("button", { name: "Save prices" })).toHaveAttribute("aria-disabled", "true");
  await expect(amount).toHaveAttribute("aria-invalid", "true");
  await expect(view.locator("[aria-invalid=true]")).toHaveCount(1);
  await amount.fill("25");
  await press(view.getByRole("button", { name: /^Change \d+ prices$/ }), touch);
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await expect(sheet(page, "Prices").locator("p.snote").filter({ hasText: "Changed, not published." })).toBeVisible();
  await expect(sheet(page, "Prices").getByRole("group", { name: "Celadon", exact: true }).getByLabel("Amount")).toHaveValue("25");
  await expect(sheet(page, "Prices").getByRole("group", { name: "Celadon", exact: true }).getByLabel("Amount")).toBeFocused();

  // A piece is found by its name and opens at its prices.
  await sheet(page, "Prices").getByLabel("Find a piece").fill("small jug");
  await activate(page, sheet(page, "Prices").getByRole("button", { name: /^Small jug/ }).first(), touch);
  await expect(nameLine(sheet(page, PIECE))).toHaveText(/^Small jug/);
  await expect(sheet(page, PIECE).getByLabel("Lowest price")).toBeFocused();
});

test("a bulk price ask is said back with the Worker's lines and a warning, and Build lands it as one step with Undo", async ({ page, context, browserName }, testInfo) => {
  // Asking is offered only on a page the site holds as a file; the showcase is code, so its HTML is served at the catalog page's address.
  await page.route("**/catalog", async (route) => route.fulfill({ response: await route.fetch({ url: new URL("/blocks", route.request().url()).href }) }));
  const { bar, touch } = await start(page, context, browserName, testInfo, "/catalog", {});
  await openAt(page, card(page, FIRST.slug), touch);
  await askBox(page).fill("raise every small size price by 5%");
  await activate(page, editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
  const say = newestTurn(page);
  await expect(say.getByText("Here is what I think you want:")).toBeVisible();
  // Only the Worker's lines: what changes, how many prices, and a warning from ten on (the AI's own line is not shown).
  await expect(say.getByText("You want the Small size to cost more.")).toHaveCount(0);
  await expect(say.getByRole("listitem").filter({ hasText: "Small: up 5%, on its multiplier, added amounts and exact prices" })).toBeVisible();
  await expect(say.getByRole("listitem").filter({ hasText: /^This changes the price of \d+ pieces\.$/ })).toBeVisible();
  await expect(say.locator(".warnbox").getByText("That's a lot of prices. Look at the preview before you publish.")).toBeVisible();
  await expect(say.getByText("This uses 5 of your asks. Build it?")).toBeVisible();
  await expect(bar.getByText("No changes yet")).toBeVisible();
  await axeClean(page);
  await activate(page, say.getByRole("button", { name: "Build", exact: true }), touch);
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  // The change is named (by the note on the page, or in the conversation beside it on a computer), and the history step is the one change.
  if (touch) await expect(page.getByRole("status").filter({ hasText: "Changed: Small prices up 5%" })).toBeVisible();
  else await expect(newestTurn(page)).toContainText("Small prices up 5%");
  await leaveChat(page, touch);
  const undo = bar.getByRole("button", { name: /^Undo: Small prices up 5%/ });
  await expect(undo).toBeVisible();
  await axeClean(page);
  await activate(page, undo, touch);
  await expect(bar.getByText("No changes yet")).toBeVisible();
});

test("Quick changes' piece job opens the Catalog screen, so the keyboard reaches every piece", async ({ page, context, browserName }, testInfo) => {
  const { bar, touch } = await start(page, context, browserName, testInfo);
  await activate(page, bar.getByRole("button", { name: "Quick changes", exact: true }), touch);
  const list = sheet(page, "What do you want to do?");
  await expect(list.locator(":focus:not(.sclose)")).toHaveCount(1);
  const piece = list.locator('[data-act="job-catalog-piece"]');
  if (!(await piece.isVisible())) await activate(page, list.getByRole("button", { name: "More things you can do" }), touch);
  await activate(page, piece, touch);
  await expect(sheet(page, "Your pieces")).toBeVisible();
  await expect(page.locator("[data-hl-point]")).toHaveCount(0);
  await activate(page, sheet(page, "Your pieces").getByRole("button", { name: "Back", exact: true }), touch);
  await expect(piece).toBeFocused();
});
