import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type FileChooser, type Locator, type Page } from "@playwright/test";
import { siteConfig } from "../../site.config";
import { LOGO_WORDS } from "../../src/edit-mode/logo-rules";
import { assets, axeClean, brandColors, brandFixedRefusal, changeWords, chooseFile, drawPhotoPage, headline, isTouch, makePng, makeRig, openScreen, ownerSession, pageFiles, photoPage, press, routeOwner, sheet, SVG, tile, openMore, fromChanges, startWords, webkitHeaders, SITE_NAME } from "./edit-sheet-support";

// Edit mode build 7 (docs/superpowers/specs/2026-12-12-edit-mode-build-7-design.md, E1 to E3, E5), as the owner sees it at 390 wide:
// the Logo screen, fonts that show at once, approved colors first with a warning for the others, an unreadable color with its
// one-tap shade, the business name tapped in the header, and the reasons behind the search text limits. Every /owner/** request
// is answered by the real Worker route code over the editor's fakes.
const WARNING = "This color isn't one of your brand's approved colors. It moves your site away from your brand, and it changes every page.";
const fill = (text: string, w: number, h: number): string => text.replaceAll("{w}", String(w)).replaceAll("{h}", String(h));
const green = (page: Page): Promise<string> => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--hl-green").trim());

// Screenshots of the new screens go where SHOTS_DIR says (never into the repo).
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

