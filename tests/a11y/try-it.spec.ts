import { expect, test, type Route } from "@playwright/test";
import { siteConfig } from "../../site.config";
import { registry } from "../../src/blocks/definitions";
import { exampleFor as heldExample, type AnyBlockDefinition } from "../../src/blocks/schema";
import { showcase } from "../../src/content/showcase";
import { tryItPage } from "../../src/edit-mode/try-it-pages";
import { activate, axeClean, demoHeadline, expectNoWrites, HEADLINE_LABEL, isTouch, openScreen, OTHER_PAGE, otherPageUrl, press, sheet, startWords, watch, webkitHeaders, blocksHydrated, openAsk, openThing, openChooser, fromChanges, makePng, askBox, editorHost, openMore, newestTurn, headline as heroHeadline, leaveChat } from "./edit-sheet-support";

// Try-it mode in a real browser (docs/superpowers/specs/2026-12-10-edit-mode-build-3-design.md, T12): the built site, opened the
// way a visitor opens it. Nothing here is signed in, and no request may go to the owner's routes or write anything.
const TURNSTILE_STUB = `(() => {
  let options = null;
  let count = 0;
  window.turnstile = {
    render(el, o) { options = o; setTimeout(() => options.callback("test-token-" + ++count), 0); return "w1"; },
    reset() {},
    remove() {},
  };
})();`;

// The editor script is loaded by a variable path, so the site's type check (which leaves worker/ to its own tsconfig) does not read it.
interface EditorJs {
  tryItEditorJs(opts: { colors: Record<string, string>; photoBytes: number; ai: boolean; turnstileSiteKey: string | null }): string;
}
const EDITOR_JS_PATH = "../../worker/editor/edit-mode/try-it/editor-js";
const editorJs = (): Promise<EditorJs> => import(EDITOR_JS_PATH) as Promise<EditorJs>;

function exampleFor(def: AnyBlockDefinition, variantName: string, seen: Set<string>): Record<string, unknown> {
  const content = heldExample(def, variantName) as Record<string, unknown>;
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

test("a visitor opens ?try-it, changes a headline, resets, and exits; nothing is sent anywhere", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  if (touch) await page.setViewportSize({ width: 390, height: 844 });
  await webkitHeaders(page, browserName);
  const seen = watch(page);
  await page.goto("/?try-it");
  const bar = page.getByRole("region", { name: "Edit mode demo" });
  await expect(bar).toBeVisible();
  await expect(bar.getByText("Demo", { exact: true })).toBeVisible();
  await expect(bar.getByText("No changes yet")).toBeVisible();
  // The demo says nothing is saved, where the owner's bar has Publish (which a demo never has).
  await expect(bar.getByText("This is a demo.")).toHaveCount(0);
  await expect(bar.getByRole("button", { name: "Publish" })).toHaveCount(0);
  await expect(bar.getByRole("button", { name: "Undo last change" })).toBeHidden();
  await axeClean(page);

  const headline = heroHeadline(page);
  await expect(headline).toHaveAttribute("tabindex", "0");
  const original = await headline.innerText();
  const box = await startWords(page, headline, touch);
  await axeClean(page);
  if (touch) {
    await box.fill("A headline I typed");
    await activate(page, page.getByRole("dialog").getByRole("button", { name: "Done" }), touch);
  } else {
    await page.keyboard.press("Control+A");
    await page.keyboard.type("A headline I typed");
    await activate(page, page.getByRole("region", { name: "Edit text" }).getByRole("button", { name: "Done" }), touch);
  }
  await expect(headline).toHaveText("A headline I typed");
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await expect(bar.getByRole("button", { name: "Publish" })).toBeVisible();

  await fromChanges(page, /^Show (before|my changes)$/, touch);
  await expect(headline).toHaveText(original);
  await fromChanges(page, /^Show (before|my changes)$/, touch);
  await expect(headline).toHaveText("A headline I typed");
  await axeClean(page);

  await Promise.all([page.waitForEvent("load"), fromChanges(page, "Reset", touch)]);
  await expect(bar).toBeVisible();
  await expect(bar.getByText("No changes yet")).toBeVisible();
  await expect(heroHeadline(page)).toHaveText(original);

  await activate(page, bar.getByRole("button", { name: "Exit" }), touch);
  await expect(page).not.toHaveURL(/try-it/);
  await expect(page.getByRole("region", { name: "Edit mode demo" })).toHaveCount(0);
  await expect(heroHeadline(page)).toHaveText(original);
  expect(seen.some((r) => new URL(r.url()).pathname === "/_try-it/editor.js")).toBe(true);
  expectNoWrites(seen);
});

