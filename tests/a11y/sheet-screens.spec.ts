import { mkdirSync } from "node:fs";
import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { siteConfig } from "../../site.config";
import { registry } from "../../src/blocks/definitions";
import type { AnyBlockDefinition } from "../../src/blocks/schema";
import { showcase } from "../../src/content/showcase";
import { assets, brandFixedRefusal, chooseFile, headline, HEADLINE, HEADLINE_LABEL, JPEG, makeRig, openScreen, openSheet, ownerSession, pageFiles, PNG, routeOwner, sheet, tile, type OwnerRig, webkitHeaders, blocksHydrated } from "./edit-sheet-support";

// The pictures for the pull request: the tile sheet at 390 by 844, at twice the pixels, one PNG per screen, on a light and on a dark
// section, for the owner and for the demo, saved to docs/proposals/edit-mode-tile-screens/ (or SHEET_SCREENS_DIR). Only with SHEET_SCREENS=1, in Chromium, so CI never runs it:
//   SHEET_SCREENS=1 npx playwright test tests/a11y/sheet-screens.spec.ts --project mobile
// (the mobile project's width is overridden here). Each shot is the viewport only.
const DIR = process.env.SHEET_SCREENS_DIR ?? "docs/proposals/edit-mode-tile-screens";
const WORDS = "Fresh bread baked every morning in town";

test.skip(!process.env.SHEET_SCREENS, "pictures for the pull request: set SHEET_SCREENS=1");
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, reducedMotion: "no-preference" });

