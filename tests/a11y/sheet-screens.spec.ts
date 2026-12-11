import { mkdirSync } from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";
import { siteConfig } from "../../site.config";
import { registry } from "../../src/blocks/definitions";
import type { AnyBlockDefinition } from "../../src/blocks/schema";
import { showcase } from "../../src/content/showcase";
import { assets, chooseFile, headline, JPEG, ownerSession, pageFiles, rigs, routeOwner, sheet, webkitHeaders, type OwnerRig } from "./edit-sheet-support";

// The pictures for the pull request: the tap sheet at 390 by 844, at twice the pixels, one PNG per state, saved to
// docs/proposals/edit-mode-sheet-screens/. Only with SHEET_SCREENS=1, in Chromium, so CI never runs it:
//   SHEET_SCREENS=1 npx playwright test tests/a11y/sheet-screens.spec.ts --project mobile
// (the mobile project's width is overridden here). Each shot is the viewport only.
const DIR = "docs/proposals/edit-mode-sheet-screens";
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

test("the owner's sheet, state by state", async ({ page, context, browserName }) => {
  test.setTimeout(120_000);
  const files = pageFiles();
  files["src/content/pages/home.json"] = files["src/content/pages/home.json"]!.replace("[[Hero headline]]", WORDS);
  const rig: OwnerRig = await ownerSession(page, context, browserName, files, { ai: {}, assets });
  await page.goto("/");
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No unpublished changes")).toBeVisible();
  await expect(page.getByText("Tap anything to change it.")).toBeVisible();
  await shot(page, "01-hint.png");

  // The sheet on a headline in a light section.
  const hero = headline(page);
  await hero.tap();
  await expect(sheet(page, "This headline")).toBeVisible();
  await shot(page, "02-sheet-light.png");

  // The top card while typing.
  await sheet(page, "This headline").getByRole("button", { name: "Change the words", exact: true }).tap();
  const box = page.getByRole("dialog", { name: "Headline" }).getByRole("textbox");
  await expect(box).toBeFocused();
  await box.fill("Warm bread, every morning");
  await shot(page, "04-top-card-typing.png");
  await box.press("Enter");
  await expect(hero).toHaveText("Warm bread, every morning");

  // Suggestions: the options, picked from.
  await hero.tap();
  await sheet(page, "This headline").getByRole("button", { name: "Shorter" }).tap();
  await expect(sheet(page, "Shorter").getByText("Pick one")).toBeVisible();
  await shot(page, "05-suggestions.png");
  await sheet(page, "Shorter").getByRole("button", { name: "Keep mine" }).tap();

  // This section open, then This page open.
  await sheet(page, "This headline").getByRole("button", { name: /^This section:/ }).tap();
  await shot(page, "06-this-section.png");
  await sheet(page, "This headline").getByRole("button", { name: "This page", exact: true }).tap();
  await shot(page, "07-this-page.png");

  // The picker.
  await sheet(page, "This headline").getByRole("button", { name: "Add a section", exact: true }).tap();
  await expect(sheet(page, "Add a section").getByRole("button", { name: /^Questions and answers/ })).toBeVisible();
  await shot(page, "08-picker.png");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();

  // The sheet on something in a dark section. The template has no dark section, so the closing section is made dark here, in the
  // test, with the site's own ink and silver, to see the editor's marks and sheet over a dark page.
  await page.evaluate(() => {
    const wrap = document.querySelector('[data-block="closing-cta"]')!;
    (wrap as HTMLElement).style.background = "var(--hl-ink)";
    (wrap as HTMLElement).style.color = "var(--hl-silver)";
    wrap.querySelectorAll("h1,h2,h3,p").forEach((n) => ((n as HTMLElement).style.color = "var(--hl-silver)"));
  });
  const dark = page.locator('[data-block="closing-cta"] [data-hl-f="/heading"]').first();
  await dark.scrollIntoViewIfNeeded();
  await dark.tap();
  await expect(sheet(page, "This headline")).toBeVisible();
  await shot(page, "03-sheet-dark.png");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();

  // A fixed image's line.
  await page.evaluate(() => {
    const wrap = document.querySelectorAll("[data-hl-page] > [data-hl-b]")[1]!;
    const img = document.createElement("img");
    img.id = "fixed-test-img";
    img.src = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120"><rect width="240" height="120" fill="#d6d3d1"/></svg>');
    img.alt = "";
    img.width = 240;
    img.height = 120;
    img.style.display = "block";
    wrap.prepend(img);
  });
  const fixed = page.locator("#fixed-test-img");
  await fixed.scrollIntoViewIfNeeded();
  await fixed.tap();
  await expect(sheet(page, "This photo")).toBeVisible();
  await shot(page, "09-fixed-image.png");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.sheet")).toBeHidden();

  // The live celebration: publish, merge, deploy. The page's clock is faked so the bar shows the moment itself.
  await hero.scrollIntoViewIfNeeded();
  await expect(bar.getByText("1 unpublished change")).toBeVisible();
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
  // The burst of dots is a CSS animation, which the faked clock does not stop: a moment in, it is spread out.
  await page.waitForTimeout(350);
  await expect(bar.getByText("Change 1: going live")).toHaveCount(0);
  await page.screenshot({ path: `${DIR}/11-live.png`, type: "png" });
});

