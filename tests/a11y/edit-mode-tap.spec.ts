import { expect, test, type Locator, type Page } from "@playwright/test";
import { holdBack, activate, assets, axeClean, headline, HEADLINE_LABEL, isTouch, JPEG, openAsk, openChooser, openMore, openOwnerDemo, openScreen, openThing, ownerSession, pageFiles, press, sheet, tile, typingBox, withHeadline, fromChanges } from "./edit-sheet-support";

// Edit mode build 12, PR 2 (docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md, section 5.1): one tap acts. Words get the
// cursor, a photo one big button, a section Move, Hide and Remove, and everything else is under two quiet buttons, Ask and More. The
// phone project taps at 390 by 844; the desktop project uses the mouse and the keyboard at 1280. Every /owner/** request is answered
// by the real Worker routes over the editor's fakes.
const WORDS = "Fresh bread baked every morning in town";

/** Every request that would reach the AI: none of what is tested here may make one. */
function watchAsks(page: Page): string[] {
  const seen: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && /\/(owner\/edit|api\/try-it)\/ask/.test(new URL(request.url()).pathname)) seen.push(request.url());
  });
  return seen;
}
const noSheet = async (page: Page): Promise<void> => {
  await expect(page.locator("dialog.sheet")).toBeHidden();
};
/** Nothing on the thing's screen is cut off: a phone owner sees every button without scrolling. */
const allShown = async (dlg: Locator): Promise<void> => {
  expect(await dlg.locator(".sbody").evaluate((n) => n.scrollHeight - n.clientHeight)).toBeLessThanOrEqual(1);
};
const quiet = (page: Page, name: "Ask" | "More"): Locator => page.getByRole("button", { name, exact: true }).and(page.locator(`[data-act="${name.toLowerCase()}"]`));

test.beforeEach(async ({ page }, testInfo) => {
  await page.setViewportSize(isTouch(testInfo) ? { width: 390, height: 844 } : { width: 1280, height: 800 });
});

