import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type FileChooser, type Locator, type Page } from "@playwright/test";
import { LOGO_WORDS } from "../../src/edit-mode/logo-rules";
import { axeClean, brandColors, brandFixedRefusal, changeWords, chooseFile, expectNoWrites, headline, isTouch, makePng, openScreen, press, sheet, SVG, tile, watch, webkitHeaders, openMore, fromChanges, OTHER_FONT, SITE_NAME } from "./edit-sheet-support";

// Edit mode build 7 in try-it mode (the demo), at 390 wide with no sign-in: the same Style and Logo screens, colors judged in the
// browser (window.HLJudge), a logo that stays in the tab as a data: URL, fonts that show at once, and nothing sent to /owner/**.
const WARNING = "This color isn't one of your brand's approved colors. It moves your site away from your brand, and it changes every page.";
const fill = (text: string, w: number, h: number): string => text.replaceAll("{w}", String(w)).replaceAll("{h}", String(h));
const green = (page: Page): Promise<string> => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim());

async function snap(page: Page, name: string): Promise<void> {
  const dir = process.env.SHOTS_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, name) });
}

async function expectTargets(scope: Locator, minimum = 44): Promise<void> {
  const boxes = await scope.locator("button:visible, input:visible, a:visible, textarea:visible").evaluateAll((nodes) => nodes.map((n) => ({ name: (n.getAttribute("aria-label") ?? n.textContent ?? n.tagName).trim().slice(0, 40), h: n.getBoundingClientRect().height, w: n.getBoundingClientRect().width })));
  for (const box of boxes) {
    expect(box.h, `${box.name} is tall enough`).toBeGreaterThanOrEqual(minimum);
    expect(box.w, `${box.name} is wide enough`).toBeGreaterThanOrEqual(minimum);
  }
}

