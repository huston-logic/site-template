import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { assets, axeClean, brandColors, brandFixedRefusal, chooseFile, headline, isTouch, makePng, openScreen, ownerSession, press, sheet, webkitHeaders, openMore } from "./edit-sheet-support";

// Edit mode build 9 (F3, F4): the Style screen's "Your style now", and every control on Style and Looks showing its change at once with
// the sheet out of the way: a short peek (heading, the picked row, Show the sheet) for four seconds or until tapped, and the changed
// part of the page above the sheet. Owner and demo run the same checks, at 390 wide. With reduced motion there is no peek: the sheet stays
// and the page scrolls the change above it.
const green = (page: Page): Promise<string> => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim());
const rust = (page: Page): Promise<string> => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-rust").trim());
const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
const peeking = (page: Page): Locator => page.locator("dialog.sheet.peek");

/** The changed part of the page is marked, drawn in view, and wholly above the sheet. */
async function expectShownAboveSheet(page: Page): Promise<{ top: number; bottom: number }> {
  const shown = page.locator("[data-hl-shown]");
  await expect(shown).toHaveCount(1);
  await expect(shown).toBeVisible();
  const b = await shown.evaluate((n) => {
    const r = n.getBoundingClientRect();
    const dlg = document.querySelector("#hl-edit-host")?.shadowRoot?.querySelector("dialog.sheet");
    return { top: r.top, bottom: r.bottom, sheetTop: dlg ? dlg.getBoundingClientRect().top : window.innerHeight };
  });
  expect(b.top, "the changed part starts on screen").toBeGreaterThanOrEqual(-1);
  expect(b.top, "the changed part starts above the sheet").toBeLessThan(b.sheetTop - 8);
  expect(Math.min(b.bottom, b.sheetTop), "the changed part is mostly clear of the sheet").toBeGreaterThan(b.top);
  return { top: b.top, bottom: b.bottom };
}

type Mode = { name: string; setup: (page: Page, context: BrowserContext, browserName: string) => Promise<void>; url: string; bar: string; ready: string; logo: boolean };
const MODES: Mode[] = [
  { name: "owner", url: "/", bar: "Edit mode", ready: "No changes yet", logo: true, setup: async (page, context, browserName) => { await ownerSession(page, context, browserName, undefined, { assets }); } },
  { name: "demo", url: "/?try-it", bar: "Edit mode demo", ready: "No changes yet", logo: true, setup: async (page, _context, browserName) => { await webkitHeaders(page, browserName); } },
];