test.describe("one tap on words, signed in", () => {
  for (const [name, ai] of [["the ask box off", undefined], ["the ask box on", {}], ["no asks left", { monthlyCredits: 0 }]] as const) {
    test(`with ${name}, a tap on a headline puts the cursor in its words and opens no sheet`, async ({ page, context, browserName }, testInfo) => {
      const touch = isTouch(testInfo);
      const asks = watchAsks(page);
      await ownerSession(page, context, browserName, withHeadline(pageFiles(), WORDS), { assets, ...(ai ? { ai } : {}) });
      await page.goto("/");
      const bar = page.getByRole("region", { name: "Edit mode" });
      await expect(bar.getByText("No changes yet")).toBeVisible();
      await activate(page, headline(page), touch);
      await typingBox(page, touch);
      await noSheet(page);
      for (const which of ["Ask", "More"] as const) {
        const box = (await quiet(page, which).boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
      }
      await axeClean(page);
      await page.keyboard.press("Escape");
      await expect(bar.getByText("No changes yet")).toBeVisible();
      expect(asks).toEqual([]);
    });
  }

  test("Ask and More save the words first, exactly as Done does; words that cannot be saved stay and say why", async ({ page, context, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await ownerSession(page, context, browserName, withHeadline(pageFiles(), WORDS), { assets });
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await activate(page, headline(page), touch);
    const box = await typingBox(page, touch);
    await box.press("Control+A");
    await page.keyboard.press("Delete");
    await press(quiet(page, "More"), touch);
    await expect(page.getByRole("alert").filter({ hasText: "This line can't be empty." })).toBeVisible();
    await noSheet(page);
    await box.focus();
    await page.keyboard.type("Warm bread, every morning");
    await press(quiet(page, "More"), touch);
    await expect(sheet(page, "More")).toBeVisible();
    await expect(headline(page)).toHaveText("Warm bread, every morning");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  });

  test("More shows the tiles and each opens its screen, one level deep", async ({ page, context, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    const asks = watchAsks(page);
    await ownerSession(page, context, browserName, withHeadline(pageFiles(), WORDS), { assets, ai: {} });
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
    const dlg = await openMore(page, headline(page), touch, HEADLINE_LABEL);
    await axeClean(page);
    for (const name of ["Switch page", "New", "Files", "Style", "Business"]) {
      const screen = await openScreen(page, dlg, name, touch);
      await expect(screen.getByRole("textbox", { name: "Ask for a change" })).toHaveCount(0);
      await press(screen.getByRole("button", { name: "Back", exact: true }), touch);
      await expect(sheet(page, "More")).toBeVisible();
      await expect(tile(dlg, name)).toBeFocused();
    }
    await expect(dlg.getByRole("button").last()).toHaveText("Send this to Huston Logic");
    await press(tile(dlg, "Back"), touch);
    await noSheet(page);
    // Ask is its own screen, with the line and what fits a headline.
    const ask = await openAsk(page, headline(page), touch, HEADLINE_LABEL);
    await expect(ask.getByRole("group", { name: "Or pick one (each uses 1 ask):" }).getByRole("button")).toHaveText(["Punchier", "Shorter", "Friendlier", "Fix typos"]);
    await axeClean(page);
    expect(asks).toEqual([]);
  });
});

test.describe("one tap on everything else, signed in", () => {
  const open = async (page: Page, browserName: string, types: readonly string[], options: Parameters<typeof openOwnerDemo>[3] = {}): Promise<Locator> => {
    await openOwnerDemo(page, browserName, types, options);
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    return bar;
  };

  test("a photo: three actions, then Ask and More; a chosen photo is one change at once", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    const asks = watchAsks(page);
    const bar = await open(page, browserName, ["photo-text"], { ai: {} });
    const holder = page.locator('[data-block="photo-text"] [data-hl-f="/image"]');
    const alt = (await holder.locator("img").getAttribute("alt"))!;
    const dlg = await openThing(page, holder, touch, "Photo");
    await expect(dlg.locator("[data-act]").filter({ visible: true })).toHaveText(["Choose a photo", "Choose what shows", "Describe it", "Ask", "More"]);
    await expect(tile(dlg, "Choose a photo")).toBeFocused();
    if (touch) await allShown(dlg);
    await axeClean(page);
    await openChooser(page, dlg, touch, { name: "team.jpg", mimeType: "image/jpeg", buffer: Buffer.from(JPEG) });
    await expect(dlg.getByText("Does the description still fit?")).toBeVisible();
    await expect(dlg.getByText(alt.slice(0, 20))).toBeVisible();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(holder.locator("img")).toHaveAttribute("src", /\/owner\/uploads\/up\d{6}\/preview$/);
    await expect(holder.locator("img")).toHaveAttribute("alt", alt);
    if (touch) await allShown(dlg);
    await axeClean(page);
    // Describing the new photo is still the same one change.
    const words = await openScreen(page, dlg, "Describe it", touch);
    await words.getByLabel("Describe the photo").fill("The team on the shop steps");
    await axeClean(page);
    await press(words.getByRole("button", { name: "Save" }), touch);
    await expect(holder.locator("img")).toHaveAttribute("alt", "The team on the shop steps");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    expect(asks).toEqual([]);
  });

  test("a section: its name, then Move, Hide and Remove, then Ask and More", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await open(page, browserName, ["faq", "highlights", "closing-cta"]);
    const wrap = page.locator('[data-block="faq"]');
    await wrap.scrollIntoViewIfNeeded();
    const at = { position: { x: 4, y: 4 } };
    await (touch ? wrap.tap(at) : wrap.click(at));
    const dlg = sheet(page, "This part of the page");
    await expect(dlg).toBeVisible();
    // Its own heading, never the design's title.
    await expect(dlg.locator(".ssub")).toHaveText(/^\u201c.+\u201d$/);
    await expect(dlg.getByText("Questions and answers")).toHaveCount(0);
    await expect(dlg.locator("[data-act]").filter({ visible: true })).toHaveText(["Move up", "Move down", "Hide", "Remove", "Add a button", "Ask", "More"]);
    if (touch) await allShown(dlg);
    await axeClean(page);
    await press(tile(dlg, "Hide"), touch);
    await expect(page.getByRole("button", { name: /^Show again:/ })).toBeVisible();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  });

  test("a fixed thing says why in one line, and offers Send this to Huston Logic", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await open(page, browserName, ["photo-text"], {
      domTweak: (p) => p.evaluate(() => {
        const img = document.createElement("img");
        img.id = "fixed-test-img";
        img.src = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
        img.alt = "";
        img.width = 240;
        img.height = 120;
        img.style.display = "block";
        document.querySelector('[data-block="photo-text"]')!.prepend(img);
      }),
    });
    const img = page.locator("#fixed-test-img");
    await img.scrollIntoViewIfNeeded();
    await press(img, touch);
    const dlg = sheet(page, "Part of the design");
    await expect(dlg.getByText("This photo is part of the section's design, so it can't be changed here.")).toBeVisible();
    await expect(dlg.locator("[data-act]").filter({ visible: true })).toHaveText(["Send this to Huston Logic", "Ask", "More"]);
    if (touch) await allShown(dlg);
    await axeClean(page);
  });

  test("a tap on the site's own controls works as it does for a visitor", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await open(page, browserName, ["faq"]);
    const summary = page.locator('[data-block="faq"] summary').first();
    await summary.scrollIntoViewIfNeeded();
    const item = page.locator('[data-block="faq"] details').first();
    const was = await item.evaluate((n) => (n as HTMLDetailsElement).open);
    // The empty end of the row, away from the question's words.
    const box = (await summary.boundingBox())!;
    const at = { position: { x: box.width - 6, y: box.height / 2 } };
    await (touch ? summary.tap(at) : summary.click(at));
    await expect.poll(() => item.evaluate((n) => (n as HTMLDetailsElement).open)).toBe(!was);
    await noSheet(page);
    // The question's own words are still words.
    await activate(page, page.locator('[data-block="faq"] [data-hl-f$="/question"]').first(), touch);
    await typingBox(page, touch);
    await page.keyboard.press("Escape");
    if (touch) {
      const menu = page.locator("header").getByRole("button", { name: /menu/i }).first();
      await menu.scrollIntoViewIfNeeded();
      const open0 = await menu.getAttribute("aria-expanded");
      await menu.tap();
      await expect(menu).toHaveAttribute("aria-expanded", open0 === "true" ? "false" : "true");
      await noSheet(page);
    }
  });

  test("the handle: a tap makes a cut-off sheet taller and the next puts it back; a swipe never moves the page behind", async ({ page, browserName }, testInfo) => {
    if (!isTouch(testInfo)) {
      // On a wide screen the sheet is a full-height panel: there is nothing to make taller, and no handle.
      await open(page, browserName, ["photo-text"]);
      await openThing(page, page.locator('[data-block="photo-text"] [data-hl-f="/image"]'), false, "Photo");
      expect((await page.locator("dialog.sheet").boundingBox())!.height).toBeGreaterThanOrEqual(790);
      return;
    }
    await open(page, browserName, ["photo-text"]);
    await openMore(page, page.locator('[data-block="photo-text"] [data-hl-f="/heading"]'), true);
    const height = async (): Promise<number> => (await page.locator("dialog.sheet").boundingBox())!.height;
    const small = await height();
    expect(small).toBeLessThanOrEqual(844 * 0.56);
    // The sheet is under the screen's edge until its first frame: its place is read once it has risen.
    const risen = (): Promise<void> => expect(page.locator("dialog.sheet")).toHaveClass(/(^| )in( |$)/);
    await risen();
    const top = (await page.locator("dialog.sheet").boundingBox())!;
    const handle = async (): Promise<void> => {
      await risen();
      const b = (await page.locator("dialog.sheet").boundingBox())!;
      await page.touchscreen.tap(b.x + b.width / 2, b.y + 8);
    };
    await handle();
    await expect.poll(height).toBeGreaterThan(844 * 0.75);
    expect(await height()).toBeLessThanOrEqual(844 * 0.86);
    // (The taller sheet is scanned at the end: after an axe scan Chromium no longer scrolls for a synthetic touch.)
    await handle();
    await expect.poll(async () => Math.abs((await height()) - small)).toBeLessThanOrEqual(1);
    expect((await page.locator("dialog.sheet").boundingBox())!.y).toBeCloseTo(top.y, 0);
    // A swipe scrolls the sheet's own body, and never the page behind it, not even where the sheet has nothing to scroll.
    if (browserName !== "chromium") return;
    const cdp = await page.context().newCDPSession(page);
    const swipeUp = async (): Promise<void> => {
      const x = 195;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: 740 }] });
      for (let i = 1; i <= 12; i++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: 740 - i * 14 }] });
        await page.waitForTimeout(16); // a finger moves over several frames
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    const body = page.locator("dialog.sheet .sbody");
    const scrolled = await page.evaluate(() => window.scrollY);
    await swipeUp();
    await expect.poll(() => body.evaluate((n) => n.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
    await page.keyboard.press("Escape");
    await noSheet(page);
    const photo = await openThing(page, page.locator('[data-block="photo-text"] [data-hl-f="/image"]'), true, "Photo");
    await allShown(photo);
    const still = await page.evaluate(() => window.scrollY);
    await swipeUp();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.scrollY)).toBe(still);
    await page.keyboard.press("Escape");
    await noSheet(page);
    await openMore(page, page.locator('[data-block="photo-text"] [data-hl-f="/heading"]'), true);
    await handle();
    await expect.poll(height).toBeGreaterThan(844 * 0.75);
    await axeClean(page);
  });
});

