import { expect, test, type Route } from "@playwright/test";
import { axeClean, brandColors, brandFixedRefusal, changeWords, chooseFile, drawPhotoPage, expectNoWrites, headline, HEADLINE_LABEL, isTouch, openScreen, openSheet, order, OTHER_PAGE, otherPageUrl, PDF, photoPage, PNG, press, sheet, tile, watch, webkitHeaders } from "./edit-sheet-support";
import { registry } from "../../src/blocks/definitions";
import { tryItPage } from "../../src/edit-mode/try-it-pages";

// Edit mode build 6, the tile sheet, in try-it mode (docs/superpowers/specs/2026-12-12-edit-mode-build-6-design.md, D8), at 390 wide with
// no sign-in: the tiles, Page (with the draft kept across pages), Style (swatches only, a refused one in words), Send (nothing sent), New.
const EVERY = "This shows on every page. A change here changes them all.";

test.describe("the tile sheet in try-it mode, at 390 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });

  test("a headline opens the tiles, Text types at once, and nothing is sent", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await headline(page).scrollIntoViewIfNeeded();
    await press(headline(page), touch);
    const dlg = sheet(page, HEADLINE_LABEL);
    await expect(tile(dlg, "Text")).toBeFocused();
    for (const name of ["Section", "Switch page", "New", "Files", "Style"]) await expect(tile(dlg, name)).toBeVisible();
    await expect(tile(dlg, "Files")).toBeVisible();
    expect((await dlg.boundingBox())!.height).toBeLessThanOrEqual(844 * 0.52 + 1);
    await axeClean(page);
    await page.keyboard.press("Escape");
    await changeWords(page, headline(page), touch, "Demo words");
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    expectNoWrites(seen);
  });

  test("Page: another page keeps the draft and its count; This page's details are one form", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await changeWords(page, headline(page), touch, "Words that travel");
    await press(headline(page), touch);
    const pages = await openScreen(page, sheet(page), "Switch page", touch);
    await expect(pages.locator('[aria-current="page"]')).toHaveCount(1);
    await axeClean(page);
    await pages.getByRole("button", { name: /^Description for search:/ }).click();
    const form = sheet(page, "This page");
    await form.getByLabel("Description for search").fill("Too short");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form.getByRole("alert")).toContainText("50 to 160");
    await form.getByLabel("Description for search").fill("A description for search that is long enough to be kept, written in the demo.");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(bar.getByText("2 changes, only in this tab")).toBeVisible();

    await press(headline(page), touch);
    const again = await openScreen(page, sheet(page), "Switch page", touch);
    await again.getByRole("button", { name: OTHER_PAGE.name, exact: true }).click();
    await expect(page).toHaveURL(otherPageUrl("\\?try-it"));
    await expect(bar.getByText("2 changes, only in this tab")).toBeVisible();
    // Reset clears the kept draft.
    await Promise.all([page.waitForEvent("load"), bar.getByRole("button", { name: "Reset" }).click()]);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await page.goto("/?try-it");
    await expect(bar.getByText("No changes yet")).toBeVisible();
  });

  test("a footer phone shows the every-page line on its tile screen", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
    const phone = page.locator('footer [data-hl-f="/phone"]');
    await phone.scrollIntoViewIfNeeded();
    await press(phone, touch);
    const dlg = sheet(page, "Phone number");
    await expect(dlg.getByText(EVERY)).toBeVisible();
    await axeClean(page);
  });

  test("Style: a swatch changes the color, a refused one says why and offers its nearest shade, and Any color is judged in the browser", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await press(headline(page), touch);
    const style = await openScreen(page, sheet(page), "Style", touch);
    if (await brandFixedRefusal(style)) return;
    await expect(style.getByText(EVERY)).toBeVisible();
    await expect(style.getByLabel("Any brand color")).toBeVisible();
    await axeClean(page);
    const var0 = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim());
    await style.getByRole("button", { name: brandColors().otherName }).click();
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim())).not.toBe(var0);
    await style.getByRole("button", { name: "Brand color: pale yellow (#f5e663), hard to read" }).click();
    await expect(style.getByRole("alert").filter({ hasText: /\S/ })).toContainText("hard to read");
    await axeClean(page);
    // A font is picked from a list that replaces the screen.
    await style.getByRole("button", { name: /^Headings:/ }).click();
    const fonts = sheet(page, "Headings font");
    await expect(fonts.getByText("New fonts show on the page once published.")).toHaveCount(0);
    await axeClean(page);
    await fonts.getByRole("button", { name: "Back", exact: true }).click();
    await expect(tile(sheet(page, HEADLINE_LABEL), "Style")).toBeFocused();
    expectNoWrites(seen);
  });

  test("a fixed image offers Send this to Huston Logic, and nothing is sent", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/?try-it");
    // The demo redraws the page's sections as it starts, so the stand-in image goes in once it is up.
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
    await page.evaluate(() => {
      const wrap = document.querySelectorAll("[data-hl-page] > [data-hl-b]")[1]!;
      const img = document.createElement("img");
      img.id = "fixed-test-img";
      img.src = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
      img.alt = "";
      img.width = 240;
      img.height = 120;
      img.style.display = "block";
      wrap.prepend(img);
    });
    const img = page.locator("#fixed-test-img");
    await img.scrollIntoViewIfNeeded();
    await press(img, touch);
    const send = await openScreen(page, sheet(page, "Photo"), "Send this to Huston Logic", touch);
    await expect(send.getByText("On your own site, this sends your request to Huston Logic.")).toBeVisible();
    await send.getByLabel("What would you like Huston Logic to do?").fill("Change this picture, please.");
    await send.getByRole("button", { name: "Send this to Huston Logic" }).click();
    await send.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(send.getByRole("status")).toContainText("On your own site");
    await axeClean(page);
    expectNoWrites(seen);
  });

  test("New adds a section", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const before = await order(page);
    await press(headline(page), touch);
    const view = await openScreen(page, sheet(page), "New", touch);
    await axeClean(page);
    await view.getByRole("button", { name: "Section", exact: true }).click();
    await sheet(page, "Add a section").getByRole("button", { name: /^Questions and answers/ }).click();
    await expect(page.locator('[data-hl-sect="new"]')).toHaveCount(1);
    expect((await order(page)).length).toBe(before.length + 1);
  });

  test("Files: a photo and a file stay in the tab and are listed, then the photo is picked for an image; nothing is sent", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    const { file } = photoPage("/try-demo", "Try demo");
    await page.route("**/_try-it/pages/try-demo.json", (route: Route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(tryItPage(file as never, registry)) }));
    await drawPhotoPage(page, "/try-demo");
    await page.addScriptTag({ url: "/_try-it/editor.js" });
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();

    const dlg = await openSheet(page, headline(page), touch);
    const files = await openScreen(page, dlg, "Files", touch);
    await expect(files.getByText("Nothing here yet.")).toBeVisible();
    await axeClean(page);
    const chooser = page.waitForEvent("filechooser");
    await press(files.getByRole("button", { name: "Add a photo or file" }), touch);
    await chooseFile(page, await chooser, { name: "team.png", mimeType: "image/png", buffer: PNG });
    await expect(files.getByText("Photo added: team.png")).toBeVisible();
    await expect(files.locator("li", { hasText: "team.png" }).locator("img")).toBeVisible();
    await expect(files.getByText("Not used yet")).toBeVisible();
    await expect(files.getByText("Files you add stay in this browser.")).toBeVisible();
    const chooser2 = page.waitForEvent("filechooser");
    await press(files.getByRole("button", { name: "Add a photo or file" }), touch);
    await chooseFile(page, await chooser2, { name: "menu.pdf", mimeType: "application/pdf", buffer: PDF });
    await expect(files.getByText("File added: menu.pdf")).toBeVisible();
    await expect(files.getByRole("listitem").filter({ hasText: "menu.pdf" })).toBeVisible();
    await axeClean(page);
    await files.getByRole("button", { name: "Back", exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();

    const holder = page.locator('[data-block="photo-text"] [data-hl-f="/image"]');
    const img = holder.locator("img");
    const alt = await img.getAttribute("alt");
    const sheetNow = await openSheet(page, holder, touch, "Photo");
    const image = await openScreen(page, sheetNow, "Image", touch);
    await press(image.getByRole("button", { name: "Pick from your files" }), touch);
    const picker = sheet(page, "Pick from your files");
    await expect(picker.getByText("menu.pdf")).toHaveCount(0);
    await axeClean(page);
    await picker.getByRole("button", { name: "team.png" }).click();
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(img).toHaveAttribute("src", /^data:image\/png/);
    await expect(img).toHaveAttribute("alt", alt!);
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    // The files are kept with the demo's draft in this tab (so they are still listed after a move to another page); Reset clears it.
    const kept = await page.evaluate(() => sessionStorage.getItem("hl-try-draft") ?? "");
    expect(kept).toContain("team.png");
    expect(kept).toContain("menu.pdf");
    // The Files screen now says where the photo is used and the description written beside it; the file nothing shows is not used yet.
    const used = await openSheet(page, headline(page), touch);
    const again = await openScreen(page, used, "Files", touch);
    const photoRow = again.getByRole("listitem").filter({ hasText: "team.png" });
    await expect(photoRow.getByText(/^Used on .+/)).toBeVisible();
    await expect(photoRow.getByText(alt!)).toBeVisible();
    await expect(again.getByRole("listitem").filter({ hasText: "menu.pdf" }).getByText("Not used yet")).toBeVisible();
    await axeClean(page);
    expectNoWrites(seen);
  });

  test("a question is added, its words change, then a question is taken out and taken back; the limits hold", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    await page.goto("/services?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const questions = page.locator('[data-block="faq"] [data-hl-f$="/question"]');
    await expect(questions).toHaveCount(2);

    await questions.nth(1).scrollIntoViewIfNeeded();
    const dlg = await openSheet(page, questions.nth(1), touch, "Question");
    const add = await openScreen(page, dlg, "New", touch);
    await axeClean(page);
    await press(add.getByRole("button", { name: "Item in this list" }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(questions).toHaveCount(3);
    await expect(page.locator('[data-hl-item="new"]')).toHaveCount(1);
    await expect(questions.nth(2)).toBeFocused();
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await changeWords(page, questions.nth(2), touch, "Do you deliver?");
    await expect(questions.nth(2)).toHaveText("Do you deliver?");
    await expect(bar.getByText("2 changes, only in this tab")).toBeVisible();
    await axeClean(page);

    await questions.nth(0).scrollIntoViewIfNeeded();
    const q = await openSheet(page, questions.nth(0), touch, "Question");
    const section = await openScreen(page, q, "Section", touch);
    await press(section.getByRole("button", { name: "Take out this item" }), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    const strip = page.getByRole("group", { name: /^Item taken out, not published/ });
    await expect(strip).toBeVisible();
    await expect(bar.getByText("3 changes, only in this tab")).toBeVisible();
    await axeClean(page);
    // The draft goes with the visitor to another page and back.
    await page.goto(`${OTHER_PAGE.path}?try-it`);
    await expect(bar.getByText("3 changes, only in this tab")).toBeVisible();
    await page.goto("/services?try-it");
    await expect(bar.getByText("3 changes, only in this tab")).toBeVisible();
    await expect(page.getByRole("group", { name: /^Item taken out, not published/ })).toBeVisible();
    await expect(questions.filter({ hasText: "Do you deliver?" })).toHaveCount(1);
    await page.getByRole("group", { name: /^Item taken out, not published/ }).getByRole("button", { name: /^Take back/ }).click();
    await expect(page.getByRole("group", { name: /^Item taken out, not published/ })).toHaveCount(0);
    await expect(bar.getByText("2 changes, only in this tab")).toBeVisible();

    // The list's own minimum holds: at one question left, Take out says why.
    await questions.nth(2).scrollIntoViewIfNeeded();
    const n = await openSheet(page, questions.nth(2), touch, "Question");
    await press((await openScreen(page, n, "Section", touch)).getByRole("button", { name: "Take out this item" }), touch);
    await questions.nth(0).scrollIntoViewIfNeeded();
    const a = await openSheet(page, questions.nth(0), touch, "Question");
    await (await openScreen(page, a, "Section", touch)).getByRole("button", { name: "Take out this item" }).click();
    await questions.nth(1).scrollIntoViewIfNeeded();
    const b = await openSheet(page, questions.nth(1), touch, "Question");
    const s4 = await openScreen(page, b, "Section", touch);
    await expect(s4.getByRole("button", { name: "Take out this item" })).toHaveAttribute("aria-disabled", "true");
    await expect(s4.getByText(/needs at least 1 question/)).toBeVisible();
    await page.keyboard.press("Escape");
    // Reset clears the kept draft.
    await Promise.all([page.waitForEvent("load"), bar.getByRole("button", { name: "Reset" }).click()]);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await expect(questions).toHaveCount(2);
    expectNoWrites(seen);
  });
});
