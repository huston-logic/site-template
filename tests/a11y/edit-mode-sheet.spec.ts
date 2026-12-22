import { expect, test, type Locator, type Page } from "@playwright/test";
import { registry } from "../../src/blocks/definitions";
import type { AnyBlockDefinition } from "../../src/blocks/schema";
import { showcase } from "../../src/content/showcase";
import { assets, fromChanges, axeClean, headline, HEADLINE_LABEL, JPEG, makeRig, openScreen, order, pageFiles, press, routeOwner, sheet, startWords, tile, type OwnerRig, webkitHeaders, withHeadline, blocksHydrated, openAsk, openMore, openChooser } from "./edit-sheet-support";

// Edit mode build 5 in a real browser (docs/superpowers/specs/2026-12-11-edit-mode-build-5-design.md), as the sheet shows it since
// build 6 (big one-word tiles, a screen for each): one tap opens one sheet from the bottom; words are typed in a card at the top on a touch screen and in place with a mouse; photos, sections, the page and the
// close paths all work from the sheet. Every /owner/** request is answered by the real Worker route code over the editor's fakes,
// as in edit-mode.spec.ts. The phone project runs at 390 by 844 with touch; the desktop project uses the mouse. The same file runs
// in WebKit at 390 wide (`npm run test:sheet`).
const WORDS = "Fresh bread baked every morning in town";

const setCookie = (context: { addCookies(cookies: { name: string; value: string; url: string }[]): Promise<void> }): Promise<void> => context.addCookies([{ name: "hl_edit", value: "1", url: test.info().project.use.baseURL ?? "http://localhost:4822" }]);

/** Changes a thing's words through the sheet: the top card on a touch screen, in place with the keyboard on desktop. */
async function changeWords(page: Page, thing: Locator, touch: boolean, text: string): Promise<void> {
  const box = await startWords(page, thing, touch);
  if (touch) {
    await box.fill(text);
    await box.press("Enter");
  } else {
    await page.keyboard.press("Control+A");
    await page.keyboard.type(text);
    await page.keyboard.press("Enter");
  }
  await expect(thing).toHaveText(text);
}