test.describe("typing, signed in", () => {
  const start = async (page: Page, context: Parameters<typeof ownerSession>[1], browserName: string, touch: boolean, ai?: Record<string, never>): Promise<{ bar: Locator; box: Locator }> => {
    await ownerSession(page, context, browserName, withHeadline(pageFiles(), WORDS), { assets, ...(ai ? { ai } : {}) });
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await activate(page, headline(page), touch);
    return { bar, box: await typingBox(page, touch) };
  };
  const done = (page: Page): Locator => page.getByRole("button", { name: "Done", exact: true });
  const LONG = "Fresh bread baked every morning ".repeat(12).trim();

  test("the count shows from the first letter, past the limit it says how many too many, and Done says why it cannot save", async ({ page, context, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    const { bar, box } = await start(page, context, browserName, touch);
    await expect(page.getByText(/^\d+ letters left$/)).toBeVisible();
    // A long paste goes in whole; nothing is cut and nothing is lost.
    await box.press("Control+A");
    await box.evaluate((node, text) => {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      node.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, LONG);
    await expect(box).toHaveText(LONG);
    await expect(page.getByText(/^\d+ letters too many$/)).toBeVisible();
    await expect(page.getByText("Headlines stay short so they fit on a phone.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Shorten it for me" })).toHaveCount(0);
    await expect(done(page)).toHaveAttribute("aria-disabled", "true");
    await axeClean(page);
    await done(page).dispatchEvent("click");
    await expect(page.getByRole("alert").filter({ hasText: "Too long to save. Shorten it, or tap Cancel." })).toBeVisible();
    await expect(bar.getByText("No changes yet")).toBeVisible();
    // A tap outside does not lose them either.
    if (touch) await page.touchscreen.tap(195, 700);
    else await page.mouse.click(1240, 500);
    await expect(box).toHaveText(LONG);
    // Selecting all and typing over always works.
    await box.press("Control+A");
    await page.keyboard.type("Warm bread");
    await expect(done(page)).not.toHaveAttribute("aria-disabled", "true");
    await expect(page.getByText("Headlines stay short so they fit on a phone.")).toBeHidden();
    await press(done(page), touch);
    await expect(headline(page)).toHaveText("Warm bread");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  });

  test("a tap outside, on nothing that can change, saves and opens nothing; Cancel and Escape drop the words", async ({ page, context, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    const { bar, box } = await start(page, context, browserName, touch);
    await box.press("Control+A");
    await page.keyboard.type("Not this");
    await press(page.getByRole("button", { name: "Cancel", exact: true }), touch);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await activate(page, headline(page), touch);
    await typingBox(page, touch);
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Nor this");
    await page.keyboard.press("Escape");
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await activate(page, headline(page), touch);
    await typingBox(page, touch);
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Saved by a tap outside");
    // A spot of the page's own that belongs to no section (a tap on another thing goes on to it: edit-mode-lists-flow.spec.ts).
    await page.evaluate(() => {
      const plain = document.createElement("p");
      plain.style.cssText = "position:fixed;right:0;top:480px;width:60px;height:60px;z-index:5";
      document.body.append(plain);
    });
    const width = page.viewportSize()!.width;
    if (touch) await page.touchscreen.tap(width - 30, 510);
    else await page.mouse.click(width - 30, 510);
    await expect(headline(page)).toHaveText("Saved by a tap outside");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(page.locator("[contenteditable]")).toHaveCount(0);
    await noSheet(page);
  });

  test("Where it goes saves the button's words first, then shows where it goes", async ({ page, context, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    const { bar } = await start(page, context, browserName, touch);
    await page.keyboard.press("Escape");
    const label = page.locator('main a [data-hl-f$="/label"]').first();
    await activate(page, label, touch);
    await typingBox(page, touch);
    const goes = page.getByRole("button", { name: /^Where it goes: \S/ });
    // The page by its name, never its address, on a row of its own under Done and Cancel.
    await expect(goes).not.toHaveText(/\//);
    if (touch) expect((await goes.boundingBox())!.y).toBeGreaterThan((await page.getByRole("button", { name: "Cancel", exact: true }).boundingBox())!.y + 40);
    expect((await goes.boundingBox())!.height).toBeLessThan(60);
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Come and see");
    await press(goes, touch);
    await expect(sheet(page, "Change where it goes")).toBeVisible();
    await expect(tile(sheet(page), "Back")).toHaveCount(0);
    await expect(label).toContainText("Come and see");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await axeClean(page);
  });

  test("Shorten it for me asks once, about the typed words, and a version picked goes in the box, not on the site", async ({ page, context, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    const asks = watchAsks(page);
    const { bar, box } = await start(page, context, browserName, touch, {});
    await box.press("Control+A");
    await page.keyboard.insertText(LONG);
    expect(asks).toEqual([]);
    await expect(page.getByText(/^Uses 1 of your AI asks\. \d+ left this month\.$/)).toBeVisible();
    const sent = page.waitForRequest((request) => new URL(request.url()).pathname === "/owner/edit/ask/suggest");
    const held = await holdBack(page, "**/owner/edit/ask/suggest");
    await press(page.getByRole("button", { name: "Shorten it for me" }), touch);
    // The wait is said, not only shown.
    await expect(page.locator("[aria-live=polite]").getByText("Working on it", { exact: true }).first()).toBeAttached();
    held.letGo();
    expect((await sent).postDataJSON()).toMatchObject({ style: "shorter", typed: LONG });
    const versions = page.getByRole("group", { name: "Shorter versions" }).getByRole("button");
    await expect(versions.first()).toBeVisible();
    expect(await versions.count()).toBeLessThanOrEqual(3);
    await axeClean(page);
    const words = (await versions.first().textContent())!;
    await press(versions.first(), touch);
    await expect(box).toHaveText(words);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await press(done(page), touch);
    await expect(headline(page)).toHaveText(words);
    expect(asks).toHaveLength(1);
  });
});

test("the bar: More, the count, Undo and Publish, never more than two rows; the rest is in Your changes", async ({ page, context, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await ownerSession(page, context, browserName, withHeadline(pageFiles(), WORDS), { assets });
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No changes yet")).toBeVisible();
  await expect(bar.getByRole("button")).toHaveText(["Quick changes", "Exit"]);
  const rows = (): Promise<number> => bar.getByRole("button").evaluateAll((all) => new Set(all.map((b) => Math.round(b.getBoundingClientRect().top))).size);
  expect(await rows()).toBe(1);
  await activate(page, headline(page), touch);
  const box = await typingBox(page, touch);
  await box.press("Control+A");
  await page.keyboard.type("One change");
  await page.keyboard.press("Enter");
  await expect(bar.getByRole("button")).toHaveText(["Quick changes", "1 change", "Undo", "Publish"]);
  await axeClean(page);
  for (const width of touch ? [390, 320] : [1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await rows()).toBeLessThanOrEqual(2);
    expect((await bar.boundingBox())!.height).toBeLessThanOrEqual(125);
  }
  await activate(page, bar.getByRole("button", { name: "1 change" }), touch);
  const dlg = sheet(page, "Your changes");
  for (const name of ["Show before", "Discard all changes", "Exit"]) await expect(dlg.getByRole("button", { name, exact: true })).toBeVisible();
  await axeClean(page);
  await press(dlg.getByRole("button", { name: "Show before" }), touch);
  await expect(headline(page)).not.toHaveText("One change");
  await fromChanges(page, "Show my changes", touch);
  await expect(headline(page)).toHaveText("One change");
});