test.describe("Edit mode build 7: Style for the owner, at 390 wide", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ownerSession(page, context, browserName, undefined, { assets });
  });
  const toStyle = async (page: Page, touch: boolean): Promise<{ bar: Locator; style: Locator }> => {
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText(/No changes yet|\d+ changes?/)).toBeVisible();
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

  test("the Logo screen takes a good logo, shows it in the header and footer, and Use my business name puts the words back", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const { bar, style } = await toStyle(page, touch);
    if (await brandFixedRefusal(style)) return;
    await expect(style.getByRole("button", { name: /^Logo: your business name, as text/ })).toBeVisible();
    await snap(page, "style-screen.png");
    const logo = await openLogo(style, page, touch);
    await expect(logo.getByText("This shows on every page. A change here changes them all.")).toBeVisible();
    await expect(logo.getByRole("list").getByRole("listitem")).toHaveCount(4);
    await expect(logo.getByRole("button", { name: "Use my business name instead" })).toHaveCount(0);
    await expect(logo.getByLabel("Describe your logo")).not.toHaveValue("");
    await snap(page, "logo-screen.png");
    await axeClean(page);
    await expectTargets(logo);
    await logo.getByLabel("Describe your logo").fill("Acme Plumbing");
    await chooseLogo(page, logo, { name: "logo.png", mimeType: "image/png", buffer: makePng(600, 200) }, touch);
    await expect(logo.getByText("Logo file added. Describe it, then choose Use this logo.")).toBeVisible();
    await snap(page, "logo-chosen.png");
    await axeClean(page);
    await press(logo.getByRole("button", { name: "Use this logo" }), touch);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(sheet(page, "Style")).toBeVisible();
    const header = page.locator('header a[href="/"]').first();
    await expect(header.locator("img")).toHaveCount(1);
    await expect(header).toHaveAttribute("aria-label", "Acme Plumbing, home");
    await expect(header.locator("img")).toHaveAttribute("alt", "");
    expect(await header.locator("img").evaluate((i) => Math.round(i.getBoundingClientRect().height))).toBe(40);
    const footer = page.locator('footer a[href="/"]').first();
    await expect(footer.locator("img")).toHaveCount(1);
    expect(await footer.locator("img").evaluate((i) => Math.round(i.getBoundingClientRect().height))).toBe(36);
    // Show before puts the page's own words back exactly; showing the draft again brings the logo back.
    await page.keyboard.press("Escape");
    await fromChanges(page, /^Show (before|my changes)$/, touch);
    await expect(header.locator("img")).toHaveCount(0);
    await expect(header).toHaveAttribute("aria-label", new RegExp(`${SITE_NAME}, home`));
    await expect(header).toHaveAttribute("data-hl-f", "/name");
    await fromChanges(page, /^Show (before|my changes)$/, touch);
    await expect(header.locator("img")).toHaveCount(1);
    // The logo is a draft: the owner can go back to the business name.
    await openMore(page, headline(page), touch);
    const again = await openScreen(page, sheet(page, "More"), "Style", touch);
    if (await brandFixedRefusal(again)) return;
    await expect(again.getByRole("button", { name: "Logo: Acme Plumbing" })).toBeVisible();
    const logo2 = await openLogo(again, page, touch);
    await press(logo2.getByRole("button", { name: "Use my business name instead" }), touch);
    await expect(sheet(page, "Style")).toBeVisible();
    await expect(header.locator("img")).toHaveCount(0);
    await expect(header).toHaveAttribute("aria-label", new RegExp(`${SITE_NAME}, home`));
    await expect(header).toHaveAttribute("data-hl-f", "/name");
  });

  test("an SVG, a PNG that is too small, too tall or too wide, a PDF and an empty description are refused with their words", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const { style } = await toStyle(page, touch);
    if (await brandFixedRefusal(style)) return;
    const logo = await openLogo(style, page, touch);
    const alert = logo.getByRole("alert").filter({ hasText: /\S/ }).first();
    const saveAlert = logo.getByRole("alert").filter({ hasText: /Choose a logo file first/ });
    await chooseLogo(page, logo, { name: "logo.svg", mimeType: "image/svg+xml", buffer: SVG }, touch);
    await expect(alert).toHaveText(LOGO_WORDS.svg);
    await snap(page, "logo-svg-refused.png");
    await axeClean(page);
    await chooseLogo(page, logo, { name: "small.png", mimeType: "image/png", buffer: makePng(100, 40) }, touch);
    await expect(alert).toHaveText(fill(LOGO_WORDS.tooSmall, 100, 40));
    await chooseLogo(page, logo, { name: "tall.png", mimeType: "image/png", buffer: makePng(200, 300) }, touch);
    await expect(alert).toHaveText(fill(LOGO_WORDS.tooTall, 200, 300));
    await chooseLogo(page, logo, { name: "wide.png", mimeType: "image/png", buffer: makePng(1400, 200) }, touch);
    await expect(alert).toHaveText(fill(LOGO_WORDS.tooWide, 1400, 200));
    await chooseLogo(page, logo, { name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n") }, touch);
    await expect(alert).toHaveText(LOGO_WORDS.notPhoto);
    await chooseLogo(page, logo, { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("just words") }, touch);
    await expect(alert).toHaveText(LOGO_WORDS.notImage);
    // No file chosen yet, then a good file with no description.
    await logo.getByLabel("Describe your logo").fill("");
    await press(logo.getByRole("button", { name: "Use this logo" }), touch);
    await expect(saveAlert).toBeVisible();
    await chooseLogo(page, logo, { name: "logo.png", mimeType: "image/png", buffer: makePng(600, 200) }, touch);
    await expect(logo.getByText("Logo file added. Describe it, then choose Use this logo.")).toBeVisible();
    await press(logo.getByRole("button", { name: "Use this logo" }), touch);
    await expect(logo.getByRole("alert").filter({ hasText: LOGO_WORDS.noAlt })).toBeVisible();
    await logo.getByLabel("Describe your logo").fill("x".repeat(201));
    await press(logo.getByRole("button", { name: "Use this logo" }), touch);
    await expect(logo.getByRole("alert").filter({ hasText: LOGO_WORDS.altTooLong })).toBeVisible();
    await expect(logo.getByRole("button", { name: "Send this to Huston Logic" }).or(logo.getByRole("textbox", { name: "Ask for a change" }))).toBeVisible();
  });

  test("a picked font shows on the page at once, and Show before takes it off", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const { bar, style } = await toStyle(page, touch);
    if (await brandFixedRefusal(style)) return;
    const before = await page.locator("h1").first().evaluate((h) => getComputedStyle(h).fontFamily);
    expect(before).not.toContain("HL Edit");
    await press(style.getByRole("button", { name: /^Headings:/ }), touch);
    const fonts = sheet(page, "Headings font");
    await expect(fonts.getByText("New fonts show on the page once published.")).toHaveCount(0);
    await snap(page, "fonts-screen.png");
    await axeClean(page);
    await expectTargets(fonts);
    await press(fonts.getByRole("button", { name: "Manrope", exact: true }), touch);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect.poll(() => page.locator("h1").first().evaluate((h) => getComputedStyle(h).fontFamily)).toContain("HL Edit Manrope");
    await expect.poll(() => page.evaluate(() => document.fonts.check('16px "HL Edit Manrope"'))).toBe(true);
    await page.keyboard.press("Escape");
    await fromChanges(page, /^Show (before|my changes)$/, touch);
    await expect.poll(() => page.locator("h1").first().evaluate((h) => getComputedStyle(h).fontFamily)).not.toContain("HL Edit");
    await fromChanges(page, /^Show (before|my changes)$/, touch);
    await expect.poll(() => page.locator("h1").first().evaluate((h) => getComputedStyle(h).fontFamily)).toContain("HL Edit Manrope");
    // The body font and the accent font show at once too.
    await openMore(page, headline(page), touch);
    const again = await openScreen(page, sheet(page, "More"), "Style", touch);
    if (await brandFixedRefusal(again)) return;
    await press(again.getByRole("button", { name: /^Body:/ }), touch);
    await press(sheet(page, "Body font").getByRole("button", { name: "Lora", exact: true }), touch);
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain("HL Edit Lora");
  });

  test("approved colors come first, any other color shows the warning, and an unreadable one is not saved", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const { bar, style } = await toStyle(page, touch);
    if (await brandFixedRefusal(style)) return;
    await expect(style.getByRole("status").filter({ hasText: WARNING })).toHaveCount(brandColors("owner").otherApproved ? 0 : 1);
    await expect(style.getByText("Approved colors")).toHaveCount(2);
    await expect(style.getByText("From your brand's style guide")).toHaveCount(2);
    await expect(style.getByText("Other colors")).toHaveCount(2);
    await expect(style.getByLabel("Any brand color")).toBeVisible();
    await expect(style.getByLabel("Any accent color")).toBeVisible();
    await expect(style.getByRole("button", { name: brandColors("owner").currentName })).toHaveAttribute("aria-pressed", "true");
    await expect(style.getByRole("button", { name: "Brand color: pale yellow (#f5e663), hard to read" })).toBeVisible();
    await snap(page, "style-colors.png");
    await expectTargets(style);
    await axeClean(page);
    const var0 = await green(page);
    await press(style.getByRole("button", { name: brandColors("owner").otherName }), touch);
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect.poll(() => green(page)).toBe(brandColors("owner").other);
    await expect(style.getByRole("status").filter({ hasText: WARNING })).toHaveCount(0);
    // An other color works but warns, in words and not by color alone.
    await press(style.getByRole("button", { name: "Brand color: violet (#6d28d9)" }), touch);
        await expect(style.getByRole("status").filter({ hasText: WARNING })).toBeVisible();
    await snap(page, "style-warning.png");
    await axeClean(page);
    // A swatch that is hard to read does not save: it says why and offers the nearest shade.
    await expect.poll(() => green(page)).toBe("#6d28d9");
    await press(style.getByRole("button", { name: "Brand color: pale yellow (#f5e663), hard to read" }), touch);
    const reason = style.getByRole("alert").filter({ hasText: /hard to read/ });
    await expect(reason).toBeVisible();
    await expect.poll(() => green(page)).toBe("#6d28d9");
    await snap(page, "style-unreadable.png");
    await axeClean(page);
    const near = style.getByRole("button", { name: /^Use .* instead$/ });
    await expect(near).toHaveCount(1);
    await expect(near).toBeFocused();
    const nearest = /\((#[0-9a-f]{6})\)/.exec((await near.textContent()) ?? "")![1]!;
    // The button names the shade, so the reason does not repeat it.
    await expect(reason).not.toContainText(nearest);
    await press(near, touch);
    await expect.poll(() => green(page)).toBe(nearest);
    expect(nearest).not.toBe("#f5e663");
    // The owner's own color input is judged the same way.
    await style.getByLabel("Any brand color").fill("#f5e663");
    await press(style.getByRole("button", { name: "Use this color for brand color" }), touch);
    await expect(style.getByRole("alert").filter({ hasText: /hard to read/ })).toBeVisible();
    await expect.poll(() => green(page)).toBe(nearest);
    await expect(style.getByText(/Use .* instead/).first()).toBeVisible();
    expect(var0).not.toBe(nearest);
  });

  test("one full flow by keyboard only: a color, a font and the Logo screen", async ({ page, browserName }, testInfo) => {
    test.skip(isTouch(testInfo) || browserName !== "chromium", "the keyboard flow runs once, in the desktop project");
    // The file chooser is caught from the start: arming it just before Enter raced the key press now and then (STATUS watch item).
    const choosers: FileChooser[] = [];
    page.on("filechooser", (c) => choosers.push(c));
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText(/No changes yet|\d+ changes?/)).toBeVisible();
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
    await key(style.getByRole("button", { name: brandColors("owner").otherName }));
    await expect.poll(() => green(page)).toBe(brandColors("owner").other);
    await key(style.getByRole("button", { name: "Brand color: pale yellow (#f5e663), hard to read" }));
    const near = style.getByRole("button", { name: /^Use .* instead$/ });
    await expect(near).toBeFocused();
    await page.keyboard.press("Enter");
    await expect.poll(() => green(page)).not.toBe(brandColors("owner").other);
    await key(style.getByRole("button", { name: /^Headings:/ }));
    const fonts = sheet(page, "Headings font");
    await expect(fonts).toBeVisible();
    await key(fonts.getByRole("button", { name: "Sora", exact: true }));
    await expect.poll(() => page.locator("h1").first().evaluate((h) => getComputedStyle(h).fontFamily)).toContain("HL Edit Sora");
    await key(sheet(page, "Style").getByRole("button", { name: /^Logo:/ }));
    const logo = sheet(page, "Logo");
    await expect(logo).toBeVisible();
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
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText(/No changes yet|\d+ changes?/)).toBeVisible();
    const name = page.locator('header [data-hl-f="/name"]').first();
    await changeWords(page, name, touch, "Acme Plumbing");
    await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
    await expect(name).toContainText("Acme Plumbing");
    // A logo draft replaces the words; taking the logo back shows the changed name again.
    await openMore(page, headline(page), touch);
    const style = await openScreen(page, sheet(page, "More"), "Style", touch);
    if (await brandFixedRefusal(style)) return;
    const logo = await openLogo(style, page, touch);
    await chooseLogo(page, logo, { name: "logo.png", mimeType: "image/png", buffer: makePng(600, 200) }, touch);
    await expect(logo.getByText("Logo file added. Describe it, then choose Use this logo.")).toBeVisible();
    await press(logo.getByRole("button", { name: "Use this logo" }), touch);
    await expect(page.locator('header a[href="/"] img')).toHaveCount(1);
    await page.keyboard.press("Escape");
    await openMore(page, headline(page), touch);
    const again = await openScreen(page, sheet(page, "More"), "Style", touch);
    if (await brandFixedRefusal(again)) return;
    const logo2 = await openLogo(again, page, touch);
    await press(logo2.getByRole("button", { name: "Use my business name instead" }), touch);
    await expect(page.locator('header a[href="/"] img')).toHaveCount(0);
    await expect(name).toContainText("Acme Plumbing");
  });

  test("a search title or description outside its limit says why", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText(/No changes yet|\d+ changes?/)).toBeVisible();
    await openMore(page, headline(page), touch);
    const meta = await openScreen(page, sheet(page, "More"), "Switch page", touch);
    await press(meta.getByRole("button", { name: /^Title on Google:/ }), touch);
    const view = sheet(page, "This page");
    await expect(view).toBeVisible();
    const title = view.getByLabel("Title on Google");
    await expect(view.locator("#hl-meta-w0")).toBeHidden();
    await title.fill("");
    await expect(view.locator("#hl-meta-w0")).toHaveText("Search results show about 60 characters of a title, so a longer one gets cut off.");
    await expect(view.locator("#hl-meta-w0")).toBeVisible();
    await press(view.getByRole("button", { name: "Save" }), touch);
    await expect(view.getByRole("alert").filter({ hasText: "so a longer one gets cut off" })).toBeVisible();
    await snap(page, "meta-why.png");
    await axeClean(page);
    await title.fill("A fine title");
    await expect(view.locator("#hl-meta-w0")).toBeHidden();
    await view.getByLabel("The line under the title").fill("too short");
    await expect(view.getByText(/Under 50 doesn't tell searchers enough/)).toBeVisible();
  });
});