test.describe("Edit mode build 7: Style in try-it mode, at 390 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });
  const toStyle = async (page: Page, touch: boolean): Promise<{ bar: Locator; style: Locator }> => {
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await headline(page).scrollIntoViewIfNeeded();
    await openMore(page, headline(page), touch);
    const style = await openScreen(page, sheet(page, "More"), "Style", touch);
    return { bar, style };
  };
  const chooseLogo = async (page: Page, logo: Locator, file: { name: string; mimeType: string; buffer: Buffer }, touch: boolean): Promise<void> => {
    const chooser = page.waitForEvent("filechooser");
    await press(logo.getByRole("button", { name: "Choose a logo file" }), touch);
    await chooseFile(page, await chooser, file);
  };
  const openLogo = async (style: Locator, page: Page, touch: boolean): Promise<Locator> => {
    await press(style.getByRole("button", { name: /^Logo:/ }), touch);
    const logo = sheet(page, "Logo");
    await expect(logo).toBeVisible();
    return logo;
  };

  test("the Logo screen takes a good logo in this tab only, shows it in the header, and Use my business name puts the words back", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    const { bar, style } = await toStyle(page, touch);
    if (await brandFixedRefusal(style)) return;
    await snap(page, "demo-style-screen.png");
    const logo = await openLogo(style, page, touch);
    await expect(logo.getByText("This shows on every page. A change here changes them all.")).toBeVisible();
    await expect(logo.getByRole("list").getByRole("listitem")).toHaveCount(4);
    await expect(logo.getByRole("button", { name: "Use my business name instead" })).toHaveCount(0);
    await snap(page, "demo-logo-screen.png");
    await axeClean(page);
    await expectTargets(logo);
    await logo.getByLabel("Describe your logo").fill("Acme Plumbing");
    await chooseLogo(page, logo, { name: "logo.png", mimeType: "image/png", buffer: makePng(600, 200) }, touch);
    await expect(logo.getByText("Logo file added. Describe it, then choose Use this logo.")).toBeVisible();
    await axeClean(page);
    await press(logo.getByRole("button", { name: "Use this logo" }), touch);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    const header = page.locator('header a[href="/"]').first();
    await expect(header.locator("img")).toHaveCount(1);
    await expect(header.locator("img")).toHaveAttribute("src", /^data:image\/png/);
    await expect(header).toHaveAttribute("aria-label", "Acme Plumbing, home");
    expect(await header.locator("img").evaluate((i) => Math.round(i.getBoundingClientRect().height))).toBe(40);
    await expect(page.locator('footer a[href="/"] img')).toHaveCount(1);
    await page.keyboard.press("Escape");
    await fromChanges(page, /^Show (before|my changes)$/, touch);
    await expect(header.locator("img")).toHaveCount(0);
    await expect(header).toHaveAttribute("aria-label", new RegExp(`${SITE_NAME}, home`));
    await fromChanges(page, /^Show (before|my changes)$/, touch);
    await expect(header.locator("img")).toHaveCount(1);
    await openMore(page, headline(page), touch);
    const again = await openScreen(page, sheet(page, "More"), "Style", touch);
    if (await brandFixedRefusal(again)) return;
    const logo2 = await openLogo(again, page, touch);
    await press(logo2.getByRole("button", { name: "Use my business name instead" }), touch);
    await expect(sheet(page, "Style")).toBeVisible();
    await expect(header.locator("img")).toHaveCount(0);
    await expect(header).toHaveAttribute("data-hl-f", "/name");
    expectNoWrites(seen);
  });

  test("an SVG, a PNG that is too small, a PDF and a missing description are refused with their words", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const { style } = await toStyle(page, touch);
    if (await brandFixedRefusal(style)) return;
    const logo = await openLogo(style, page, touch);
    const alert = logo.getByRole("alert").filter({ hasText: /\S/ }).first();
    await chooseLogo(page, logo, { name: "logo.svg", mimeType: "image/svg+xml", buffer: SVG }, touch);
    await expect(alert).toHaveText(LOGO_WORDS.svg);
    await snap(page, "demo-logo-svg-refused.png");
    await axeClean(page);
    await chooseLogo(page, logo, { name: "small.png", mimeType: "image/png", buffer: makePng(100, 40) }, touch);
    await expect(alert).toHaveText(fill(LOGO_WORDS.tooSmall, 100, 40));
    await chooseLogo(page, logo, { name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") }, touch);
    await expect(alert).toHaveText(LOGO_WORDS.notPhoto);
    await chooseLogo(page, logo, { name: "logo.png", mimeType: "image/png", buffer: makePng(600, 200) }, touch);
    await expect(logo.getByText("Logo file added. Describe it, then choose Use this logo.")).toBeVisible();
    await logo.getByLabel("Describe your logo").fill("");
    await press(logo.getByRole("button", { name: "Use this logo" }), touch);
    await expect(logo.getByRole("alert").filter({ hasText: LOGO_WORDS.noAlt })).toBeVisible();
  });

  test("a picked font shows on the page at once, and Show before takes it off", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const { bar, style } = await toStyle(page, touch);
    if (await brandFixedRefusal(style)) return;
    expect(await page.locator("h1").first().evaluate((h) => getComputedStyle(h).fontFamily)).not.toContain("HL Edit");
    await press(style.getByRole("button", { name: /^Headings:/ }), touch);
    const fonts = sheet(page, "Headings font");
    await snap(page, "demo-fonts-screen.png");
    await axeClean(page);
    await expectTargets(fonts);
    await press(fonts.getByRole("button", { name: OTHER_FONT, exact: true }), touch);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect.poll(() => page.locator("h1").first().evaluate((h) => getComputedStyle(h).fontFamily)).toContain(`HL Edit ${OTHER_FONT}`);
    await expect.poll(() => page.evaluate((name) => document.fonts.check(`16px "HL Edit ${name}"`), OTHER_FONT)).toBe(true);
    await page.keyboard.press("Escape");
    await fromChanges(page, /^Show (before|my changes)$/, touch);
    await expect.poll(() => page.locator("h1").first().evaluate((h) => getComputedStyle(h).fontFamily)).not.toContain("HL Edit");
  });

  test("approved colors first, other colors with the warning, an unreadable swatch and an unreadable Any color give the one-tap shade", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const seen = watch(page);
    const { bar, style } = await toStyle(page, touch);
    if (await brandFixedRefusal(style)) return;
    const status = style.getByRole("status").filter({ hasText: WARNING });
    await expect(status).toHaveCount(0);
    await expect(style.getByText("Approved colors")).toHaveCount(2);
    await expect(style.getByText("Other colors")).toHaveCount(2);
    await expect(style.getByLabel("Any brand color")).toBeVisible();
    await expect(style.getByLabel("Any accent color")).toBeVisible();
    await expect(style.getByRole("button", { name: brandColors().currentName })).toHaveAttribute("aria-pressed", "true");
    await snap(page, "demo-style-colors.png");
    await expectTargets(style);
    await axeClean(page);
    await press(style.getByRole("button", { name: brandColors().otherName }), touch);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect.poll(() => green(page)).toBe(brandColors().other);
    await expect(status).toHaveCount(brandColors().otherApproved ? 0 : 1);
    await press(style.getByRole("button", { name: "Brand color: violet (#6d28d9)" }), touch);
    await expect(status).toBeVisible();
    await snap(page, "demo-style-warning.png");
    await axeClean(page);
    await expect.poll(() => green(page)).toBe("#6d28d9");
    // A swatch that is hard to read does not save: its reason, and one button for the nearest shade.
    await press(style.getByRole("button", { name: "Brand color: pale yellow (#f5e663), hard to read" }), touch);
    await expect(style.getByRole("alert").filter({ hasText: /hard to read/ })).toBeVisible();
    await expect.poll(() => green(page)).toBe("#6d28d9");
    const near = style.getByRole("button", { name: /^Use .* instead$/ });
    await expect(near).toHaveCount(1);
    await expect(near).toBeFocused();
    await snap(page, "demo-style-unreadable.png");
    await axeClean(page);
    const nearest = /\((#[0-9a-f]{6})\)/.exec((await near.textContent()) ?? "")![1]!;
    await press(near, touch);
    await expect.poll(() => green(page)).toBe(nearest);
    expect(nearest).not.toBe("#f5e663");
    // Any color: a readable one is saved, an unreadable one is refused with its nearest shade.
    await style.getByLabel("Any brand color").fill("#1d4ed8");
    await press(style.getByRole("button", { name: "Use this color for brand color" }), touch);
    await expect.poll(() => green(page)).toBe("#1d4ed8");
    await style.getByLabel("Any brand color").fill("#f5e663");
    await press(style.getByRole("button", { name: "Use this color for brand color" }), touch);
    await expect(style.getByRole("alert").filter({ hasText: /hard to read/ })).toBeVisible();
    await expect.poll(() => green(page)).toBe("#1d4ed8");
    await expect(style.getByRole("button", { name: /^Use .* instead$/ })).toHaveCount(1);
    // The accent color is judged the same way.
    await press(style.getByRole("button", { name: "Accent color: light orange (#fb923c), hard to read" }), touch);
    await expect(style.getByRole("alert").filter({ hasText: /hard to read/ }).last()).toBeVisible();
    expectNoWrites(seen);
  });

  test("one full flow by keyboard only: a color, a font and the Logo screen", async ({ page, browserName }, testInfo) => {
    test.skip(isTouch(testInfo) || browserName !== "chromium", "the keyboard flow runs once, in the desktop project");
    // The file chooser is caught from the start: arming it just before Enter raced the key press now and then (STATUS watch item).
    const choosers: FileChooser[] = [];
    page.on("filechooser", (c) => choosers.push(c));
    await page.goto("/?try-it");
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
    // Enter on the headline puts the cursor in its words; More is one of the buttons that go with them, reached and pressed by keyboard.
    const dlg = await openMore(page, headline(page), false);
    await tile(dlg, "Style").focus();
    await page.keyboard.press("Enter");
    const style = sheet(page, "Style");
    if (await brandFixedRefusal(style)) return;
    await expect(style).toBeVisible();
    await expect(style.locator(":focus")).toHaveCount(1);
    const key = async (target: Locator): Promise<void> => {
      await target.focus();
      await page.keyboard.press("Enter");
    };
    await key(style.getByRole("button", { name: brandColors().otherName }));
    await expect.poll(() => green(page)).toBe(brandColors().other);
    await key(style.getByRole("button", { name: "Brand color: pale yellow (#f5e663), hard to read" }));
    await expect(style.getByRole("button", { name: /^Use .* instead$/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect.poll(() => green(page)).not.toBe(brandColors().other);
    await key(style.getByRole("button", { name: /^Headings:/ }));
    const fonts = sheet(page, "Headings font");
    await expect(fonts).toBeVisible();
    await key(fonts.getByRole("button", { name: OTHER_FONT, exact: true }));
    await expect.poll(() => page.locator("h1").first().evaluate((h) => getComputedStyle(h).fontFamily)).toContain(`HL Edit ${OTHER_FONT}`);
    await key(sheet(page, "Style").getByRole("button", { name: /^Logo:/ }));
    const logo = sheet(page, "Logo");
    await expect(logo.getByRole("button", { name: "Choose a logo file" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect.poll(() => choosers.length).toBe(1);
    await chooseFile(page, choosers[0] as FileChooser, { name: "logo.png", mimeType: "image/png", buffer: makePng(600, 200) });
    await expect(logo.getByText("Logo file added. Describe it, then choose Use this logo.")).toBeVisible();
    await key(logo.getByLabel("Describe your logo"));
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Keyboard Plumbing");
    await key(logo.getByRole("button", { name: "Use this logo" }));
    await expect(page.locator('header a[href="/"]').first()).toHaveAttribute("aria-label", "Keyboard Plumbing, home");
  });

  test("the business name is tapped in the header and changed, and it keeps working after a logo comes and goes", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const name = page.locator('header [data-hl-f="/name"]').first();
    await changeWords(page, name, touch, "Acme Plumbing");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(name).toContainText("Acme Plumbing");
    await openMore(page, headline(page), touch);
    const style = await openScreen(page, sheet(page), "Style", touch);
    if (await brandFixedRefusal(style)) return;
    const logo = await openLogo(style, page, touch);
    await chooseLogo(page, logo, { name: "logo.png", mimeType: "image/png", buffer: makePng(600, 200) }, touch);
    await expect(logo.getByText("Logo file added. Describe it, then choose Use this logo.")).toBeVisible();
    await press(logo.getByRole("button", { name: "Use this logo" }), touch);
    await expect(page.locator('header a[href="/"] img')).toHaveCount(1);
    await page.keyboard.press("Escape");
    await openMore(page, headline(page), touch);
    const again = await openScreen(page, sheet(page), "Style", touch);
    if (await brandFixedRefusal(again)) return;
    const logo2 = await openLogo(again, page, touch);
    await press(logo2.getByRole("button", { name: "Use my business name instead" }), touch);
    await expect(page.locator('header a[href="/"] img')).toHaveCount(0);
    await expect(name).toContainText("Acme Plumbing");
  });

  test("a search title outside its limit says why", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/?try-it");
    await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
    await openMore(page, headline(page), touch);
    const pages = await openScreen(page, sheet(page), "Switch page", touch);
    await press(pages.getByRole("button", { name: /^Title on Google:/ }), touch);
    const view = sheet(page, "This page");
    await expect(view.locator("#hl-meta-w0")).toBeHidden();
    await view.getByLabel("Title on Google").fill("");
    await expect(view.locator("#hl-meta-w0")).toHaveText("Search results show about 60 characters of a title, so a longer one gets cut off.");
    await press(view.getByRole("button", { name: "Save" }), touch);
    await expect(view.getByRole("alert").filter({ hasText: "so a longer one gets cut off" })).toBeVisible();
    await view.getByLabel("The line under the title").fill("too short");
    await expect(view.getByText(/Under 50 doesn't tell searchers enough/).first()).toBeVisible();
    await axeClean(page);
  });
});
