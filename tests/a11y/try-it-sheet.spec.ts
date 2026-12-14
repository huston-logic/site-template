import { expect, test, type Route } from "@playwright/test";
import { siteConfig } from "../../site.config";
import { registry } from "../../src/blocks/definitions";
import type { AnyBlockDefinition } from "../../src/blocks/schema";
import { showcase } from "../../src/content/showcase";
import { tryItPage } from "../../src/edit-mode/try-it-pages";
import { activate, axeClean, changeWords, chooseFile, expectNoWrites, headline as heroHeadline, HEADLINE_LABEL, isTouch, openScreen, openSheet, order, PNG, press, sheet, tile, watch, webkitHeaders, blocksHydrated } from "./edit-sheet-support";

// Try-it mode with the tap sheet (docs/superpowers/specs/2026-12-11-edit-mode-build-5-design.md, P10): the walk a visitor makes with
// no sign-in (no hl_edit cookie; "/?try-it") at 390 wide: tap the words and change them (in the top card on a touch screen, in place with
// a mouse), swap a photo, read why a fixed image cannot be changed, add a section and change the new section's headline (STATUS item 42),
// move it, see that nothing is published, and Reset. No request may go to the owner's routes or write anything.
//
// What a browser test cannot do here: the demo's suggestions and ask need the Worker's POST /api/try-it/ask, the Turnstile script and a
// production build (`BOOT.ask` is on only there). The suggestion test below gives the page the same editor script with the ask on
// (`tryItEditorJs({ ai: true })`), a stubbed Turnstile and a fake answer for the route. So it proves the browser side (the chips, the
// request's body, the options, the pick, the refusal in words); it does not prove the Worker's route, the real Turnstile or the meter,
// which worker/try-it-ask.test.ts covers.
const TURNSTILE_STUB = `(() => {
  let options = null;
  let count = 0;
  window.turnstile = {
    render(el, o) { options = o; setTimeout(() => options.callback("test-token-" + ++count), 0); return "w1"; },
    reset() {},
    remove() {},
  };
})();`;

interface EditorJs {
  tryItEditorJs(opts: { colors: Record<string, string>; photoBytes: number; ai: boolean; turnstileSiteKey: string | null }): string;
}
const EDITOR_JS_PATH = "../../worker/editor/edit-mode/try-it/editor-js";
const editorJs = (): Promise<EditorJs> => import(EDITOR_JS_PATH) as Promise<EditorJs>;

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

const NOTE = "This is a demo. On your own site, this is where you publish.";