test.describe("the tap sheet on the home page", () => {
  let rig: OwnerRig;
  test.beforeEach(async ({ page, context, browserName }, testInfo) => {
    if (testInfo.project.name !== "desktop") await page.setViewportSize({ width: 390, height: 844 });
    // The template's page files hold [[placeholders]], which a suggestion never offers; the Worker's copy of the home page has real
    // words for the headline, so the fake AI has something to shorten (the page's HTML still shows the placeholder until it is changed).
    const files = withHeadline(pageFiles(), WORDS);
    rig = await makeRig(files, { assets, ai: {} });
    await setCookie(context);
    await webkitHeaders(page, browserName);
    await routeOwner(page, rig);
  });

  test("a headline: the words at once (top card on a phone, in place with a mouse), Done, and the tiles under More", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name !== "desktop";
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    // The old bar controls moved into the sheet.
    await expect(bar.getByRole("button", { name: "New page" })).toHaveCount(0);
    await expect(bar.getByRole("button", { name: "Ask", exact: true })).toHaveCount(0);

    const node = headline(page);
    await expect(node).toHaveAttribute("tabindex", "0");
    const dlg = await openMore(page, node, mobile, HEADLINE_LABEL);
    await expect(node).toHaveAttribute("data-hl-target", "");
    // More is the tiles; the ask line is not on it.
    await expect(tile(dlg, "Section")).toBeFocused();
    for (const name of ["Section", "Switch page", "New", "Files", "Style", "Business"]) await expect(tile(dlg, name)).toBeVisible();
    for (const name of ["Text", "Button", "Image"]) await expect(tile(dlg, name)).toHaveCount(0);
    await expect(dlg.getByRole("textbox", { name: "Ask for a change" })).toHaveCount(0);
    await expect(dlg.getByRole("button", { name: "Close" })).toBeVisible();
    // The tapped thing sits above the sheet, not under it (beside the side panel on a wide screen), and the sheet is about half the screen at most.
    const box = await node.boundingBox();
    const sheetBox = await dlg.boundingBox();
    if (page.viewportSize()!.width >= 1024) expect(box!.x + box!.width).toBeLessThanOrEqual(sheetBox!.x + 1);
    else expect(box!.y + box!.height).toBeLessThanOrEqual(sheetBox!.y + 1);
    if (mobile) expect(sheetBox!.height).toBeLessThanOrEqual(844 * 0.52 + 1);
    await axeClean(page);

    // A tile opens its screen; Back returns to the tiles with focus on the tile, and Back from there closes the sheet.
    const screen = await openScreen(page, dlg, "Style", mobile);
    await press(screen.getByRole("button", { name: "Back", exact: true }), mobile);
    await expect(tile(dlg, "Style")).toBeFocused();
    await press(dlg.getByRole("button", { name: "Back", exact: true }), mobile);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    // The words again: with the ask box on, nothing comes between the tap and the cursor.
    await press(node, mobile);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    if (mobile) {
      const card = page.getByRole("dialog", { name: HEADLINE_LABEL });
      await expect(card).toBeVisible();
      const ta = card.getByRole("textbox", { name: HEADLINE_LABEL });
      await expect(ta).toBeFocused();
      await axeClean(page);
      await ta.fill("Fresh words for the top");
      // The page shows the words as they are typed, just under the card.
      await expect(node).toHaveText("Fresh words for the top");
      await expect(node).toHaveAttribute("data-hl-editing", "");
      const cardBox = await card.boundingBox();
      const nodeBox = await node.boundingBox();
      expect(nodeBox!.y).toBeGreaterThanOrEqual(cardBox!.y + cardBox!.height);
      await card.getByRole("button", { name: "Done" }).tap();
      await expect(card).toBeHidden();
    } else {
      await expect(page.locator(`[contenteditable][aria-label="${HEADLINE_LABEL}"]`)).toBeFocused();
      await page.keyboard.press("Control+A");
      await page.keyboard.type("Fresh words for the top");
      await page.keyboard.press("Enter");
    }
    await expect(node).toHaveText("Fresh words for the top");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(bar.getByText("Saved. It goes on your site when you tap Publish.")).toBeVisible();
  });

  test("a fixed image says it is part of the design, with a way to ask Huston Logic; the tiles are under More", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name !== "desktop";
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
    // The template's sections draw no photo of their own, so one is put into the second section for the test.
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
    await press(img, mobile);
    let dlg = sheet(page, "Photo");
    await expect(dlg).toBeVisible();
    await expect(dlg.getByText("This photo is part of the section's design, so it can't be changed here.")).toBeVisible();
    // Nothing to change: one way to ask Huston Logic, then Ask and More.
    await expect(tile(dlg, "Choose a photo")).toHaveCount(0);
    await expect(dlg.getByRole("button", { name: "Send this to Huston Logic" })).toBeFocused();
    await expect(tile(dlg, "Ask")).toBeVisible();
    await axeClean(page);
    await press(tile(dlg, "More"), mobile);
    dlg = sheet(page, "More");
    await expect(tile(dlg, "Section")).toBeVisible();
    await press(tile(dlg, "Switch page"), mobile);
    await expect(sheet(page, "Switch page")).toBeVisible();
    await axeClean(page);
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();
  });

  test("New: add a section from the picker; Section: move it from its own screen, and Back returns to the tiles", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name !== "desktop";
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const before = await order(page);

    // New, then Section: the picker is a screen of the same sheet.
    await openMore(page, headline(page), mobile);
    const top = sheet(page, "More");
    await openScreen(page, top, "New", mobile);
    await press(sheet(page, "New").getByRole("button", { name: "Section", exact: true }), mobile);
    await expect(page.getByRole("dialog")).toHaveCount(1);
    const picker = sheet(page, "Add a section");
    await expect(picker).toBeVisible();
    await axeClean(page);
    await picker.getByRole("button", { name: /^Questions and answers/ }).click();
    await expect(picker).toBeHidden();
    await expect(page.locator('[data-hl-sect="new"]')).toHaveCount(1);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    const added = await order(page);
    expect(added.length).toBe(before.length + 1);

    // Any words in the new section lead to its tiles; Section has Move up and Move down.
    const fresh = page.locator('[data-hl-sect="new"] [data-hl-f]').first();
    await fresh.scrollIntoViewIfNeeded();
    const dlg = await openMore(page, fresh, mobile);
    const screen = await openScreen(page, dlg, "Section", mobile);
    // The section was added right after the top one, so it can go down but not up.
    await expect(screen.getByRole("button", { name: "Move up" })).toHaveAttribute("aria-disabled", "true");
    await screen.getByRole("button", { name: "Move down" }).click();
    await expect(bar.getByText(/^Moved .* down, now section \d+ of \d+$/)).toBeAttached();
    // The screen stays open on the moved section, with focus still on Move down.
    await expect(screen.getByRole("button", { name: "Move down" })).toBeFocused();
    expect(await order(page)).not.toEqual(added);
    // Back returns to the tiles, with focus on the Section tile.
    await screen.getByRole("button", { name: "Back", exact: true }).click();
    await expect(tile(dlg, "Section")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();
    // A section added in this draft and moved is still one change.
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  });

  test("Escape, Close, Back and a swipe down close the sheet; Back does not reload the page", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name !== "desktop";
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
    await page.evaluate(() => { (window as unknown as { __kept: number }).__kept = 1; });
    const kept = (): Promise<number | undefined> => page.evaluate(() => (window as unknown as { __kept?: number }).__kept);
    const open = async (): Promise<Locator> => {
      await openMore(page, headline(page), mobile);
      const dlg = sheet(page, "More");
      await expect(dlg).toBeVisible();
      return dlg;
    };

    let dlg = await open();
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();
    await expect(headline(page)).toBeFocused();

    dlg = await open();
    await dlg.getByRole("button", { name: "Close" }).click();
    await expect(dlg).toBeHidden();
    await expect(headline(page)).toBeFocused();

    dlg = await open();
    await page.goBack();
    await expect(dlg).toBeHidden();
    expect(await kept()).toBe(1);
    expect(new URL(page.url()).pathname).toBe("/");

    // After all those, the next open still works, and a swipe down on the handle closes it (the side panel on a wide screen has no handle to drag).
    dlg = await open();
    if (page.viewportSize()!.width >= 1024) return;
    const head = dlg.locator(".shead");
    const hb = await head.boundingBox();
    await page.mouse.move(hb!.x + hb!.width / 2, hb!.y + 20);
    await page.mouse.down();
    await page.mouse.move(hb!.x + hb!.width / 2, hb!.y + 160, { steps: 6 });
    await page.mouse.up();
    await expect(dlg).toBeHidden();
    expect(await kept()).toBe(1);
  });

  test("a tap behind the sheet opens it again for what is under the finger, never a second sheet", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name !== "desktop";
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
    const dlg = await openMore(page, headline(page), mobile);
    const sheetTop = (await dlg.boundingBox())!.y;
    // A spot above the sheet that is not the headline: the top of the page, which is the header.
    const target = await page.evaluate((limit) => {
      const h = document.querySelector("header a, header button");
      if (!h) return null;
      const r = h.getBoundingClientRect();
      return r.bottom < limit && r.top >= 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    }, sheetTop);
    test.skip(target === null, "no header control above the sheet at this size");
    await page.mouse.click(target!.x, target!.y);
    await expect(dlg).toBeHidden();
    // The header's home link is the business name now (build 7, R1): its words are ready to type; a logo or a link opens its own sheet.
    await expect(sheet(page, /^(Link|Edit|Name|Logo)$/).or(page.locator('[contenteditable][aria-label="Name"]')).first()).toBeVisible();
    expect(await page.getByRole("dialog").count()).toBeLessThanOrEqual(1);
  });

  test("the keyboard reaches each section through its quiet mark", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
    const mark = page.getByRole("button", { name: /^Section 1 of \d+: / }).first();
    await expect(mark).toBeAttached();
    // Out of sight and out of the way of taps until it has focus.
    const quiet = await mark.boundingBox();
    expect(quiet === null || quiet.width <= 2).toBeTruthy();
    await mark.focus();
    await expect(mark).toBeFocused();
    await page.keyboard.press("Enter");
    const view = sheet(page, "This part of the page");
    await expect(view).toBeVisible();
    // The section's own screen: move, hide and remove, then Ask and More.
    for (const name of ["Move up", "Move down", "Hide", "Remove", "Ask", "More"]) await expect(tile(view, name)).toBeVisible();
    await expect(view.getByRole("button", { name: "Move up" })).toHaveAttribute("aria-disabled", "true");
    await axeClean(page);
  });

  test("each section's quiet mark sits just before the section, so Tab meets it in reading order", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
    const ok = await page.evaluate(() => {
      const wraps = Array.from(document.querySelectorAll("[data-hl-page] > [data-hl-b]"));
      const before = wraps.map((w) => w.previousElementSibling?.getAttribute("data-hl-strip") ?? "");
      return { count: wraps.length, allMarked: before.every((b) => b.startsWith("mark:")) };
    });
    expect(ok.count).toBeGreaterThan(1);
    expect(ok.allMarked).toBe(true);
    // The last mark is not after the footer: a field of the first section comes before the second mark.
    const second = page.getByRole("button", { name: /^Section 2 of \d+: / }).first();
    const firstMark = page.getByRole("button", { name: /^Section 1 of \d+: / }).first();
    await firstMark.focus();
    await page.keyboard.press("Tab");
    const inFirst = await page.evaluate(() => document.activeElement === document.querySelector("[data-hl-page] > [data-hl-b]")?.querySelector("[data-hl-f]"));
    expect(inFirst).toBe(true);
    await expect(second).not.toBeFocused();
  });

  test("the first visit: a ring and Tap to change on a real headline; taps pass through it, and it goes for good at the first saved change", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name !== "desktop";
    await page.goto("/");
    const hint = page.getByText("Tap to change", { exact: true });
    await expect(hint).toBeVisible();
    const near = async (): Promise<number> => Math.abs((await page.locator(".hintring").boundingBox())!.y + 8 - (await headline(page).boundingBox())!.y);
    expect(await near()).toBeLessThanOrEqual(2);
    await axeClean(page);
    // It stays through a tap that changes nothing, and on the next page.
    await press(headline(page), mobile);
    await expect(page.locator("[contenteditable]")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(hint).toBeVisible();
    await page.setViewportSize({ width: 700, height: 800 });
    await expect.poll(near).toBeLessThanOrEqual(2);
    await page.reload();
    await expect(hint).toBeVisible();
    await changeWords(page, headline(page), mobile, "The first saved change");
    await expect(hint).toHaveCount(0);
    await expect(page.getByText("Saved. It goes on your site when you tap Publish.")).toBeVisible();
    await expect(page.getByText("Saved. It goes on your site when you tap Publish.")).toBeHidden({ timeout: 8000 });
    await page.reload();
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("1 change", { exact: true })).toBeVisible();
    await expect(hint).toHaveCount(0);
    await expect(hint).toHaveCount(0);
  });

  // The chips are an even grid (two by two for four), so no label ever wraps or spills, whatever font the device has.
  test("the suggestion chips sit in an even grid on a phone, each label on one line", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "desktop", "the width is the phone's");
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
    const ask = await openAsk(page, headline(page), true);
    const chips = ask.locator("button.chip");
    await expect(chips).toHaveCount(4);
    const boxes = await chips.evaluateAll((all) =>
      all.map((c) => {
        const r = c.getBoundingClientRect();
        return { top: Math.round(r.top), width: Math.round(r.width), height: r.height, fits: c.scrollWidth <= c.clientWidth };
      }),
    );
    expect(new Set(boxes.map((b) => b.top)).size).toBe(2);
    expect(new Set(boxes.map((b) => b.width)).size).toBe(1);
    for (const b of boxes) {
      expect(b.fits).toBe(true);
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.height).toBeLessThan(56);
    }
  });

  test("Ask under the words is the free ask, in the sheet: a question back, then the change", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name !== "desktop";
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await openAsk(page, headline(page), mobile);
    const ask = sheet(page);
    await expect(ask.getByText(`About this ${HEADLINE_LABEL.toLowerCase()}`)).toBeVisible();
    // On a touch screen the box waits for a tap, so the keyboard does not cover the screen.
    if (mobile) await expect(ask.getByRole("textbox")).not.toBeFocused();
    else await expect(ask.getByRole("textbox")).toBeFocused();
    await axeClean(page);
    await ask.getByRole("textbox").fill("which days");
    await ask.getByRole("button", { name: "Send", exact: true }).click();
    await expect(sheet(page, "Something else").getByText(new RegExp(`^About this ${HEADLINE_LABEL.toLowerCase()}, in “.+”$`))).toBeVisible();
    await expect(ask.getByText("Which days are you closed?")).toBeVisible();
    await ask.getByRole("textbox").fill("Dec 24 and 25");
    await ask.getByRole("button", { name: "Send", exact: true }).click();
    await expect(ask).toBeHidden();
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await fromChanges(page, "Drop last ask", mobile);
    await expect(bar.getByText("No changes yet")).toBeVisible();
  });

  test("a suggestion answer (stubbed): a refusal is said in words, options are picked from, and a pick is saved", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name !== "desktop";
    let calls = 0;
    await page.route("**/owner/edit/ask/suggest", async (route) => {
      calls += 1;
      const credits = { left: 9, monthly: 10, dailyLeft: 3, daily: 3, renews: "tomorrow" };
      if (calls === 1) await route.fulfill({ json: { ok: false, outcome: "cannot", reason: "This is already short.", message: "This is already short.", credits } });
      else await route.fulfill({ json: { ok: true, outcome: "options", options: ["Brighter days start here", "A fresh start"], credits, message: "Pick one" } });
    });
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const text = await openAsk(page, headline(page), mobile);
    await expect(text.getByRole("group", { name: "Or pick one (each uses 1 ask):" })).toBeVisible();
    await expect(text.getByRole("button", { name: "Punchier" })).toBeVisible();
    await press(text.getByRole("button", { name: "Friendlier" }), mobile);
    const refused = page.getByRole("dialog", { name: "Friendlier" });
    await expect(refused.getByText("This is already short.")).toBeVisible();
    await press(refused.getByRole("button", { name: "Back" }), mobile);
    // Back returns to Ask, with focus on the suggestion that was tried.
    await expect(tile(sheet(page, "Ask"), "Friendlier")).toBeFocused();
    await press(sheet(page, "Ask").getByRole("button", { name: "Shorter" }), mobile);
    const view = page.getByRole("dialog", { name: "Shorter" });
    await expect(view.getByText("Pick one")).toBeVisible();
    await expect(view.getByRole("button", { name: "Keep mine" })).toBeVisible();
    await axeClean(page);
    await press(view.getByRole("button", { name: "Brighter days start here" }), mobile);
    await expect(view).toBeHidden();
    await expect(headline(page)).toHaveText("Brighter days start here");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    expect(calls).toBe(2);
  });

  /** The credits the Worker says are left, read the way the editor reads them (the state answer). */
  const creditsLeft = (page: Page): Promise<number> =>
    page.evaluate(async () => {
      const res = (await (await fetch("/owner/edit/state?path=%2F")).json()) as { ask: { credits: { left: number } } };
      return res.ask.credits.left;
    });

  test("suggestions: a chip offers options from the fake AI, picking one saves it, and a credit is used", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name !== "desktop";
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const node = headline(page);
    const first = WORDS.split(/\s+/).slice(0, 3).join(" ");
    const left = await creditsLeft(page);

    const dlg = await openAsk(page, node, mobile);
    await expect(dlg.getByRole("group", { name: "Or pick one (each uses 1 ask):" })).toBeVisible();
    await press(dlg.getByRole("button", { name: "Shorter" }), mobile);
    // The sheet is one dialog whose name follows its view: this one is "Shorter".
    const view = sheet(page, "Shorter");
    await expect(view.getByText("Pick one")).toBeVisible();
    const options = view.locator("button.opt2");
    // Two options from the AI, and Keep mine.
    await expect(options).toHaveCount(3);
    await expect(options.nth(0)).toHaveText(`Short: ${first}`);
    await expect(options.nth(2)).toHaveText("Keep mine");
    await axeClean(page);
    await press(options.nth(0), mobile);
    await expect(view).toBeHidden();
    await expect(node).toHaveText(`Short: ${first}`);
    await expect(node).toHaveAttribute("data-hl-changed", "draft");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    expect(await creditsLeft(page)).toBe(left - 1);
  });

  test("Fix typos on words with nothing to fix says so, and keeps the words", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name !== "desktop";
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const node = headline(page);
    await changeWords(page, node, mobile, "A notypos headline");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    const typos = await openAsk(page, node, mobile);
    await press(typos.getByRole("button", { name: "Fix typos" }), mobile);
    const view = sheet(page, "Fix typos");
    await expect(view.getByText("No typos found.")).toBeVisible();
    await expect(view.locator("button.opt2")).toHaveCount(0);
    await axeClean(page);
    await press(view.getByRole("button", { name: "Back" }), mobile);
    await expect(sheet(page, "Ask")).toBeVisible();
    await expect(node).toHaveText("A notypos headline");
  });

  test("a change goes live: Publish, Publish, the bar says checking, then Live! with the change number", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name !== "desktop";
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await changeWords(page, headline(page), mobile, "Words for the owner walk");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();

    await press(bar.getByRole("button", { name: "Publish" }), mobile);
    const review = page.getByRole("dialog", { name: "Review your changes" });
    await expect(review).toContainText("Words for the owner walk");
    await axeClean(page);
    // The script polls every 15 seconds, from a timer made when it publishes: fake the clock from here on.
    await page.clock.install();
    await press(review.getByRole("button", { name: "Publish" }), mobile);
    await expect(bar.getByText("Going live. About five minutes. You can close this.")).toBeVisible();

    rig.t.github.merge(1);
    await page.clock.fastForward(16_000);
    await expect(bar.getByText("Going live. About five minutes. You can close this.")).toBeVisible();
    rig.t.assets.commit = rig.t.github.pulls[0].mergeCommitSha;
    await page.clock.fastForward(16_000);
    // The page reloads to show what is live; the words are kept for the page that comes back.
    await expect(bar.getByText("Live! Change 1 is on your site.")).toBeVisible();
  });
});