// A site's own header may draw its logo as a picture with the business name in words beside it (Dylan's site does).
test("a logo with the name in words beside it: the picture opens the logo, the words are typed", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await page.setViewportSize({ width: 390, height: 844 });
  const { file, src } = photoPage("/edit-demo", "Edit demo");
  await webkitHeaders(page, browserName);
  await routeOwner(page, await makeRig({ ...pageFiles(), "src/content/pages/edit-demo.json": JSON.stringify(file, null, 2) + "\n", [`public${src}`]: "image-bytes" }, { assets }));
  await drawPhotoPage(page, "/edit-demo");
  await page.evaluate(() => {
    const link = document.querySelector<HTMLElement>("header a[data-hl-logo]")!;
    if (link.querySelector('img ~ [data-hl-f="/name"]')) return;
    const name = document.createElement("span");
    // The name as it is saved: the editor only takes words that are the site's own.
    name.append(...link.childNodes);
    name.setAttribute("data-hl-doc", "settings:business");
    name.setAttribute("data-hl-f", "/name");
    for (const mark of ["data-hl-doc", "data-hl-f"]) link.removeAttribute(mark);
    const mark = document.createElement("img");
    mark.alt = "";
    mark.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='48'%3E%3Crect width='48' height='48'/%3E%3C/svg%3E";
    link.replaceChildren(mark, name);
    // The editor waits until React has taken over every marked element, and it reads that from this key.
    const key = Object.keys(link).find((k) => k.startsWith("__reactFiber"))!;
    Object.assign(name, { [key]: true });
  });
  await page.addScriptTag({ url: "/owner/edit/editor.js" });
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No changes yet")).toBeVisible();
  const logo = page.locator("header a[data-hl-logo]");
  const words = await startWords(page, logo.locator('[data-hl-f="/name"]'), touch);
  await expect(words).not.toHaveText("");
  await page.keyboard.press("Escape");
  // The picture has no words to focus, so it is pointed at on both.
  if (touch) await logo.locator("img").tap();
  else await logo.locator("img").click();
  await expect(sheet(page, siteConfig.fixedBrand ? undefined : "Logo")).toBeVisible();
});
