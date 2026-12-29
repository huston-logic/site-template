import { expect, test, type Page } from "@playwright/test";
import { assets, axeClean, brandFixedRefusal, changeWords, chooseFile, demoHeadline, drawPhotoPage, fillNewItem, fromChanges, headline, HEADLINE_LABEL, isTouch, JPEG, makeRig, openMore, openOwnerDemo, openScreen, openSheet, order, OTHER_PAGE, otherPageUrl, ownerSession, pageFiles, PDF, photoPage, press, routeOwner, sheet, startWords, tile, webkitHeaders, changeFooterPhone, openThing } from "./edit-sheet-support";

// Edit mode build 6, the tile sheet, as the owner sees it at 390 wide (docs/superpowers/specs/2026-12-12-edit-mode-build-6-design.md,
// the proof list): the tiles, each tile's screen, Back, the pages, the every-page line, Style and Send to a person. Every
// /owner/** request is answered by the real Worker route code over the editor's fakes.
const EVERY = "This shows on every page. A change here changes them all.";

test.describe("the tile sheet for the owner, at 390 wide", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ownerSession(page, context, browserName, undefined, { assets });
  });
  const ready = async (page: Page, path = "/"): Promise<ReturnType<Page["getByRole"]>> => {
    await page.goto(path);
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText(/No changes yet|\d+ changes?/)).toBeVisible();
    return bar;
  };

  test("a headline is typed at once; its More is the tiles, without the ask line", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    const dlg = await openMore(page, headline(page), touch, HEADLINE_LABEL);
    await expect(dlg.locator(".sbody :focus")).toHaveCount(1);
    for (const name of ["Switch page", "New", "Files", "Style"]) await expect(tile(dlg, name)).toBeVisible();
    await expect(tile(dlg, "Files")).toBeVisible();
    await expect(dlg.getByRole("textbox", { name: "Ask for a change" })).toHaveCount(0);
    await expect(dlg.getByText("About this headline", { exact: true })).toBeHidden();
    // The sheet is about half the screen at most; what does not fit scrolls, or shows with a tap on the handle.
    expect((await dlg.boundingBox())!.height).toBeLessThanOrEqual(844 * 0.52 + 1);
    for (const name of ["Switch page", "New", "Style"]) expect((await tile(dlg, name).boundingBox())!.height).toBeGreaterThanOrEqual(64);
    await axeClean(page);
    // Back leaves More, and a tap on the words is typing.
    await press(tile(dlg, "Back"), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await press(headline(page), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    if (touch) await expect(page.getByRole("dialog", { name: HEADLINE_LABEL }).getByRole("textbox")).toBeFocused();
    else await expect(page.locator("[contenteditable]")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(bar.getByText("No changes yet")).toBeVisible();
  });

  test("a button's words change, and where it goes is a draft change that shows on the page", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    const label = page.locator('main a [data-hl-f$="/label"]').first();
    await label.scrollIntoViewIfNeeded();
    const link = page.locator('main a:has([data-hl-f$="/label"])').first();
    await changeWords(page, label, touch, "Call me now");
    await expect(label).toContainText("Call me now");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();

    await startWords(page, label, touch);
    await press(page.getByRole("button", { name: /^Where it goes: / }), touch);
    const goes = sheet(page, "Change where it goes");
    await expect(goes.getByText(/^(Goes to: [^/]|Calls |Emails )/)).toBeVisible();
    await axeClean(page);
    // A bad address is refused in words; a page of the site is saved.
    await goes.getByLabel("Web address").fill("our order page");
    await goes.getByRole("button", { name: "Use this address" }).click();
    await expect(goes.getByRole("alert").filter({ hasText: /\S/ })).toContainText("https://");
    const target = goes.getByRole("button", { name: OTHER_PAGE.name, exact: true }).first();
    const name = (await target.textContent())!.trim();
    await target.click();
    await expect(goes).toBeHidden();
    await expect(link).toHaveAttribute("href", name === OTHER_PAGE.name ? OTHER_PAGE.path : "/contact");
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
  });

  test("a button's address typed without https:// is taken, and a page's address stays as it is", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    const label = page.locator('main a [data-hl-f$="/label"]').first();
    await startWords(page, label, touch);
    await press(page.getByRole("button", { name: /^Where it goes: / }), touch);
    const goes = sheet(page, "Change where it goes");
    // Only https (a page of the site has its own button): any other scheme, a file's name, half an address, a space or a control character is refused here.
    for (const bad of ["not an address", "menu.pdf", "javascript:alert(1)", "data:text/html,x", "//example.com", "ftp://example.com", "https://example.com/a b", "https://example.com/a\u0001b", "exa\u0007mple.com"]) {
      await goes.getByLabel("Web address").fill(bad);
      await press(goes.getByRole("button", { name: "Use this address" }), touch);
      await expect(goes.getByRole("alert").filter({ hasText: /\S/ }), bad).toContainText("https://");
      await expect(goes, bad).toBeVisible();
    }
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await goes.getByLabel("Web address").fill("orders.example.com/order");
    await press(goes.getByRole("button", { name: "Use this address" }), touch);
    await expect(goes).toBeHidden();
    const link = page.locator('main a:has([data-hl-f$="/label"])').first();
    await expect(link).toHaveAttribute("href", "https://orders.example.com/order");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  });

  test("Section: Move down from its own screen; Back returns to the tiles", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await ready(page);
    // The template's page cannot move its middle section, so one is added first (New, then Section).
    await openMore(page, headline(page), touch);
    const add = await openScreen(page, sheet(page), "New", touch);
    await add.getByRole("button", { name: "Section", exact: true }).click();
    await sheet(page, "Add a section").getByRole("button", { name: /^Questions and answers/ }).click();
    const fresh = page.locator('[data-hl-sect="new"] [data-hl-f]').first();
    await fresh.scrollIntoViewIfNeeded();
    const before = await order(page);
    await openMore(page, fresh, touch);
    const screen = sheet(page);
    await axeClean(page);
    await screen.getByRole("button", { name: "Move down" }).click();
    await expect.poll(() => order(page)).not.toEqual(before);
    await expect(screen.getByRole("button", { name: "Move down" })).toBeFocused();
  });

  test("Page: another page is one tap away and the draft count survives; This page's details are one form", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    await changeWords(page, headline(page), touch, "A headline for the tour");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await openMore(page, headline(page), touch);
    const pages = await openScreen(page, sheet(page), "Switch page", touch);
    await expect(pages.locator('[aria-current="page"]')).toHaveCount(1);
    await axeClean(page);

    // This page's name and search words: one form, saved through the draft route.
    await pages.getByRole("button", { name: /^Title on Google:/ }).click();
    const form = sheet(page, "This page");
    await form.getByLabel("Title on Google").fill("A fresh title for search");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();

    await openMore(page, headline(page), touch);
    const again = await openScreen(page, sheet(page), "Switch page", touch);
    await again.getByRole("button", { name: OTHER_PAGE.name, exact: true }).click();
    await expect(page).toHaveURL(otherPageUrl("$"));
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
  });

  test("a footer phone opens its screen, which says it shows on every page, and the review says so too", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    const phone = page.locator('footer [data-hl-doc="settings:business"] [data-hl-f="/phone"]');
    await phone.scrollIntoViewIfNeeded();
    const dlg = await openThing(page, phone, touch, "Phone, email and address");
    await expect(dlg.getByText(/show on every page\. A change there changes them all\.$/)).toBeVisible();
    await axeClean(page);
    await page.keyboard.press("Escape");
    await changeFooterPhone(page, phone, touch, "555 0188");
    await bar.getByRole("button", { name: "Publish" }).click();
    const review = page.getByRole("dialog", { name: "Ready to publish" });
    await expect(review).toContainText("Shows on every page:");
    await axeClean(page);
  });

  test("Style: a color changes the page at once, an unreadable one is refused in words, and the review shows the preview", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    await openMore(page, headline(page), touch);
    const style = await openScreen(page, sheet(page), "Style", touch);
    if (await brandFixedRefusal(style)) return;
    await expect(style.getByText(EVERY)).toBeVisible();
    await axeClean(page);
    const var0 = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim());
    const swatch = style.locator('button.swatch[aria-label^="Brand color"][aria-pressed="false"]:not(.hard)').first();
    await swatch.click();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim())).not.toBe(var0);
    // Show before takes the draft's colors off; the owner's own color input is refused when it is hard to read, and says why.
    await style.getByLabel("Any brand color").fill("#f5e663");
    await style.getByRole("button", { name: "Use this color for brand color" }).click();
    await expect(style.getByRole("alert").filter({ hasText: /\S/ })).toContainText("hard to read");
    await expect(style.getByText("New fonts show on the page once published.")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await fromChanges(page, /^Show (before|my changes)$/, touch);
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim())).toBe(var0);
    await fromChanges(page, /^Show (before|my changes)$/, touch);

    await bar.getByRole("button", { name: "Publish" }).click();
    const review = page.getByRole("dialog", { name: "Ready to publish" });
    await expect(review.getByText("Brand changes show on a preview first.")).toBeVisible();
    await expect(review).toContainText("Shows on every page:");
    await axeClean(page);
    await review.getByRole("button", { name: "Publish" }).click();
    await expect(bar.getByText("Going live. About five minutes. You can close this.")).toBeVisible();
  });

  test("a fixed image offers Send to a person, and the answer shows", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await ready(page);
    await page.evaluate(() => {
      const wrap = document.querySelectorAll("[data-hl-page] > [data-hl-b]:not([data-hl-gone])")[1]!;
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
    await (touch ? img.tap() : img.click());
    const dlg = sheet(page, "Part of the design");
    await expect(tile(dlg, "Choose a photo")).toHaveCount(0);
    const send = await openScreen(page, dlg, "Send to a person", touch);
    await expect(send.getByText("Goes to Grant at Huston Logic. He replies by email within two business days.").filter({ visible: true })).toBeVisible();
    await axeClean(page);
    await send.getByLabel("What do you need? Say it in your own words.").fill("Please change this picture to our shop front.");
    await send.getByRole("button", { name: "Send to a person" }).click();
    await expect(send.getByRole("status")).not.toBeEmpty();
    await axeClean(page);
  });

  test("two fixed images of one section: the same words about each are two requests, each saying which one is meant", async ({ page, context, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    const rig = await ownerSession(page, context, browserName, undefined, { assets });
    const places: string[] = [];
    page.on("request", (request) => { if (request.url().endsWith("/owner/edit/request")) places.push((request.postDataJSON() as { at: string }).at); });
    await ready(page);
    await page.evaluate(() => {
      const wrap = document.querySelectorAll("[data-hl-page] > [data-hl-b]:not([data-hl-gone])")[1]!;
      for (const id of ["fixed-b", "fixed-a"]) {
        const img = document.createElement("img");
        img.id = id;
        img.src = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
        img.alt = "";
        img.width = 240;
        img.height = 120;
        img.style.display = "block";
        wrap.prepend(img);
      }
    });
    for (const id of ["fixed-a", "fixed-b"]) {
      const img = page.locator(`#${id}`);
      await img.scrollIntoViewIfNeeded();
      await press(img, touch);
      const send = await openScreen(page, sheet(page, "Part of the design"), "Send to a person", touch);
      await send.getByLabel("What do you need? Say it in your own words.").fill("Please change this picture.");
      await press(send.getByRole("button", { name: "Send to a person" }), touch);
      await expect(send.getByRole("status")).toContainText("Sent to Huston Logic");
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog.sheet")).toBeHidden();
    }
    expect(places).toHaveLength(2);
    expect(places[0]).not.toBe(places[1]);
    expect(rig.t.github.issues).toHaveLength(2);
    places.forEach((at, n) => expect(rig.t.github.issues[n]!.body).toContain(`Place: ${at}`));
  });

  test("New: a section is added from the picker", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await ready(page);
    const before = await order(page);
    await openMore(page, headline(page), touch);
    const view = await openScreen(page, sheet(page), "New", touch);
    await axeClean(page);
    await view.getByRole("button", { name: "Section", exact: true }).click();
    await sheet(page, "Add a section").getByRole("button", { name: /^Questions and answers/ }).click();
    await expect(page.locator('[data-hl-sect="new"]')).toHaveCount(1);
    expect((await order(page)).length).toBe(before.length + 1);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  });
});