test.describe("the sheet with the ask box off", () => {
  test("words type at once, no suggestions show, and what the line cannot do goes to the Send screen", async ({ page, context, browserName }, testInfo) => {
    const mobile = testInfo.project.name !== "desktop";
    const rig = await makeRig(pageFiles(), { assets });
    await setCookie(context);
    await webkitHeaders(page, browserName);
    await routeOwner(page, rig);
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
    const dlg = await openAsk(page, headline(page), mobile);
    await expect(dlg.getByRole("group", { name: /^Or pick one/ })).toHaveCount(0);
    await expect(dlg.getByRole("button", { name: "Shorter" })).toHaveCount(0);
    await axeClean(page);
    await dlg.getByLabel("Ask for a change").fill("Please change this.");
    await press(dlg.getByRole("button", { name: "Send", exact: true }), mobile);
    await press(dlg.getByRole("button", { name: "Send this to Huston Logic", exact: true }), mobile);
    await expect(sheet(page, "Send this to Huston Logic")).toBeVisible();
    await axeClean(page);
    await press(sheet(page, "Send this to Huston Logic").getByRole("button", { name: "Back", exact: true }), mobile);
    // Back again leaves Ask, and a tap on the words goes straight to typing.
    await press(sheet(page, "Ask").getByRole("button", { name: "Back", exact: true }), mobile);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await press(headline(page), mobile);
    await expect(page.locator("dialog.sheet")).toBeHidden();
    if (mobile) await expect(page.getByRole("dialog", { name: HEADLINE_LABEL }).getByRole("textbox")).toBeFocused();
    else await expect(page.locator("[contenteditable]")).toBeFocused();
  });
});