test("a photo is read in the browser, shown on the page, and put back by Reset", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  if (touch) await page.setViewportSize({ width: 390, height: 844 });
  await webkitHeaders(page, browserName);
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
  const headline = demoHeadline(page);
  const original = await headline.innerText();
  const holder = page.locator('[data-block="photo-text"] [data-hl-f="/image"]');
  const img = holder.locator("img");
  const originalSrc = await img.getAttribute("src");
  const originalAlt = await img.getAttribute("alt");

  const box = await startWords(page, headline, touch);
  if (touch) {
    await box.fill("Typed in the demo");
    await box.press("Enter");
  } else {
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Typed in the demo");
    await page.keyboard.press("Enter");
  }
  await expect(headline).toHaveText("Typed in the demo");
  // The words show as soon as they are typed, but the edit ends only when its save does (the demo first looks for the same
  // words on the other pages, which it fetches). Until then the editor ignores a key on another field, and at the end it puts
  // focus back on the words: an Enter on the photo sent earlier opens nothing (CI, 2026-12-20). The bar counts the change
  // when the edit ends.
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();

  // The photo is tapped like the words: one big button, Choose a photo; the old "Change photo" button and dialog are gone.
  await expect(page.locator("button[aria-label^='Change photo']")).toHaveCount(0);
  await openThing(page, holder, touch, "Photo");
  const dlg = sheet(page);
  await axeClean(page);
  await openChooser(page, dlg, touch, { name: "team.png", mimeType: "image/png", buffer: makePng(1200, 900) });
  await expect(dlg.getByText("Does the description still fit?")).toBeVisible();
  await expect(img).toHaveAttribute("alt", originalAlt!);
  await axeClean(page);
  await openScreen(page, dlg, "Describe it", touch);
  await dlg.getByLabel("Describe the photo").fill("A tiny test picture");
  await press(dlg.getByRole("button", { name: "Save" }), touch);
  await expect(dlg).toBeHidden();
  await expect(img).toHaveAttribute("src", /^data:image\/png/);
  await expect(img).toHaveAttribute("alt", "A tiny test picture");
  await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();

  // Which part to keep when it is cropped is its own row.
  await openThing(page, holder, touch, "Photo");
  await press(dlg.getByRole("button", { name: "Choose what shows" }), touch);
  await dlg.getByLabel("Top").check();
  await press(dlg.getByRole("button", { name: "Save" }), touch);
  await expect(dlg).toBeHidden();
  await expect(img).toHaveCSS("object-position", /50% 0%|center top|top/);
  await expect(bar.getByText("2 changes", { exact: true })).toBeVisible();
  await axeClean(page);

  await fromChanges(page, /^Show (before|my changes)$/, touch);
  await expect(headline).toHaveText(original);
  await expect(img).toHaveAttribute("src", originalSrc!);
  await expect(img).toHaveAttribute("alt", originalAlt!);
  await fromChanges(page, /^Show (before|my changes)$/, touch);
  await expect(img).toHaveAttribute("src", /^data:image\/png/);

  // The description is required; leaving the view without saving keeps the saved one.
  await openThing(page, holder, touch, "Photo");
  await press(dlg.getByRole("button", { name: "Describe it" }), touch);
  await expect(dlg.getByLabel("Describe the photo")).toHaveValue("A tiny test picture");
  await dlg.getByLabel("Describe the photo").fill("");
  await press(dlg.getByRole("button", { name: "Save" }), touch);
  await expect(dlg.getByRole("alert").filter({ hasText: "Describe the photo" })).toBeVisible();
  await press(dlg.getByRole("button", { name: "Close" }), touch);
  await expect(dlg).toBeHidden();
  await expect(img).toHaveAttribute("alt", "A tiny test picture");

  await Promise.all([page.waitForEvent("load"), fromChanges(page, "Reset", touch)]);
  await expect(demoHeadline(page)).toHaveText(original);
  await expect(page.locator('[data-block="photo-text"] [data-hl-f="/image"] img').first()).toHaveAttribute("src", originalSrc!);
  expectNoWrites(seen);
});