test.describe("the try-it walk, no sign-in, at 390 wide", () => {
  test.beforeEach(async ({ page, browserName }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await webkitHeaders(page, browserName);
  });

  test("words, a fixed image, a new section whose headline is changed, Move, the demo note, and Reset; nothing is sent", async ({ page, context }, testInfo) => {
    const touch = isTouch(testInfo);
    // Not signed in: there is no hl_edit cookie, and the demo is the only editor the page gets.
    expect((await context.cookies()).some((c) => c.name === "hl_edit")).toBe(false);
    const seen = watch(page);
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar).toBeVisible();
    await expect(bar.getByText("No changes yet")).toBeVisible();
    // The demo says nothing is saved, where the owner's bar has Review and publish (which a demo never has).
    await expect(bar.getByText(NOTE)).toBeVisible();
    await expect(bar.getByRole("button", { name: "Review and publish" })).toHaveCount(0);
    await expect(bar.getByRole("button", { name: "Undo last change" })).toBeHidden();
    await axeClean(page);

    // Tap a headline, change the words.
    const hero = heroHeadline(page);
    const original = await hero.innerText();
    const top = await openSheet(page, hero, touch, HEADLINE_LABEL);
    await axeClean(page);
    // The Text screen offers the sample asks beside the words.
    await press(tile(top, "Text"), touch);
    await press(sheet(page, "Text").getByRole("button", { name: "Change the words", exact: true }), touch);
    if (touch) {
      // The top card.
      const card = page.getByRole("dialog", { name: HEADLINE_LABEL });
      await expect(card).toBeVisible();
      await axeClean(page);
      const box = card.getByRole("textbox");
      await box.fill("Words I changed in the demo");
      await expect(hero).toHaveText("Words I changed in the demo");
      await card.getByRole("button", { name: "Done" }).tap();
    } else {
      // In place.
      await expect(page.locator(`[contenteditable][aria-label="${HEADLINE_LABEL}"]`)).toBeFocused();
      await page.keyboard.press("Control+A");
      await page.keyboard.type("Words I changed in the demo");
      await page.keyboard.press("Enter");
    }
    await expect(hero).toHaveText("Words I changed in the demo");
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();

    // A fixed image: the sheet says why it cannot be changed. The template's sections draw no photo of their own, so one is put in.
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
    const fixed = page.locator("#fixed-test-img");
    await fixed.scrollIntoViewIfNeeded();
    await press(fixed, touch);
    const why = sheet(page, "Photo");
    await expect(why).toBeVisible();
    await expect(why.getByText("This photo is part of the section's design, so it can't be changed here.")).toBeVisible();
    await expect(tile(why, "Image")).toHaveCount(0);
    await expect(why.getByRole("button", { name: "Send this to Huston Logic" })).toBeVisible();
    await axeClean(page);
    await page.keyboard.press("Escape");
    await expect(why).toBeHidden();
    await expect(fixed).not.toHaveAttribute("data-hl-target", /.*/);

    // This page: Add a section.
    const before = await order(page);
    const rows = await openSheet(page, hero, touch, HEADLINE_LABEL);
    const newScreen = await openScreen(page, rows, "New", touch);
    await press(newScreen.getByRole("button", { name: "Section", exact: true }), touch);
    const picker = sheet(page, "Add a section");
    await expect(picker).toBeVisible();
    await axeClean(page);
    await press(picker.getByRole("button", { name: /^Questions and answers/ }), touch);
    await expect(picker).toBeHidden();
    await expect(page.locator('[data-hl-sect="new"]')).toHaveCount(1);
    await expect(bar.getByText("2 changes, only in this tab")).toBeVisible();
    expect((await order(page)).length).toBe(before.length + 1);

    // STATUS item 42: the new section's headline is tapped and changed like any other.
    const fresh = page.locator('[data-hl-sect="new"] [data-hl-f="/heading"]').first();
    await expect(fresh).toHaveAttribute("tabindex", "0");
    await fresh.scrollIntoViewIfNeeded();
    await changeWords(page, fresh, touch, "What people ask first");
    await expect(fresh).toHaveText("What people ask first");
    await expect(bar.getByText("3 changes, only in this tab")).toBeVisible();
    await axeClean(page);

    // Section: Move (the new section went in right after the top one, so it moves down one).
    const before2 = await order(page);
    const mv = await openSheet(page, fresh, touch);
    const secScreen = await openScreen(page, mv, "Section", touch);
    await press(secScreen.getByRole("button", { name: "Move down", exact: true }), touch);
    await expect(bar.getByText(/^Moved Questions and answers down, now section \d+ of \d+$/)).toBeAttached();
    expect(await order(page)).not.toEqual(before2);
    await axeClean(page);
    await page.keyboard.press("Escape");
    await expect(mv).toBeHidden();

    // Nothing is published: there is no Review and publish, only the demo's own words.
    await expect(bar.getByRole("button", { name: "Review and publish" })).toHaveCount(0);
    await expect(bar.getByText(NOTE)).toBeVisible();

    // Reset puts the page back as it was.
    await Promise.all([page.waitForEvent("load"), activate(page, bar.getByRole("button", { name: "Reset" }), touch)]);
    await expect(bar.getByText("No changes yet")).toBeVisible();
    await expect(heroHeadline(page)).toHaveText(original);
    expect(await order(page)).toEqual(before);
    await expect(page.locator("[data-hl-sect]")).toHaveCount(0);

    // Nothing went to the owner's routes, and nothing was written anywhere.
    expectNoWrites(seen);
    expect(seen.filter((r) => new URL(r.url()).pathname.startsWith("/api/")).map((r) => r.url())).toEqual([]);
    expect(seen.some((r) => new URL(r.url()).origin !== new URL(page.url()).origin)).toBe(false);
  });

  test("Swap photo reads the picture in the browser and shows it; the description is required; Reset puts it back", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const contents = showcaseContents();
    const hero = contents[0];
    const photo = contents.find((entry) => entry.type === "photo-text")!;
    const cta = contents.find((entry) => entry.type === "closing-cta")!;
    const file = tryItPage({ path: "/try-demo", title: "Try demo", description: "A page made to try the demo.", status: "live", blocks: [hero, photo, cta] }, registry);
    expect(file).not.toBeNull();
    await page.route("**/_try-it/pages/try-demo.json", (route: Route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(file) }));
    const seen = watch(page);

    await page.goto("/blocks");
    await page.waitForLoadState("networkidle");
    await page.waitForFunction(blocksHydrated);
    await page.evaluate(() => {
      const heroWrap = document.querySelector('[data-block="hero"][data-hl-b]')!;
      const root = heroWrap.parentElement!;
      const wraps = [heroWrap, document.querySelector('[data-block="photo-text"][data-hl-b]')!, document.querySelector('[data-block="closing-cta"][data-hl-b]')!];
      root.replaceChildren(...wraps);
      wraps.forEach((wrap, i) => wrap.setAttribute("data-hl-b", String(i)));
      root.setAttribute("data-hl-page", "/try-demo");
    });
    await page.addScriptTag({ url: "/_try-it/editor.js" });
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();

    const holder = page.locator('[data-block="photo-text"] [data-hl-f="/image"]');
    const img = holder.locator("img");
    const originalSrc = await img.getAttribute("src");
    await openSheet(page, holder, touch, "Photo");
    const dlg = sheet(page);
    await axeClean(page);
    await openScreen(page, dlg, "Image", touch);
    const chooser = page.waitForEvent("filechooser");
    await press(dlg.getByRole("button", { name: "Take or choose a photo" }), touch);
    await chooseFile(page, await chooser, { name: "team.png", mimeType: "image/png", buffer: PNG });
    await expect(dlg.getByText("Photo added. It stays in this browser.")).toBeVisible();
    await axeClean(page);
    // The description is required.
    await dlg.getByLabel("Describe the photo").fill("");
    await press(dlg.getByRole("button", { name: "Save" }), touch);
    await expect(dlg.getByRole("alert").filter({ hasText: "Describe the photo" })).toBeVisible();
    await dlg.getByLabel("Describe the photo").fill("A tiny test picture");
    await press(dlg.getByRole("button", { name: "Save" }), touch);
    await expect(dlg).toBeHidden();
    await expect(img).toHaveAttribute("src", /^data:image\/png/);
    await expect(img).toHaveAttribute("alt", "A tiny test picture");
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();

    await Promise.all([page.waitForEvent("load"), activate(page, bar.getByRole("button", { name: "Reset" }), touch)]);
    await expect(page.locator('[data-block="photo-text"] [data-hl-f="/image"] img').first()).toHaveAttribute("src", originalSrc!);
    expectNoWrites(seen);
  });

  test("suggestions in the demo: a chip, the request the browser makes, the options, a pick, and a refusal in words", async ({ page }, testInfo) => {
    const touch = isTouch(testInfo);
    const { tryItEditorJs } = await editorJs();
    const script = tryItEditorJs({ colors: siteConfig.editor.pageColors, photoBytes: 20_000_000, ai: true, turnstileSiteKey: "1x00000000000000000000AA" });
    await page.route("**/_try-it/editor.js", (route: Route) => route.fulfill({ status: 200, contentType: "application/javascript", body: script }));
    await page.route("https://challenges.cloudflare.com/**", (route: Route) => route.fulfill({ status: 200, contentType: "text/javascript", body: TURNSTILE_STUB }));
    const sent: Record<string, unknown>[] = [];
    await page.route("**/api/try-it/ask", async (route: Route) => {
      if (route.request().method() === "POST") {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        sent.push(body);
        const style = (body.suggest as { style?: string } | undefined)?.style;
        if (style === "typos") {
          await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: false, outcome: "cannot", reason: "No typos found.", message: "No typos found.", status: { visitorLeft: 1, visitorAsks: 5, siteLeft: true } }) });
        } else {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ ok: true, outcome: "options", options: ["Short and sweet", "Brief, bright"], message: "Pick one.", status: { visitorLeft: 2, visitorAsks: 5, siteLeft: true } }),
          });
        }
        return;
      }
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, visitorLeft: 3, visitorAsks: 5, siteLeft: true, maxAskChars: 500 }) });
    });
    const seen = watch(page);

    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const hero = heroHeadline(page);
    // The chips show once the demo's status has come back.
    await expect.poll(async () => {
      const dlg = await openSheet(page, hero, touch, HEADLINE_LABEL);
      // Once the demo's status has come back, Text opens a screen with the suggestions; until then it types at once.
      await activate(page, tile(dlg, "Text"), touch);
      const there = await sheet(page, "Text").getByRole("group", { name: "Suggestions" }).count();
      if (there === 0) {
        await page.keyboard.press("Escape");
        await expect(page.locator("dialog.sheet")).toBeHidden();
        await expect(hero).not.toHaveAttribute("data-hl-target", /.*/);
      }
      return there;
    }).toBe(1);
    const dlg = sheet(page, "Text");
    await axeClean(page);

    // A refusal is said in words, with a way back.
    await press(dlg.getByRole("button", { name: "Fix typos" }), touch);
    const refused = sheet(page, "Fix typos");
    await expect(refused.getByText("That can't be improved here. No typos found.")).toBeVisible();
    await axeClean(page);
    await press(refused.getByRole("button", { name: "Back" }), touch);

    // Options are picked from; the pick is a change in this tab.
    await openScreen(page, sheet(page, HEADLINE_LABEL), "Text", touch);
    await press(sheet(page, "Text").getByRole("button", { name: "Shorter" }), touch);
    const view = sheet(page, "Shorter");
    await expect(view.getByText("Pick one")).toBeVisible();
    await expect(view.locator("button.opt2")).toHaveCount(3);
    await axeClean(page);
    await press(view.getByRole("button", { name: "Short and sweet" }), touch);
    await expect(view).toBeHidden();
    await expect(hero).toHaveText("Short and sweet");
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();

    expect(sent).toHaveLength(2);
    expect(sent[1]).toMatchObject({ page: "/", suggest: { pointer: "/blocks/0/content/title", style: "shorter" }, token: "test-token-2" });
    expect(sent[1]).not.toHaveProperty("ask");
    // The only write is the demo's own route; the owner's routes are never touched.
    expect(seen.filter((r) => new URL(r.url()).pathname.startsWith("/owner/")).map((r) => r.url())).toEqual([]);
    expect(seen.filter((r) => r.method() !== "GET" && r.method() !== "HEAD").map((r) => `${r.method()} ${new URL(r.url()).pathname}`)).toEqual(["POST /api/try-it/ask", "POST /api/try-it/ask"]);
  });
});
