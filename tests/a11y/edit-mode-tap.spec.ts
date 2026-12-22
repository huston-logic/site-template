import { expect, test, type Locator, type Page } from "@playwright/test";
import { activate, assets, axeClean, headline, HEADLINE_LABEL, isTouch, JPEG, openAsk, openChooser, openMore, openOwnerDemo, openScreen, openThing, ownerSession, pageFiles, press, sheet, tile, typingBox, withHeadline } from "./edit-sheet-support";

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
      await expect(bar.getByText("No unpublished changes")).toBeVisible();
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
      await expect(bar.getByText("No unpublished changes")).toBeVisible();
      expect(asks).toEqual([]);
    });
  }

  test("Ask and More save the words first, exactly as Done does; words that cannot be saved stay and say why", async ({ page, context, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    await ownerSession(page, context, browserName, withHeadline(pageFiles(), WORDS), { assets });
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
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
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
  });

  test("More shows the tiles and each opens its screen, one level deep", async ({ page, context, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    const asks = watchAsks(page);
    await ownerSession(page, context, browserName, withHeadline(pageFiles(), WORDS), { assets, ai: {} });
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No unpublished changes")).toBeVisible();
    const dlg = await openMore(page, headline(page), touch, HEADLINE_LABEL);
    await axeClean(page);
    for (const name of ["Section", "Switch page", "New", "Files", "Style", "Business"]) {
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
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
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
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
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
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    expect(asks).toEqual([]);
  });

  test("a section: its name, then Move, Hide and Remove, then Ask and More", async ({ page, browserName }, testInfo) => {
    const touch = isTouch(testInfo);
    const bar = await open(page, browserName, ["faq", "highlights", "closing-cta"]);
    const wrap = page.locator('[data-block="faq"]');
    await wrap.scrollIntoViewIfNeeded();
    const at = { position: { x: 4, y: 4 } };
    await (touch ? wrap.tap(at) : wrap.click(at));
    const dlg = sheet(page, "Section");
    await expect(dlg).toBeVisible();
    await expect(dlg.getByText("Questions and answers", { exact: true })).toBeVisible();
    await expect(dlg.locator("[data-act]").filter({ visible: true })).toHaveText(["Move up", "Move down", "Hide", "Remove", "Ask", "More"]);
    if (touch) await allShown(dlg);
    await axeClean(page);
    await press(tile(dlg, "Hide"), touch);
    await expect(page.getByRole("button", { name: /^Show again:/ })).toBeVisible();
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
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
    const dlg = sheet(page, "Photo");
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
    const dlg = await openMore(page, page.locator('[data-block="photo-text"] [data-hl-f="/heading"]'), true);
    await openScreen(page, dlg, "Business", true);
    const height = async (): Promise<number> => (await page.locator("dialog.sheet").boundingBox())!.height;
    const small = await height();
    expect(small).toBeLessThanOrEqual(844 * 0.56);
    const top = (await page.locator("dialog.sheet").boundingBox())!;
    const handle = (): Promise<void> => page.locator("dialog.sheet").boundingBox().then((b) => page.touchscreen.tap(b!.x + b!.width / 2, b!.y + 8));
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
    await openScreen(page, await openMore(page, page.locator('[data-block="photo-text"] [data-hl-f="/heading"]'), true), "Business", true);
    await handle();
    await expect.poll(height).toBeGreaterThan(844 * 0.75);
    await axeClean(page);
  });
});