for (const mode of MODES) {
  test.describe(`Edit mode build 9: Style that shows and teaches, ${mode.name}, at 390 wide`, () => {
    test.beforeEach(async ({ page, context, browserName }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await mode.setup(page, context, browserName);
    });
    const toStyle = async (page: Page, touch: boolean): Promise<Locator> => {
      await page.goto(mode.url);
      await expect(page.getByRole("region", { name: mode.bar })).toBeVisible();
      await expect(page.getByRole("region", { name: mode.bar }).getByText(mode.ready, { exact: true })).toBeVisible();
      await headline(page).scrollIntoViewIfNeeded();
      await openMore(page, headline(page), touch);
      return openScreen(page, sheet(page, "More"), "Style", touch);
    };

    test("Your style now names each color and font in plain words, at most twelve words a line", async ({ page }, testInfo) => {
      const style = await toStyle(page, isTouch(testInfo));
      if (await brandFixedRefusal(style)) return;
      const group = style.getByRole("group", { name: "Your style now" });
      await expect(group).toBeVisible();
      const lines = await group.getByRole("listitem").allInnerTexts();
      expect(lines).toHaveLength(5);
      expect(lines[0]).toMatch(/^Brand color, .+: links, small headings and soft backgrounds\.$/);
      expect(lines[1]).toMatch(/^Second color, .+: focus ring, link underlines and warnings\.$/);
      expect(lines[2]).toMatch(/ is for headings\.$/);
      expect(lines[3]).toMatch(/ is for body text\.$/);
      expect(lines[4]).toMatch(/ is for quotes and accents\.$/);
      for (const line of lines) {
        expect(line.split(/\s+/).length, line).toBeLessThanOrEqual(12);
        expect(line).not.toMatch(/\b(hex|token|palette|accent)\b/i);
        expect(line).not.toMatch(/#[0-9a-f]{6}/i);
      }
      await axeClean(page);
    });

    test.describe("with motion allowed", () => {
      test.use({ reducedMotion: "no-preference" });

      test("a color pick lowers the sheet to a peek, shows the change above it, and the sheet comes back after four seconds with focus on the swatch", async ({ page }, testInfo) => {
        const touch = isTouch(testInfo);
        const style = await toStyle(page, touch);
        if (await brandFixedRefusal(style)) return;
        const before = await green(page);
        const target = style.getByRole("button", { name: brandColors(mode.name === "owner" ? "owner" : "site").otherName });
        await press(target, touch);
        await expect(peeking(page)).toBeVisible();
        const sheetNow = peeking(page);
        await expect(sheetNow.getByRole("button", { name: "Show the sheet" })).toBeFocused();
        await expect(sheetNow.getByText(/^Brand color: /)).toBeVisible();
        expect((await sheetNow.boundingBox())!.height, "the peek is short").toBeLessThan(200);
        await expect.poll(() => green(page)).not.toBe(before);
        const after = await green(page);
        const box = await expectShownAboveSheet(page);
        expect(box.bottom).toBeGreaterThan(box.top);
        // The marked part really is drawn in the new color.
        const drawn = await page.locator("[data-hl-shown]").evaluate((n, want) => {
          const cs = getComputedStyle(n);
          return [cs.color, cs.backgroundColor, cs.borderTopColor, cs.outlineColor].includes(want);
        }, rgb(after));
        expect(drawn).toBe(true);
        // Four seconds later the sheet is back, on Style, and focus is on the swatch that was picked.
        await expect(peeking(page)).toHaveCount(0, { timeout: 7000 });
        await expect(sheet(page, "Style").getByRole("group", { name: "Your style now" })).toBeVisible();
        await expect(sheet(page, "Style").locator(":focus")).toHaveCount(1);
        await expect(sheet(page, "Style").getByRole("button", { name: brandColors(mode.name === "owner" ? "owner" : "site").otherName })).toBeFocused();
        expect(await green(page)).toBe(after);
      });

      test("Show the sheet brings the sheet back at once; Any color and Accent show the same way", async ({ page }, testInfo) => {
        const touch = isTouch(testInfo);
        const style = await toStyle(page, touch);
        if (await brandFixedRefusal(style)) return;
        const before = await rust(page);
        await press(style.getByRole("button", { name: /^Accent color: red \(#b91c1c\)/ }), touch);
        await expect(peeking(page)).toBeVisible();
        await expect.poll(() => rust(page)).not.toBe(before);
        await expectShownAboveSheet(page);
        await press(peeking(page).getByRole("button", { name: "Show the sheet" }), touch);
        await expect(peeking(page)).toHaveCount(0);
        const full = sheet(page, "Style");
        await expect(full.getByRole("group", { name: "Accent color" })).toBeVisible();
        await expect(full.locator(":focus")).toHaveCount(1);
        // Any color: pick one that is not approved; the warning shows and the change is shown.
        const other = full.getByLabel("Any accent color");
        await other.evaluate((el: HTMLInputElement) => { el.value = "#7a2e0e"; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); });
        await full.getByRole("button", { name: "Use this color for accent color" }).click();
        await expect(peeking(page)).toBeVisible();
        await expect.poll(() => rust(page)).toBe("#7a2e0e");
        await expectShownAboveSheet(page);
      });

      test("each of the three fonts shows in the page's own words, with the changed part above the peek", async ({ page }, testInfo) => {
        const touch = isTouch(testInfo);
        let style = await toStyle(page, touch);
        if (await brandFixedRefusal(style)) return;
        for (const [row, screen] of [["Headings", "Headings font"], ["Body", "Body font"], ["Accent", "Accent font"]]) {
          await press(style.getByRole("button", { name: new RegExp(`^${row}:`) }), touch);
          const fonts = sheet(page, screen);
          await expect(fonts).toBeVisible();
          await press(fonts.locator('button[aria-pressed="false"]:not(.mic)').first(), touch);
          await expect(peeking(page)).toBeVisible();
          await expect(peeking(page).locator(".peektext").filter({ hasText: /font: / })).toBeVisible();
          const shown = page.locator("[data-hl-shown]");
          await expect(shown).toHaveCount(1);
          await expect.poll(() => shown.evaluate((n) => getComputedStyle(n).fontFamily)).toContain("HL Edit");
          if (row === "Accent") expect(await shown.evaluate((n) => n.matches('[class*="font-voice"], blockquote, em, [class*="italic"]') || n.closest('[class*="font-voice"], blockquote, em') !== null), "the accent font shows on text that uses it").toBe(true);
          await expectShownAboveSheet(page);
          await press(peeking(page).getByRole("button", { name: "Show the sheet" }), touch);
          style = sheet(page, "Style");
          await expect(style).toBeVisible();
        }
      });

      test("a look, and Take it back, show at once", async ({ page }, testInfo) => {
        const touch = isTouch(testInfo);
        const style = await toStyle(page, touch);
        if (await brandFixedRefusal(style)) return;
        const original = await green(page);
        const group = style.getByRole("group", { name: "Looks" });
        await press(group.getByRole("button", { name: /^Try the look / }).first(), touch);
        await expect(peeking(page)).toBeVisible();
        await expect(peeking(page).locator(".peektext").filter({ hasText: /^Look: / })).toBeVisible();
        await expect.poll(() => green(page)).not.toBe(original);
        await expectShownAboveSheet(page);
        await press(peeking(page).getByRole("button", { name: "Show the sheet" }), touch);
        const back = sheet(page, "Style").getByRole("button", { name: "Take it back" });
        await press(back, touch);
        await expect(peeking(page)).toBeVisible();
        await expect(peeking(page).locator(".peektext")).toBeVisible();
        await expect.poll(() => green(page)).toBe(original);
        await expectShownAboveSheet(page);
      });

      test("a logo shows in the header above the peek", async ({ page }, testInfo) => {
        const touch = isTouch(testInfo);
        const style = await toStyle(page, touch);
        if (await brandFixedRefusal(style)) return;
        await press(style.getByRole("button", { name: /^Logo:/ }), touch);
        const logo = sheet(page, "Logo");
        const chooser = page.waitForEvent("filechooser");
        await press(logo.getByRole("button", { name: "Choose a logo file" }), touch);
        await chooseFile(page, await chooser, { name: "logo.png", mimeType: "image/png", buffer: makePng(600, 200) });
        await expect(logo.getByText("Logo file added. Describe it, then choose Use this logo.")).toBeVisible();
        await logo.getByLabel("Describe your logo").fill("Our logo");
        await press(logo.getByRole("button", { name: "Use this logo" }), touch);
        await expect(peeking(page)).toBeVisible();
        await expect(peeking(page).locator(".peektext")).toBeVisible();
        const shown = page.locator("[data-hl-shown]");
        await expect(shown).toHaveCount(1);
        await expect(shown).toBeVisible();
        expect(await shown.evaluate((n) => n.closest("header") !== null || n.closest("footer") !== null)).toBe(true);
        expect((await shown.boundingBox())!.y).toBeGreaterThanOrEqual(-1);
      });

      test("the peek is a real control: targets are 44 px and the page is axe clean", async ({ page }, testInfo) => {
        const touch = isTouch(testInfo);
        const style = await toStyle(page, touch);
        if (await brandFixedRefusal(style)) return;
        await press(style.getByRole("button", { name: brandColors(mode.name === "owner" ? "owner" : "site").otherName }), touch);
        const sheetNow = peeking(page);
        await expect(sheetNow).toBeVisible();
        const boxes = await sheetNow.locator("button:visible").evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect()));
        for (const r of boxes) {
          expect(r.height).toBeGreaterThanOrEqual(44);
          expect(r.width).toBeGreaterThanOrEqual(44);
        }
        await axeClean(page);
      });
    });

    test.describe("with reduced motion", () => {
      test.use({ reducedMotion: "reduce" });

      test("there is no peek: the sheet stays, and the changed part is brought above it", async ({ page }, testInfo) => {
        const touch = isTouch(testInfo);
        const style = await toStyle(page, touch);
        if (await brandFixedRefusal(style)) return;
        const before = await green(page);
        await press(style.getByRole("button", { name: brandColors(mode.name === "owner" ? "owner" : "site").otherName }), touch);
        await expect.poll(() => green(page)).not.toBe(before);
        await expect(peeking(page)).toHaveCount(0);
        await expect(sheet(page, "Style")).toBeVisible();
        await expect(sheet(page, "Style").getByRole("group", { name: "Brand color" })).toBeVisible();
        await expectShownAboveSheet(page);
      });
    });
  });
}