test.describe("Files and list items for the owner, at 390 wide", () => {
  test("Files: add a photo and a file, see them listed, then pick the photo for an image", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.setViewportSize({ width: 390, height: 844 });
    const { file, src } = photoPage("/edit-demo", "Edit demo");
    const rig = await makeRig({ ...pageFiles(), "src/content/pages/edit-demo.json": JSON.stringify(file, null, 2) + "\n", [`public${src}`]: "image-bytes" }, { assets });
    await webkitHeaders(page, browserName);
    await routeOwner(page, rig);
    await drawPhotoPage(page, "/edit-demo");
    await page.addScriptTag({ url: "/owner/edit/editor.js" });
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();

    const dlg = await openSheet(page, demoHeadline(page), touch);
    const files = await openScreen(page, dlg, "Files", touch);
    await expect(files.getByText("Nothing here yet.")).toBeVisible();
    await axeClean(page);
    // A photo is added and listed, with its name as its description.
    const chooser = page.waitForEvent("filechooser");
    await press(files.getByRole("button", { name: "Add a photo or file" }), touch);
    await chooseFile(page, await chooser, { name: "team.jpg", mimeType: "image/jpeg", buffer: Buffer.from(JPEG) });
    await expect(files.getByText("Photo added: team")).toBeVisible();
    await expect(files.locator("li", { hasText: "team" }).locator("img")).toBeVisible();
    await expect(files.getByText("Not used yet")).toBeVisible();
    await expect(files.getByText("Your AI can see these files and their descriptions when you ask it to use them.")).toBeVisible();
    // A file the Worker refuses is refused in its words.
    const chooser2 = page.waitForEvent("filechooser");
    await press(files.getByRole("button", { name: "Add a photo or file" }), touch);
    await chooseFile(page, await chooser2, { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("just words") });
    await expect(files.getByRole("alert")).not.toBeEmpty();
    // A PDF is listed by name.
    const chooser3 = page.waitForEvent("filechooser");
    await press(files.getByRole("button", { name: "Add a photo or file" }), touch);
    await chooseFile(page, await chooser3, { name: "menu.pdf", mimeType: "application/pdf", buffer: PDF });
    await expect(files.getByText("File added: menu")).toBeVisible();
    await expect(files.getByRole("listitem").filter({ hasText: "menu" })).toBeVisible();
    await axeClean(page);
    expect((await files.getByRole("button", { name: "Add a photo or file" }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await files.getByRole("button", { name: "Back", exact: true }).click();
    await expect(tile(sheet(page), "Files")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();

    // The photo is picked for an image: its description is kept, and the page shows it.
    const holder = page.locator('[data-block="photo-text"] [data-hl-f="/image"]');
    const img = holder.locator("img");
    const alt = await img.getAttribute("alt");
    const sheetNow = await openSheet(page, holder, touch, "Photo");
    await press(sheetNow.getByRole("button", { name: "Pick from your files" }), touch);
    const picker = sheet(page, "Pick from your files");
    await expect(picker.getByRole("button", { name: "team", exact: true })).toBeVisible();
    await expect(picker.getByText("menu", { exact: true })).toHaveCount(0);
    expect((await picker.getByRole("button", { name: "team", exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await axeClean(page);
    await picker.getByRole("button", { name: "team", exact: true }).click();
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(img).toHaveAttribute("src", /\/owner\/uploads\/[a-z0-9]{8}\/preview$/);
    await expect(img).toHaveAttribute("alt", alt!);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    // The Files screen now says where the photo is used, and the description written beside it.
    const used = await openSheet(page, demoHeadline(page), touch);
    const again = await openScreen(page, used, "Files", touch);
    const photoRow = again.getByRole("listitem").filter({ hasText: "team" }).first();
    await expect(photoRow.getByText(/^Used on .+/)).toBeVisible();
    await expect(photoRow.getByText(alt!)).toBeVisible();
    await expect(again.getByRole("listitem").filter({ hasText: "menu" }).getByText("Not used yet")).toBeVisible();
  });

  test("a question is added from New, its words change, then a question is taken out and taken back", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.setViewportSize({ width: 390, height: 844 });
    // A page with real words (the library's example questions), so a copied question passes the placeholder check.
    await openOwnerDemo(page, browserName, ["faq"]);
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const questions = page.locator('[data-block="faq"] [data-hl-f$="/question"]');
    await expect(questions).toHaveCount(2);

    // New > Item in this list walks a new question line by line, then draws it as new and focused.
    await questions.nth(1).scrollIntoViewIfNeeded();
    const dlg = await openSheet(page, questions.nth(1), touch, "Question");
    const add = await openScreen(page, dlg, "New", touch);
    await axeClean(page);
    await press(add.getByRole("button", { name: "Item in this list" }), touch);
    await fillNewItem(page, touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(questions).toHaveCount(3);
    await expect(page.locator('[data-hl-item="new"]')).toHaveCount(1);
    await expect(questions.nth(2)).toBeFocused();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(questions.nth(2)).toHaveAttribute("data-hl-f", /^\/items\/@\d+\/question$/);
    await changeWords(page, questions.nth(2), touch, "Do you deliver?");
    await expect(questions.nth(2)).toHaveText("Do you deliver?");
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
    await axeClean(page);

    // Take out the first question: it folds to a strip, and Take back unfolds it.
    await questions.nth(0).scrollIntoViewIfNeeded();
    const q = await openSheet(page, questions.nth(0), touch, "Question");
    const section = q;
    await press(section.locator('[data-act="item-out"]'), touch);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    const strip = page.getByRole("group", { name: /^Item taken out, not published/ });
    await expect(strip).toBeVisible();
    await expect(page.locator('[data-hl-item="removed"]')).toBeHidden();
    await expect(bar.getByText("3 changes", { exact: true })).toBeVisible();
    await axeClean(page);
    // Show before unfolds it and hides the new question.
    await fromChanges(page, /^Show (before|my changes)$/, touch);
    await expect(page.locator('[data-hl-item="removed"]')).toBeVisible();
    await expect(page.locator('[data-hl-item="new"]')).toBeHidden();
    await fromChanges(page, /^Show (before|my changes)$/, touch);
    await strip.getByRole("button", { name: /^Take back/ }).click();
    await expect(strip).toHaveCount(0);
    await expect(page.locator('[data-hl-item="removed"]')).toHaveCount(0);
    await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();

    // Taking out the new question goes straight away; the list never goes below its minimum.
    await questions.nth(2).scrollIntoViewIfNeeded();
    const n = await openSheet(page, questions.nth(2), touch, "Question");
    const s2 = n;
    await press(s2.locator('[data-act="item-out"]'), touch);
    await expect(questions).toHaveCount(2);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await questions.nth(0).scrollIntoViewIfNeeded();
    const a = await openSheet(page, questions.nth(0), touch, "Question");
    const s3 = a;
    await s3.locator('[data-act="item-out"]').click();
    await questions.nth(1).scrollIntoViewIfNeeded();
    const b = await openSheet(page, questions.nth(1), touch, "Question");
    const s4 = b;
    const last = s4.locator('[data-act="item-out"]');
    await expect(last).toHaveAttribute("aria-disabled", "true");
    await expect(s4.getByText(/needs one question, so this one can't be taken out/)).toBeVisible();
    await axeClean(page);
  });

  test("a refused add says so in the screen, in one plain line", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.setViewportSize({ width: 390, height: 844 });
    await openOwnerDemo(page, browserName, ["faq"]);
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
    const question = page.locator('[data-block="faq"] [data-hl-f$="/question"]').first();
    await question.scrollIntoViewIfNeeded();
    const dlg = await openSheet(page, question, touch, "Question");
    const add = await openScreen(page, dlg, "New", touch);
    await press(add.getByRole("button", { name: "Item in this list" }), touch);
    const card = page.locator("dialog.card[open]");
    await expect(card.locator(":focus")).toHaveCount(1);
    await page.keyboard.type("Do you deliver?");
    await press(card.getByRole("button", { name: "Next", exact: true }), touch);
    await expect(card.locator("#hl-card-label")).toHaveText("Answer");
    // The site never takes a [[placeholder]].
    await page.keyboard.type("[[Ask Sam]]");
    await press(card.getByRole("button", { name: "Done", exact: true }), touch);
    await expect(card.getByRole("alert")).toHaveText("Your site's own rules didn't take that change, so nothing was changed. Try it another way, or send to a person.");
    await press(card.getByRole("button", { name: "Cancel", exact: true }), touch);
    await expect(page.locator('[data-hl-item="new"]')).toHaveCount(0);
  });
});
