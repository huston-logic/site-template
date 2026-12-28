import { expect, test, type Locator, type Page } from "@playwright/test";
import { registry } from "../../src/blocks/definitions";
import { activate, ADD_JOB, axeClean, comesBack, HAS_PHOTOS, headline, isTouch, openMore, OTHER_PAGE, otherPageUrl, SECOND_TEXT, openOwnerDemo, ownerSession, pageFiles, press, sheet, SITE, tile, typingBox } from "./edit-sheet-support";

// Edit mode build 12, PR 3: Quick changes, for the signed-in owner over the rig, on the site's own built pages. The demo's twin is
// try-it-quick.spec.ts.
const TITLE = "What do you want to do?";
const bar = (page: Page): Locator => page.getByRole("region", { name: "Edit mode" });
const list = (page: Page): Locator => sheet(page, TITLE);
const job = (page: Page, id: string): Locator => list(page).locator(`[data-act="job-${id}"]`);
const fragmentGone = (page: Page): Promise<void> => expect.poll(() => page.evaluate(() => location.hash)).toBe("");

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
}
async function openList(page: Page, touch: boolean): Promise<Locator> {
  await activate(page, bar(page).getByRole("button", { name: "Quick changes", exact: true }), touch);
  await expect(list(page)).toBeVisible();
  await expect(list(page).locator(":focus:not(.sclose)")).toHaveCount(1);
  return list(page);
}
/** A job of the list, shown first when it is under "More things you can do". */
async function choose(page: Page, id: string, touch: boolean): Promise<void> {
  if (!(await job(page, id).isVisible())) await activate(page, list(page).getByRole("button", { name: "More things you can do" }), touch);
  await activate(page, job(page, id), touch);
}

// The accessibility scans are the slow part of these tests, so each test makes one, with time for a busy machine.
test("the bar's Quick changes: the ask line and at most eight jobs", async ({ page, context, browserName }, testInfo) => {
  test.slow();
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await open(page, "/");
  await expect(bar(page).getByRole("button").first()).toHaveText("Quick changes");
  const dlg = await openList(page, touch);
  const box = dlg.getByRole("textbox", { name: "Say it in a sentence", exact: true });
  await expect(box).toHaveAttribute("placeholder", "Say it in a sentence…");
  await expect(dlg.getByRole("button", { name: "Speak your ask" })).toBeVisible();
  if (touch) await expect(box).not.toBeFocused();
  else await expect(box).toBeFocused();
  await expect(dlg.locator('[data-act^="job-"]')).toHaveCount(8);
  // Only what this site can do: no gallery, no review and no booking; "Change a photo" only where a page has one (the template has none).
  for (const id of ["gallery-photos", "add-review", "booking-days"]) await expect(job(page, id)).toHaveCount(0);
  await expect(job(page, "swap-photo")).toHaveCount(HAS_PHOTOS ? 1 : 0);
  await expect(dlg.getByRole("button", { name: "Back" })).toBeHidden();
  await axeClean(page);
});

test("more jobs, then today's tiles on the same screen", async ({ page, context, browserName }, testInfo) => {
  test.slow();
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await open(page, "/");
  const dlg = await openList(page, touch);
  await activate(page, dlg.getByRole("button", { name: "More things you can do" }), touch);
  await expect(job(page, "search-text")).toBeVisible();
  await expect(dlg.locator('[data-act^="job-"]:focus')).toHaveCount(1);
  await axeClean(page);
  // Today's tiles are on the same screen, one tap from the bar's button, and Back from one returns to it.
  const rest = dlg.getByRole("group", { name: "Everything else" });
  for (const name of ["Switch page", "New", "Style", "Business"]) await expect(tile(rest, name)).toBeVisible();
  await expect(rest.getByRole("button", { name: "Send to a person" })).toBeVisible();
  await activate(page, tile(rest, "Style"), touch);
  await activate(page, sheet(page, "Style").getByRole("button", { name: "Back", exact: true }), touch);
  await expect(tile(list(page).getByRole("group", { name: "Everything else" }), "Style")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.getElementById("hl-edit-host")?.shadowRoot?.activeElement?.textContent)).toBe("Quick changes");
});