async function shot(page: Page, name: string): Promise<void> {
  mkdirSync(DIR, { recursive: true });
  // A moment for the sheet's spring and the marks' pop to finish: the picture is of the resting state.
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${DIR}/${name}`, type: "png" });
}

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

test.beforeEach(({ browserName }, testInfo) => {
  test.skip(browserName !== "chromium" || testInfo.project.name === "desktop", "one Chromium project only");
});


const TURNSTILE = "window.turnstile={render(e,o){setTimeout(()=>o.callback('t'),0);return 'w'},reset(){},remove(){}};";

/** The sections the walk uses, as in the photo specs: a hero, a photo with text, some questions, and a closing call to action. */
function demoPage(path: string): { path: string; title: string; description: string; status: string; blocks: unknown[] } {
  const contents = showcaseContents();
  const hero = contents[0]!;
  const photo = contents.find((entry) => entry.type === "photo-text")!;
  const faq = contents.find((entry) => entry.type === "faq")!;
  const cta = contents.find((entry) => entry.type === "closing-cta")!;
  return { path, title: "Edit demo", description: "A page made to try Edit mode, with a photo and a button.", status: "live", blocks: [hero, photo, faq, cta] };
}
async function rearrange(page: Page, path: string): Promise<void> {
  await page.goto("/blocks");
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(blocksHydrated);
  await page.evaluate((to) => {
    const heroWrap = document.querySelector('[data-block="hero"][data-hl-b]')!;
    const root = heroWrap.parentElement!;
    const wraps = [heroWrap, document.querySelector('[data-block="photo-text"][data-hl-b]')!, document.querySelector('[data-block="faq"][data-hl-b]')!, document.querySelector('[data-block="closing-cta"][data-hl-b]')!];
    root.replaceChildren(...wraps);
    wraps.forEach((wrap, i) => wrap.setAttribute("data-hl-b", String(i)));
    root.setAttribute("data-hl-page", to);
  }, path);
}
/** A section made dark with the site's own ink and silver (the template has none), to see the sheet over a dark page. */
async function darken(page: Page, block: string): Promise<void> {
  await page.evaluate((b) => {
    const wrap = document.querySelector(`[data-block="${b}"][data-hl-b]`) as HTMLElement;
    wrap.style.background = "var(--hl-ink)";
    wrap.style.color = "var(--hl-silver)";
    wrap.querySelectorAll("h1,h2,h3,p,span").forEach((n) => ((n as HTMLElement).style.color = "var(--hl-silver)"));
  }, block);
}
interface Targets {
  words: Locator;
  button: Locator;
  photo: Locator;
  fixedHost: string;
}

/** Every screen of the sheet, from the tiles to each tile's screen, one picture each. */
async function walk(page: Page, prefix: string, t: Targets, ask: boolean, file: { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
  const snap = (name: string): Promise<void> => shot(page, `${prefix}-${name}.png`);
  const leave = async (): Promise<void> => {
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();
  };
  // Words: the tiles, and with the ask box on the Text screen and the ask.
  let dlg = await openSheet(page, t.words, true);
  await snap("01-tiles-text");
  if (ask) {
    const text = await openScreen(page, dlg, "Text", true);
    await snap("02-text-screen");
    await text.getByRole("button", { name: "Rewrite it for me" }).tap();
    await expect(sheet(page, "Something else")).toBeVisible();
    await snap("03-ask");
  }
  await leave();
  // A button: its tiles, its screen, and where it goes.
  dlg = await openSheet(page, t.button, true);
  await snap("04-tiles-button");
  const buttonScreen = await openScreen(page, dlg, "Button", true);
  await snap("05-button-screen");
  await buttonScreen.getByRole("button", { name: "Change where it goes" }).tap();
  await expect(sheet(page, "Change where it goes")).toBeVisible();
  await snap("06-link-screen");
  await leave();
  // A photo: its tiles and screen.
  dlg = await openSheet(page, t.photo, true);
  await snap("07-tiles-photo");
  await openScreen(page, dlg, "Image", true);
  await snap("08-image-screen");
  await leave();
  // A fixed image: nothing to change here, so the way to ask.
  await page.evaluate((host) => {
    const wrap = document.querySelector(`[data-block="${host}"][data-hl-b]`)!;
    const img = document.createElement("img");
    img.id = "fixed-test-img";
    img.src = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120"><rect width="240" height="120" fill="#d6d3d1"/></svg>');
    img.alt = "";
    img.width = 240;
    img.height = 120;
    img.style.display = "block";
    wrap.prepend(img);
  }, t.fixedHost);
  const fixed = page.locator("#fixed-test-img");
  dlg = await openSheet(page, fixed, true);
  await snap("09-tiles-fixed");
  await openScreen(page, dlg, "Send this to Huston Logic", true);
  await snap("10-send");
  await leave();
  await fixed.evaluate((n) => n.remove());
  // The tiles' own screens, from the words.
  dlg = await openSheet(page, t.words, true);
  await openScreen(page, dlg, "Section", true);
  await snap("11-section");
  await sheet(page).getByRole("button", { name: "Back", exact: true }).tap();
  const pages = await openScreen(page, dlg, "Switch page", true);
  await snap("12-page");
  const meta = pages.getByRole("button", { name: /^Title for search:/ });
  if ((await meta.count()) > 0) {
    await meta.tap();
    await expect(sheet(page, "This page")).toBeVisible();
    await snap("13-meta-form");
  }
  await leave();
  dlg = await openSheet(page, t.words, true);
  const add = await openScreen(page, dlg, "New", true);
  await snap("14-new");
  await add.getByRole("button", { name: "Section", exact: true }).tap();
  await expect(sheet(page, "Add a section").getByRole("button", { name: /^Questions and answers/ })).toBeVisible();
  await snap("15-picker");
  await leave();
  dlg = await openSheet(page, t.words, true);
  const style = await openScreen(page, dlg, "Style", true);
  if (await brandFixedRefusal(style)) return;
  await snap("16-style");
  await style.getByRole("button", { name: /^Headings:/ }).tap();
  await expect(sheet(page, "Headings font")).toBeVisible();
  await snap("17-fonts");
  await leave();
  // Files: empty, then with a photo; and the same list as a picker on an image.
  dlg = await openSheet(page, t.words, true);
  const files = await openScreen(page, dlg, "Files", true);
  await snap("20-files-empty");
  const chooser = page.waitForEvent("filechooser");
  await files.getByRole("button", { name: "Add a photo or file" }).tap();
  await chooseFile(page, await chooser, file);
  await expect(files.getByText(/^Photo added: /)).toBeVisible();
  await snap("21-files");
  await leave();
  dlg = await openSheet(page, t.photo, true);
  const image = await openScreen(page, dlg, "Image", true);
  await image.getByRole("button", { name: "Pick from your files" }).tap();
  await expect(sheet(page, "Pick from your files").getByRole("button").nth(2)).toBeVisible();
  await snap("22-picker");
  await leave();
  // List items: New offers the list, and a taken-out item folds to a strip.
  const question = page.locator('[data-block="faq"] [data-hl-f$="/question"]').first();
  dlg = await openSheet(page, question, true);
  const newScreen = await openScreen(page, dlg, "New", true);
  await expect(newScreen.getByRole("button", { name: "Item in this list" })).toBeVisible();
  await snap("23-new-item");
  await sheet(page).getByRole("button", { name: "Back", exact: true }).tap();
  const section = await openScreen(page, dlg, "Section", true);
  await snap("24-section-item");
  await section.getByRole("button", { name: "Take out this item" }).tap();
  const strip = page.getByRole("group", { name: /^Item taken out, not published/ });
  await expect(strip).toBeVisible();
  await strip.scrollIntoViewIfNeeded();
  await snap("25-item-strip");
  await strip.getByRole("button", { name: /^Take back/ }).tap();
  await expect(strip).toHaveCount(0);
}

const targets = (page: Page, variant: "light" | "dark"): Targets =>
  variant === "light"
    ? { words: page.locator(HEADLINE.selector).first(), button: page.locator('[data-block="closing-cta"] [data-hl-f$="/label"]').first(), photo: page.locator('[data-block="photo-text"] [data-hl-f="/image"]'), fixedHost: "photo-text" }
    : { words: page.locator('[data-block="closing-cta"] [data-hl-f="/heading"]').first(), button: page.locator('[data-block="closing-cta"] [data-hl-f$="/label"]').first(), photo: page.locator('[data-block="photo-text"] [data-hl-f="/image"]'), fixedHost: "closing-cta" };

test("the owner's tiles and screens, light and dark", async ({ page, context, browserName }) => {
  test.setTimeout(300_000);
  const demo = demoPage("/edit-demo");
  const src = ((demo.blocks[1] as { content: { image: { src: string } } }).content.image).src;
  const rig: OwnerRig = await makeRig({ ...pageFiles(), "src/content/pages/edit-demo.json": JSON.stringify(demo, null, 2) + "\n", [`public${src}`]: "image-bytes" }, { ai: {}, assets });
  await webkitHeaders(page, browserName);
  await routeOwner(page, rig);
  await rearrange(page, "/edit-demo");
  await page.addScriptTag({ url: "/owner/edit/editor.js" });
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No unpublished changes")).toBeVisible();
  await walk(page, "owner-light", targets(page, "light"), true, { name: "team.jpg", mimeType: "image/jpeg", buffer: Buffer.from(JPEG) });
  await darken(page, "closing-cta");
  await darken(page, "photo-text");
  await darken(page, "faq");
  await walk(page, "owner-dark", targets(page, "dark"), true, { name: "shop.jpg", mimeType: "image/jpeg", buffer: Buffer.from(JPEG) });
  void context;
});

test("the demo's tiles and screens, light and dark", async ({ page, browserName }) => {
  test.setTimeout(300_000);
  await webkitHeaders(page, browserName);
  const editorJsPath = "../../worker/editor/edit-mode/try-it/editor-js";
  const { tryItEditorJs } = (await import(editorJsPath)) as { tryItEditorJs(o: { colors: Record<string, string>; photoBytes: number; ai: boolean; turnstileSiteKey: string | null }): string };
  const script = tryItEditorJs({ colors: siteConfig.editor.pageColors, photoBytes: 20_000_000, ai: true, turnstileSiteKey: "1x00000000000000000000AA" });
  await page.route("**/_try-it/editor.js", (route: Route) => route.fulfill({ status: 200, contentType: "application/javascript", body: script }));
  await page.route("https://challenges.cloudflare.com/**", (route: Route) => route.fulfill({ status: 200, contentType: "text/javascript", body: TURNSTILE }));
  await page.route("**/api/try-it/ask", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, visitorLeft: 3, visitorAsks: 5, siteLeft: true, maxAskChars: 500 }) }),
  );
  const demo = demoPage("/try-demo");
  const { tryItPage } = await import("../../src/edit-mode/try-it-pages");
  const file = tryItPage(demo as never, registry, { contactPath: "/contact", catalogPath: null });
  await page.route("**/_try-it/pages/try-demo.json", (route: Route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(file) }));
  await rearrange(page, "/try-demo");
  await page.addScriptTag({ url: "/_try-it/editor.js" });
  await expect(page.getByRole("region", { name: "Edit mode demo" }).getByText("No changes yet")).toBeVisible();
  // The ask box shows once the demo's status has come back.
  await expect.poll(async () => {
    const dlg = await openSheet(page, targets(page, "light").words, true);
    await tile(dlg, "Text").tap();
    const there = await sheet(page, "Text").count();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();
    return there;
  }).toBe(1);
  await walk(page, "demo-light", targets(page, "light"), true, { name: "team.png", mimeType: "image/png", buffer: PNG });
  await darken(page, "closing-cta");
  await darken(page, "photo-text");
  await darken(page, "faq");
  await walk(page, "demo-dark", targets(page, "dark"), true, { name: "shop.png", mimeType: "image/png", buffer: PNG });
});

test("the owner's hint, the top card and the live celebration", async ({ page, context, browserName }) => {
  test.setTimeout(120_000);
  const files = pageFiles();
  files["src/content/pages/home.json"] = files["src/content/pages/home.json"]!.replace("[[Hero headline]]", WORDS);
  const rig: OwnerRig = await ownerSession(page, context, browserName, files, { ai: {}, assets });
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No unpublished changes")).toBeVisible();
  await expect(page.getByText("Tap anything to change it.")).toBeVisible();
  await shot(page, "00-hint.png");
  const hero = headline(page);
  await hero.tap();
  await sheet(page, HEADLINE_LABEL).getByRole("button", { name: "Text", exact: true }).tap();
  await sheet(page, "Text").getByRole("button", { name: "Change the words", exact: true }).tap();
  const box = page.getByRole("dialog", { name: HEADLINE_LABEL }).getByRole("textbox");
  await expect(box).toBeFocused();
  await box.fill("Warm bread, every morning");
  await shot(page, "18-top-card-typing.png");
  await box.press("Enter");
  await expect(hero).toHaveText("Warm bread, every morning");
  await bar.getByRole("button", { name: "Review and publish" }).tap();
  const review = page.getByRole("dialog", { name: "Review your changes" });
  await expect(review).toBeVisible();
  await page.clock.install();
  await review.getByRole("button", { name: "Publish" }).tap();
  await expect(bar.getByText("Change 1: checking")).toBeVisible();
  rig.t.github.merge(1);
  await page.clock.fastForward(16_000);
  await expect(bar.getByText("Change 1: going live")).toBeVisible();
  rig.t.assets.commit = rig.t.github.pulls[0].mergeCommitSha;
  await page.clock.fastForward(16_000);
  await expect(bar.getByText("Live! Change 1 is on your site.")).toBeVisible();
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${DIR}/19-live.png`, type: "png" });
});