/** The showcase gives a repeated heading its block and variant; the first block to use a heading keeps it. */
function exampleFor(def: AnyBlockDefinition, variantName: string, seen: Set<string>): Record<string, unknown> {
  const content = def.example as Record<string, unknown>;
  if (typeof content.heading !== "string") return content;
  const heading = seen.has(content.heading) ? `${content.heading} (${def.type}, ${variantName})` : content.heading;
  seen.add(content.heading);
  return { ...content, heading };
}
function showcaseContents(): { type: string; content: Record<string, unknown> }[] {
  const seen = new Set<string>();
  const list: { type: string; content: Record<string, unknown> }[] = [{ type: "hero", content: { title: showcase.title, intro: showcase.intro } }];
  for (const def of registry) for (const variant of def.variants) list.push({ type: def.type, content: exampleFor(def, variant.name, seen) });
  return list;
}

test("a photo: Choose a photo opens the chooser and saves it at once, then the description is changed; an empty one is refused", async ({ page, browserName }, testInfo) => {
  const mobile = testInfo.project.name !== "desktop";
  if (mobile) await page.setViewportSize({ width: 390, height: 844 });
  const contents = showcaseContents();
  const hero = contents[0]!;
  const photo = contents.find((entry) => entry.type === "photo-text")!;
  const cta = contents.find((entry) => entry.type === "closing-cta")!;
  const demo = { path: "/edit-demo", title: "Edit demo", description: "A page made to try Edit mode.", status: "live", blocks: [hero, photo, cta] };
  const src = (photo.content.image as { src: string }).src;
  const rig = await makeRig({ ...pageFiles(), "src/content/pages/edit-demo.json": JSON.stringify(demo, null, 2) + "\n", [`public${src}`]: "image-bytes" });
  // No hl_edit cookie: the editor is loaded by hand, after the showcase is rearranged into a page of three sections.
  await webkitHeaders(page, browserName);
  await routeOwner(page, rig);
  await page.goto("/blocks");
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(blocksHydrated);
  await page.evaluate(() => {
    const heroWrap = document.querySelector('[data-block="hero"][data-hl-b]')!;
    const root = heroWrap.parentElement!;
    const wraps = [heroWrap, document.querySelector('[data-block="photo-text"][data-hl-b]')!, document.querySelector('[data-block="closing-cta"][data-hl-b]')!];
    root.replaceChildren(...wraps);
    wraps.forEach((wrap, i) => wrap.setAttribute("data-hl-b", String(i)));
    root.setAttribute("data-hl-page", "/edit-demo");
  });
  await page.addScriptTag({ url: "/owner/edit/editor.js" });
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No changes yet")).toBeVisible();

  const holder = page.locator('[data-block="photo-text"] [data-hl-f="/image"]');
  await expect(holder).toHaveAttribute("tabindex", "0");
  // The old "Change photo" buttons are gone.
  await expect(page.locator("button[aria-label^='Change photo']")).toHaveCount(0);
  await holder.scrollIntoViewIfNeeded();
  await press(holder, mobile);
  await expect(sheet(page, "Photo")).toBeVisible();
  // The sheet is one dialog whose name follows its screen, so it is found by role from here on.
  const dlg = page.getByRole("dialog");
  await axeClean(page);
  const alt = (await holder.locator("img").getAttribute("alt"))!;
  await openChooser(page, dlg, mobile, { name: "team.jpg", mimeType: "image/jpeg", buffer: Buffer.from(JPEG) });
  // The photo is on the page at once, with the description the old one had; the screen asks whether it still fits.
  await expect(dlg.getByText("Does the description still fit?")).toBeVisible();
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await expect(holder.locator("img")).toHaveAttribute("alt", alt);
  await expect(tile(dlg, "Describe it")).toBeFocused();
  await axeClean(page);
  await openScreen(page, dlg, "Describe it", mobile);
  const description = dlg.getByLabel("Describe the photo");
  await description.fill("");
  await dlg.getByRole("button", { name: "Save" }).click();
  await expect(dlg.getByRole("alert").filter({ hasText: "Describe the photo" })).toBeVisible();
  await description.fill("The team on the shop steps");
  await dlg.getByRole("button", { name: "Save" }).click();
  await expect(dlg).toBeHidden();
  const img = page.locator('[data-block="photo-text"] [data-hl-f="/image"] img');
  await expect(img).toHaveAttribute("src", /\/owner\/uploads\/up\d{6}\/preview$/);
  await expect(img).toHaveAttribute("alt", "The team on the shop steps");
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();

  // Choose what shows, then Describe it, are views of the same sheet.
  await press(holder, mobile);
  await press(dlg.getByRole("button", { name: "Choose what shows" }), mobile);
  await dlg.getByLabel("Top").check();
  await dlg.getByRole("button", { name: "Save" }).click();
  await expect(dlg).toBeHidden();
  await expect(img).toHaveCSS("object-position", /50% 0%|center top|top/);
});