test("the bar is at most two rows and no job is cut off, at 390 and 320", async ({ page, context, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "a phone's widths");
  await ownerSession(page, context, browserName);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await open(page, "/");
    const rows = await bar(page).getByRole("button").evaluateAll((nodes) => new Set(nodes.filter((n) => n.getClientRects().length > 0).map((n) => Math.round(n.getBoundingClientRect().top))).size);
    expect(rows).toBeLessThanOrEqual(2);
    const dlg = await openList(page, true);
    expect(await dlg.locator(".sbody").evaluate((b) => b.scrollWidth <= b.clientWidth)).toBe(true);
    for (const button of await dlg.locator('[data-act^="job-"]').all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();
  }
});

test("a job with a screen opens it at its field, and Back returns to the list", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await open(page, "/");
  await openList(page, touch);
  const facts: [string, string, (dlg: Locator) => Locator][] = [
    ["contact-details", "Phone, email and address", (d) => d.getByRole("textbox", { name: "Phone", exact: true })],
    ["social-links", "Social media links", (d) => d.getByRole("textbox", { name: "Instagram", exact: true })],
    ["areas-served", "Towns and areas you serve", (d) => d.getByRole("textbox", { name: "Towns and areas you serve" })],
    ["closed-day", "Closed or different hours", (d) => d.getByLabel("Which day?")],
    ["regular-hours", "Hours", (d) => d.getByRole("button", { name: "A day off or different hours" })],
    ["announcement", "Announcement", (d) => d.getByRole("textbox", { name: "Words" })],
  ];
  for (const [id, title, field] of facts) {
    await choose(page, id, touch);
    const dlg = sheet(page, title);
    await expect(field(dlg)).toBeVisible();
    await activate(page, dlg.getByRole("button", { name: "Back", exact: true }), touch);
    await expect(job(page, id)).toBeFocused();
  }
});

for (const [id, title] of [["logo-colors", "Style"], ["search-text", "This page"], ["new-page", "New page"], ["menu-links", "Your menu"]] as const) {
  test(`a job that opens a whole screen, and Back returns to the list: ${id}`, async ({ page, context, browserName }, testInfo) => {
    test.slow();
    const touch = isTouch(testInfo);
    await ownerSession(page, context, browserName);
    await open(page, "/");
    await openList(page, touch);
    // A site whose menu is code or whose brand is fixed is never offered the job that would change it.
    if ((id === "menu-links" && SITE.fixedMenu) || (id === "logo-colors" && SITE.fixedBrand)) {
      await activate(page, list(page).getByRole("button", { name: "More things you can do" }), touch);
      await expect(job(page, "search-text")).toBeVisible();
      await expect(job(page, id)).toHaveCount(0);
      return;
    }
    await choose(page, id, touch);
    const dlg = sheet(page, title);
    await expect(dlg).toBeVisible();
    await axeClean(page);
    await activate(page, dlg.getByRole("button", { name: "Back", exact: true }), touch);
    await expect(job(page, id)).toBeFocused();
  });
}

test("after a tile is used, Back returns to the tile, not to the job chosen before it", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await open(page, "/");
  await openList(page, touch);
  await choose(page, "contact-details", touch);
  await activate(page, sheet(page, "Phone, email and address").getByRole("button", { name: "Back", exact: true }), touch);
  await expect(job(page, "contact-details")).toBeFocused();
  await activate(page, tile(list(page), "Style"), touch);
  await activate(page, sheet(page, "Style").getByRole("button", { name: "Back", exact: true }), touch);
  await expect(tile(list(page), "Style")).toBeFocused();
});

test("an add with nothing to add to says so, with Back to the list and a way to send it", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["video"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await openList(page, touch);
  await choose(page, "add-video", touch);
  const dlg = sheet(page, "This part of the page");
  await expect(dlg.getByText("That can't be added here.")).toBeVisible();
  await expect(dlg.getByRole("button", { name: "Send to a person" })).toBeVisible();
  await axeClean(page);
  await activate(page, dlg.getByRole("button", { name: "Back", exact: true }), touch);
  await expect(job(page, "add-video")).toBeFocused();
});

test("a job about one kind of part rings only that part", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["highlights", "offer"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await openList(page, touch);
  await choose(page, "special-offer", touch);
  await expect(page.getByText("Tap the words you want to change.")).toBeVisible();
  expect(await page.locator('[data-block="offer"] [data-hl-point]').count()).toBeGreaterThan(0);
  await expect(page.locator("[data-hl-point]")).toHaveCount(await page.locator('[data-block="offer"] [data-hl-point]').count());
});