test("the demo ask box: a stubbed Turnstile, a fixed answer and the used-up sheet", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  if (touch) await page.setViewportSize({ width: 390, height: 844 });
  await webkitHeaders(page, browserName);
  const { tryItEditorJs } = await editorJs();
  const script = tryItEditorJs({ colors: siteConfig.editor.pageColors, photoBytes: 20_000_000, ai: true, turnstileSiteKey: "1x00000000000000000000AA" });
  await page.route("**/_try-it/editor.js", (route: Route) => route.fulfill({ status: 200, contentType: "application/javascript", body: script }));
  await page.route("https://challenges.cloudflare.com/**", (route: Route) => route.fulfill({ status: 200, contentType: "text/javascript", body: TURNSTILE_STUB }));
  const sent: Record<string, unknown>[] = [];
  // The answer waits for the test, so the ask screen (and the check slotted into it) can be looked at while the ask is out.
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/try-it/ask", async (route: Route) => {
    if (route.request().method() === "POST") {
      sent.push(route.request().postDataJSON() as Record<string, unknown>);
      await gate;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, outcome: "done", message: "Done.", status: { visitorLeft: 2, siteLeft: false }, changes: [{ pointer: "/blocks/0/content/title", text: "Asked headline" }] }),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, visitorLeft: 3, visitorAsks: 5, siteLeft: true, maxAskChars: 500 }) });
  });

  await page.goto("/?try-it");
  const bar = page.getByRole("region", { name: "Edit mode demo" });
  await expect(bar).toBeVisible();
  // The bar has no Ask button and no credits line any more: the ask box is there, and Quick changes has none of its own.
  await expect(bar.getByRole("button", { name: "Ask", exact: true })).toHaveCount(0);
  const headline = heroHeadline(page);
  await expect.poll(async () => {
    // Once the demo's status has come back, More has the suggestions.
    const dlg = await openMore(page, headline, touch, HEADLINE_LABEL);
    const there = await dlg.getByRole("group", { name: "Have the AI write it (each uses 1 ask):" }).count();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.sheet")).toBeHidden();
    await expect(headline).not.toHaveAttribute("data-hl-target", /.*/);
    return there;
  }).toBe(1);
  await axeClean(page);

  await openAsk(page, headline, touch, HEADLINE_LABEL);
  await axeClean(page);
  await askBox(page).fill("Make the headline different");
  await activate(page, editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
  await expect(editorHost(page).locator("slot[name=hl-try-ts]")).toHaveCount(1);
  await axeClean(page);
  release();

  expect(sent).toHaveLength(1);
  // Aimed at the section that was tapped (block 0), where the old bar's Ask aimed at the whole page.
  expect(sent[0]).toMatchObject({ page: "/", block: 0, ask: "Make the headline different", edits: [], token: "test-token-1" });
  await expect(headline).toHaveText("Asked headline");
  await expect(bar.getByText("1 change", { exact: true })).toBeVisible();
  await axeClean(page);
  await leaveChat(page, touch);

  // The demo's asks are used up for today: More offers none, and Send says when they are back and keeps the words.
  const again = await openMore(page, headline, touch, HEADLINE_LABEL);
  await askBox(page).fill("Make it shorter");
  await activate(page, editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
  await expect(editorHost(page).getByText("Asks are back tomorrow.").filter({ visible: true }).first()).toBeVisible();
  await expect(askBox(page)).toHaveValue("Make it shorter");
  await askBox(page).fill("");
  await expect(again.getByRole("group", { name: /^Have the AI write it/ })).toHaveCount(0);
  await axeClean(page);
  await page.keyboard.press("Escape");
  await expect(again).toBeHidden();

  await fromChanges(page, "Take back the AI's last change", touch);
  await expect(headline).not.toHaveText("Asked headline");
  await expect(bar.getByText("No changes yet")).toBeVisible();
});

test("the demo ask says what its small AI leaves out is done on a real site", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await webkitHeaders(page, browserName);
  const { tryItEditorJs } = await editorJs();
  const script = tryItEditorJs({ colors: siteConfig.editor.pageColors, photoBytes: 20_000_000, ai: true, turnstileSiteKey: "1x00000000000000000000AA" });
  await page.route("**/_try-it/editor.js", (route: Route) => route.fulfill({ status: 200, contentType: "application/javascript", body: script }));
  await page.route("https://challenges.cloudflare.com/**", (route: Route) => route.fulfill({ status: 200, contentType: "text/javascript", body: TURNSTILE_STUB }));
  const reason = "Adding a button is more than the demo does.";
  await page.route("**/api/try-it/ask", (route: Route) => route.fulfill({
    json: route.request().method() === "POST"
      ? { ok: false, outcome: "cannot", reason, message: reason, status: { visitorLeft: 2, visitorAsks: 5, siteLeft: true } }
      : { ok: true, visitorLeft: 3, visitorAsks: 5, siteLeft: true, maxAskChars: 500 },
  }));
  await page.goto("/?try-it");
  await expect(page.getByRole("region", { name: "Edit mode demo" })).toBeVisible();
  await openAsk(page, heroHeadline(page), touch, HEADLINE_LABEL);
  await askBox(page).fill("add a button under this");
  await activate(page, editorHost(page).getByRole("button", { name: "Send", exact: true }), touch);
  await expect(newestTurn(page).getByText(reason)).toBeVisible();
  await expect(newestTurn(page).getByText("On your own site, the AI does this too.")).toBeVisible();
});

test("a same-site ?try-it link loads the next page whole, so the demo starts on it", async ({ page, browserName }, testInfo) => {
  const touch = isTouch(testInfo);
  await webkitHeaders(page, browserName);
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Edit mode demo" })).toHaveCount(0);
  await page.evaluate((path) => {
    const link = document.createElement("a");
    link.href = `${path}?try-it`;
    link.textContent = "Try the editor";
    document.body.prepend(link);
  }, OTHER_PAGE.path);
  await activate(page, page.getByRole("link", { name: "Try the editor" }), touch);
  await expect(page).toHaveURL(otherPageUrl("\\?try-it"));
  await expect(page.getByRole("region", { name: "Edit mode demo" })).toBeVisible();
});