test("the photo swap view", async ({ page, browserName }) => {
  const contents = showcaseContents();
  const hero = contents[0]!;
  const photo = contents.find((entry) => entry.type === "photo-text")!;
  const cta = contents.find((entry) => entry.type === "closing-cta")!;
  const demo = { path: "/edit-demo", title: "Edit demo", description: "A page made to try Edit mode.", status: "live", blocks: [hero, photo, cta] };
  const src = (photo.content.image as { src: string }).src;
  const rig = await (await rigs()).makeOwnerRig({ ...pageFiles(), "src/content/pages/edit-demo.json": JSON.stringify(demo, null, 2) + "\n", [`public${src}`]: "image-bytes" });
  await webkitHeaders(page, browserName);
  await routeOwner(page, rig);
  await page.goto("/blocks");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => {
    const heroWrap = document.querySelector('[data-block="hero"][data-hl-b]')!;
    const root = heroWrap.parentElement!;
    const wraps = [heroWrap, document.querySelector('[data-block="photo-text"][data-hl-b]')!, document.querySelector('[data-block="closing-cta"][data-hl-b]')!];
    root.replaceChildren(...wraps);
    wraps.forEach((wrap, i) => wrap.setAttribute("data-hl-b", String(i)));
    root.setAttribute("data-hl-page", "/edit-demo");
  });
  await page.addScriptTag({ url: "/owner/edit/editor.js" });
  await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No unpublished changes")).toBeVisible();
  const holder = page.locator('[data-block="photo-text"] [data-hl-f="/image"]');
  await holder.scrollIntoViewIfNeeded();
  await holder.tap();
  const chooser = page.waitForEvent("filechooser");
  await sheet(page, "This photo").getByRole("button", { name: "Swap photo" }).tap();
  await chooseFile(page, await chooser, { name: "team.jpg", mimeType: "image/jpeg", buffer: Buffer.from(JPEG) });
  await expect(sheet(page).getByText("Photo added.")).toBeVisible();
  await sheet(page).getByLabel("Describe the photo").fill("The team on the shop steps");
  await shot(page, "10-photo-swap.png");
});

test("the try-it sheet", async ({ page, browserName }) => {
  await webkitHeaders(page, browserName);
  // Loaded by a variable path, so the site's type check (which leaves worker/ to its own tsconfig) does not read it.
  const editorJsPath = "../../worker/editor/edit-mode/try-it/editor-js";
  const { tryItEditorJs } = (await import(editorJsPath)) as { tryItEditorJs(o: { colors: Record<string, string>; photoBytes: number; ai: boolean; turnstileSiteKey: string | null }): string };
  const script = tryItEditorJs({ colors: siteConfig.editor.pageColors, photoBytes: 20_000_000, ai: true, turnstileSiteKey: "1x00000000000000000000AA" });
  await page.route("**/_try-it/editor.js", (route: Route) => route.fulfill({ status: 200, contentType: "application/javascript", body: script }));
  await page.route("https://challenges.cloudflare.com/**", (route: Route) =>
    route.fulfill({ status: 200, contentType: "text/javascript", body: "window.turnstile={render(e,o){setTimeout(()=>o.callback('t'),0);return 'w'},reset(){},remove(){}};" }),
  );
  await page.route("**/api/try-it/ask", (route: Route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, outcome: "options", options: ["Short and sweet", "Brief, bright"], message: "Pick one.", status: { visitorLeft: 2, visitorAsks: 5, siteLeft: true } }) })
      : route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, visitorLeft: 3, visitorAsks: 5, siteLeft: true, maxAskChars: 500 }) }),
  );
  await page.goto("/?try-it");
  const bar = page.getByRole("region", { name: "Edit mode demo" });
  await expect(bar.getByText("No changes yet")).toBeVisible();
  const hero = headline(page);
  await expect.poll(async () => {
    await hero.tap();
    const dlg = sheet(page, "This headline");
    await expect(dlg).toBeVisible();
    const there = await dlg.getByRole("group", { name: "Suggestions" }).count();
    if (there === 0) {
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog.sheet")).toBeHidden();
    }
    return there;
  }).toBe(1);
  // The demo's own answer, in the same sheet.
  await sheet(page, "This headline").getByRole("button", { name: "Shorter" }).tap();
  await expect(sheet(page, "Shorter").getByText("Pick one")).toBeVisible();
  await shot(page, "12-try-it-sheet.png");
});