test("a job about one kind of part goes to the page that has it, though this page has words of its own", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const files = pageFiles();
  const other = JSON.parse(files[OTHER_PAGE.file]!) as { blocks: unknown[] };
  other.blocks.splice(1, 0, { type: "offer", content: registry.find((def) => def.type === "offer")!.example });
  await ownerSession(page, context, browserName, { ...files, [OTHER_PAGE.file]: JSON.stringify(other) });
  await open(page, "/");
  await openList(page, touch);
  await choose(page, "special-offer", touch);
  await expect(page).toHaveURL(otherPageUrl());
  await expect(page.getByText("Tap the words you want to change.")).toBeVisible();
});

test("the pointing line never hides what the keyboard scrolls to", async ({ page, context, browserName }, testInfo) => {
  test.skip(!isTouch(testInfo), "the narrowest phone");
  await page.setViewportSize({ width: 320, height: 640 });
  await ownerSession(page, context, browserName);
  await open(page, "/");
  await openList(page, true);
  await choose(page, "fix-words", true);
  const line = page.getByText("Tap the words you want to change.");
  await expect(line).toBeVisible();
  const clear = (): Promise<number> => page.evaluate(() => parseFloat(document.documentElement.style.scrollPaddingBottom));
  const top = (await line.boundingBox())!.y;
  expect(await clear()).toBeGreaterThanOrEqual(640 - top);
  await headline(page).tap();
  await typingBox(page, true);
  await page.keyboard.press("Escape");
  await expect.poll(clear).toBeLessThan(640 - top);
});

test("an add on another page goes there, opens the list's Add once, and is never replayed", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await open(page, "/");
  await openList(page, touch);
  await choose(page, ADD_JOB.id, touch);
  await expect(page).toHaveURL(ADD_JOB.page);
  // The new item is walked line by line, as the list's own Add does it.
  const card = page.locator("dialog.card[open]");
  await expect(card.locator(":focus")).toHaveCount(1);
  // The new item is drawn in its place, in sight (the list's Add follows it, past the fold where the items are tall).
  await expect(page.locator('[data-hl-item="new"]')).toBeInViewport();
  await expect(page.getByRole("button", { name: ADD_JOB.button })).toHaveCount(1);
  await axeClean(page);
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("a pointing job closes the screen, rings the things and says what to tap, until the next tap", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await open(page, "/");
  await openList(page, touch);
  await choose(page, "fix-words", touch);
  await expect(page.locator("dialog.sheet")).toBeHidden();
  const line = page.getByText("Tap the words you want to change.");
  await expect(line).toBeVisible();
  const ringed = page.locator("[data-hl-point]");
  expect(await ringed.count()).toBeGreaterThan(3);
  // Words inside a link (the business name beside a logo) are reached through that link.
  if (!touch) await expect(page.locator("[data-hl-point]:focus, a:focus:has([data-hl-point])")).toHaveCount(1);
  await axeClean(page);
  const heading = headline(page);
  await activate(page, heading, touch);
  await typingBox(page, touch);
  await expect(line).toBeHidden();
  await expect(ringed).toHaveCount(0);
});

test("while a part of the page is asked for, a tap on its words picks the part", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await open(page, "/");
  await openList(page, touch);
  await choose(page, "hide-and-show", touch);
  const line = page.getByText("Tap the part of the page you want to hide.");
  await expect(line).toBeVisible();
  await expect(page.locator(`[data-block="${SECOND_TEXT.block}"]`).first()).toHaveAttribute("data-hl-point", "");
  // By keyboard the part is reached through its own quiet mark.
  if (touch) await page.locator(SECOND_TEXT.selector).first().tap();
  else await page.keyboard.press("Enter");
  const dlg = sheet(page, "This part of the page");
  await expect(tile(dlg, "Hide")).toBeVisible();
  await expect(line).toBeHidden();
  await expect(page.locator("[data-hl-point]")).toHaveCount(0);
});

test("More, from a thing, starts with Quick changes, and Back returns to More", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await open(page, "/");
  const more = await openMore(page, page.locator(SECOND_TEXT.selector).first(), touch);
  await expect(more.locator(".sbody > div > *").first()).toHaveText("Quick changes");
  await activate(page, tile(more, "Quick changes"), touch);
  await expect(list(page)).toBeVisible();
  await activate(page, list(page).getByRole("button", { name: "Back", exact: true }), touch);
  await expect(tile(sheet(page, "More"), "Quick changes")).toBeFocused();
});

// One test for each address: together they load nine pages, which is more than one test's time on a busy machine.
test("a closure in the address opens its screen with the day filled in, and leaves the address", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  const day = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  await open(page, `/#hl-job=closure&date=${day}`);
  await fragmentGone(page);
  const closure = sheet(page, "Closed or different hours");
  await expect(closure.getByLabel("Which day?")).toHaveValue(day);
  await activate(page, closure.getByRole("button", { name: "Back", exact: true }), touch);
  await expect(list(page)).toBeVisible();
});

test("the list and the changes in the address open, and leave the address", async ({ page, context, browserName }) => {
  await ownerSession(page, context, browserName);
  await page.goto(`${OTHER_PAGE.path}#hl-job=list`);
  await expect(list(page)).toBeVisible();
  await fragmentGone(page);
  await page.goto("/#hl-job=changes");
  await expect(sheet(page, "Your changes")).toBeVisible();
  await fragmentGone(page);
});

test("a job in the address goes to its own page, or points at what to tap", async ({ page, context, browserName }) => {
  await ownerSession(page, context, browserName);
  await page.goto(`${ADD_JOB.from}#hl-job=${ADD_JOB.id}`);
  await expect(page).toHaveURL(ADD_JOB.page);
  await expect(page.locator("dialog.card[open]")).toBeVisible();
  await page.goto("/#hl-job=fix-words");
  await expect(page.getByText("Tap the words you want to change.")).toBeVisible();
  await fragmentGone(page);
});

for (const id of ["nope", "gallery-photos"]) {
  test(`an address with a job this site cannot do (${id}) opens the editor plainly`, async ({ page, context, browserName }) => {
    await ownerSession(page, context, browserName);
    await page.goto(`/#hl-job=${id}`);
    await fragmentGone(page);
    await expect(bar(page).getByText("No changes yet")).toBeVisible();
    await expect(page.locator("dialog.sheet")).toBeHidden();
  });
}

const LATER = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
for (const [name, fragment, title] of [["list", "#hl-job=list", TITLE], ["changes", "#hl-job=changes", "Your changes"], ["closure", `#hl-job=closure&date=${LATER}`, "Closed or different hours"]] as const) {
  test(`a job's address that comes back is cleaned again and never run again: ${name}`, async ({ page, context, browserName }) => {
    test.slow();
    await ownerSession(page, context, browserName);
    await comesBack(page, `/${fragment}`, title);
    // A new link to the same job, in the same tab, is a new ask: it opens.
    await page.goto(`${OTHER_PAGE.path}${fragment}`);
    await expect(sheet(page, title)).toBeVisible();
  });
}

test("Publish stays last and the one filled button, with Quick changes first", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName);
  await open(page, "/");
  const heading = page.locator(SECOND_TEXT.selector).first();
  await activate(page, heading, touch);
  const box = await typingBox(page, touch);
  if (touch) await box.fill("What we bake");
  else {
    await page.keyboard.press("Control+A");
    await page.keyboard.type("What we bake");
  }
  await box.press("Enter");
  await expect(bar(page).getByRole("button")).toHaveText(["Quick changes", "1 change", "Undo", "Publish"]);
  if (touch) await press(bar(page).getByRole("button", { name: "Quick changes" }), touch);
});

test("a price list job points only inside the price list, on the page that has it", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  const files = pageFiles();
  const other = JSON.parse(files[OTHER_PAGE.file]!) as { blocks: unknown[] };
  other.blocks.splice(1, 0, { type: "price-list", content: registry.find((def) => def.type === "price-list")!.example });
  await ownerSession(page, context, browserName, { ...files, [OTHER_PAGE.file]: JSON.stringify(other) });
  await open(page, "/");
  await openList(page, touch);
  await choose(page, "price-list-item", touch);
  await expect(page).toHaveURL(otherPageUrl());
  await expect(page.getByText("Tap the price you want to change.")).toBeVisible();
});

test("on the page with the price list, only its prices wear a ring", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await openOwnerDemo(page, browserName, ["highlights", "price-list"]);
  await expect(bar(page).getByText("No changes yet")).toBeVisible();
  await openList(page, touch);
  await choose(page, "price-list-item", touch);
  await expect(page.getByText("Tap the price you want to change.")).toBeVisible();
  const inside = await page.locator('[data-block="price-list"] [data-hl-point]').count();
  expect(inside).toBeGreaterThan(0);
  await expect(page.locator("[data-hl-point]")).toHaveCount(inside);
});
