import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page, type Request, type Route } from "@playwright/test";
import { siteConfig } from "../../site.config";
import { registry } from "../../src/blocks/definitions";
import type { AnyBlockDefinition } from "../../src/blocks/schema";
import { showcase } from "../../src/content/showcase";
import { tryItPage } from "../../src/edit-mode/try-it-pages";

// Try-it mode in a real browser (docs/superpowers/specs/2026-12-10-edit-mode-build-3-design.md, T12): the built site, opened the
// way a visitor opens it. Nothing here is signed in, and no request may go to the owner's routes or write anything.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
const DEMO = "This is a demo. On your own site, this is where you publish.";
// A real 1 by 1 PNG, so the browser can decode it.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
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

async function axeClean(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

/** Opens a control the way the project does: by keyboard on desktop, by tap on the phone. */
async function activate(page: Page, target: Locator, mobile: boolean): Promise<void> {
  if (mobile) await target.tap();
  else {
    await target.focus();
    await page.keyboard.press("Enter");
  }
}

/** Every request the page makes, to prove the demo reads and writes nothing on the site. */
function watch(page: Page): Request[] {
  const seen: Request[] = [];
  page.on("request", (request) => seen.push(request));
  return seen;
}
function expectNoWrites(seen: Request[]): void {
  expect(seen.filter((r) => new URL(r.url()).pathname.startsWith("/owner/")).map((r) => r.url())).toEqual([]);
  expect(seen.filter((r) => r.method() !== "GET" && r.method() !== "HEAD").map((r) => `${r.method()} ${r.url()}`)).toEqual([]);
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

test("a visitor opens ?try-it, changes a headline, resets, and exits; nothing is sent anywhere", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === "mobile";
  if (mobile) await page.setViewportSize({ width: 390, height: 844 });
  const seen = watch(page);
  await page.goto("/?try-it");
  const bar = page.getByRole("region", { name: "Edit mode demo" });
  await expect(bar).toBeVisible();
  await expect(bar.getByText("Demo", { exact: true })).toBeVisible();
  await expect(bar.getByText("No changes yet")).toBeVisible();
  await expect(bar.getByText(DEMO)).toBeVisible();
  await expect(bar.getByRole("button", { name: "Review and publish" })).toHaveCount(0);
  await expect(bar.getByRole("button", { name: "Undo last change" })).toBeHidden();
  await axeClean(page);

  const headline = page.locator('[data-block="hero"] [data-hl-f="/title"]').first();
  await expect(headline).toHaveAttribute("tabindex", "0");
  const original = await headline.innerText();
  await activate(page, headline, mobile);
  await expect(page.locator('[contenteditable][aria-label="Headline"]')).toBeFocused();
  await axeClean(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.type("A headline I typed");
  await activate(page, page.getByRole("region", { name: "Edit text" }).getByRole("button", { name: "Done" }), mobile);
  await expect(headline).toHaveText("A headline I typed");
  await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
  await expect(bar.getByRole("button", { name: "Review and publish" })).toHaveCount(0);

  const before = bar.getByRole("button", { name: "Show before" });
  await activate(page, before, mobile);
  await expect(headline).toHaveText(original);
  await activate(page, before, mobile);
  await expect(headline).toHaveText("A headline I typed");
  await axeClean(page);

  await Promise.all([page.waitForEvent("load"), activate(page, bar.getByRole("button", { name: "Reset" }), mobile)]);
  await expect(bar).toBeVisible();
  await expect(bar.getByText("No changes yet")).toBeVisible();
  await expect(page.locator('[data-block="hero"] [data-hl-f="/title"]').first()).toHaveText(original);

  await activate(page, bar.getByRole("button", { name: "Exit" }), mobile);
  await expect(page).not.toHaveURL(/try-it/);
  await expect(page.getByRole("region", { name: "Edit mode demo" })).toHaveCount(0);
  await expect(page.locator('[data-block="hero"] [data-hl-f="/title"]').first()).toHaveText(original);
  expect(seen.some((r) => new URL(r.url()).pathname === "/_try-it/editor.js")).toBe(true);
  expectNoWrites(seen);
});

test("a photo is read in the browser, shown on the page, and put back by Reset", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === "mobile";
  if (mobile) await page.setViewportSize({ width: 390, height: 844 });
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
  const headline = page.locator('[data-block="hero"] [data-hl-f="/title"]').first();
  const original = await headline.innerText();
  const img = page.locator('[data-block="photo-text"] [data-hl-f="/image"] img');
  const originalSrc = await img.getAttribute("src");
  const originalAlt = await img.getAttribute("alt");

  await activate(page, headline, mobile);
  await page.keyboard.press("Control+A");
  await page.keyboard.type("Typed in the demo");
  await page.keyboard.press("Enter");
  await expect(headline).toHaveText("Typed in the demo");

  const change = page.getByRole("button", { name: /Change photo/ });
  await expect(change).toBeVisible();
  await activate(page, change, mobile);
  const dialog = page.getByRole("dialog", { name: "Change photo" });
  await expect(dialog).toBeVisible();
  await axeClean(page);
  await dialog.getByLabel("Choose a photo").setInputFiles({ name: "team.png", mimeType: "image/png", buffer: PNG });
  await expect(dialog.getByText("Photo added. It stays in this browser.")).toBeVisible();
  await dialog.getByLabel("Describe the photo").fill("A tiny test picture");
  await dialog.getByLabel("Top").check();
  await activate(page, dialog.getByRole("button", { name: "Save" }), mobile);
  await expect(dialog).toHaveCount(0);
  await expect(img).toHaveAttribute("src", /^data:image\/png/);
  await expect(img).toHaveAttribute("alt", "A tiny test picture");
  await expect(bar.getByText("2 changes, only in this tab")).toBeVisible();
  await axeClean(page);

  const before = bar.getByRole("button", { name: "Show before" });
  await activate(page, before, mobile);
  await expect(headline).toHaveText(original);
  await expect(img).toHaveAttribute("src", originalSrc!);
  await expect(img).toHaveAttribute("alt", originalAlt!);
  await activate(page, before, mobile);
  await expect(img).toHaveAttribute("src", /^data:image\/png/);

  await activate(page, change, mobile);
  await expect(dialog.getByLabel("Describe the photo")).toHaveValue("A tiny test picture");
  await dialog.getByLabel("Describe the photo").fill("");
  await activate(page, dialog.getByRole("button", { name: "Save" }), mobile);
  await expect(dialog.getByRole("alert")).toContainText("Describe the photo");
  await activate(page, dialog.getByRole("button", { name: "Cancel" }), mobile);
  // The dialog's close event comes a moment after close() and hands focus back to "Change photo"; it removes the dialog first.
  // Waiting for that keeps the next key press from landing on the button focus was handed back to.
  await expect(dialog).toHaveCount(0);

  await Promise.all([page.waitForEvent("load"), activate(page, bar.getByRole("button", { name: "Reset" }), mobile)]);
  await expect(page.locator('[data-block="hero"] [data-hl-f="/title"]').first()).toHaveText(original);
  await expect(page.locator('[data-block="photo-text"] [data-hl-f="/image"] img').first()).toHaveAttribute("src", originalSrc!);
  expectNoWrites(seen);
});

test("the demo ask box: a stubbed Turnstile, a fixed answer and the used-up button", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === "mobile";
  if (mobile) await page.setViewportSize({ width: 390, height: 844 });
  const { tryItEditorJs } = await editorJs();
  const script = tryItEditorJs({ colors: siteConfig.editor.pageColors, photoBytes: 20_000_000, ai: true, turnstileSiteKey: "1x00000000000000000000AA" });
  await page.route("**/_try-it/editor.js", (route: Route) => route.fulfill({ status: 200, contentType: "application/javascript", body: script }));
  await page.route("https://challenges.cloudflare.com/**", (route: Route) => route.fulfill({ status: 200, contentType: "text/javascript", body: TURNSTILE_STUB }));
  const sent: Record<string, unknown>[] = [];
  await page.route("**/api/try-it/ask", async (route: Route) => {
    if (route.request().method() === "POST") {
      sent.push(route.request().postDataJSON() as Record<string, unknown>);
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
  const askButton = bar.getByRole("button", { name: "Ask", exact: true });
  await expect(askButton).toBeVisible();
  await expect(bar.getByText("3 demo asks left today")).toBeVisible();
  await axeClean(page);

  await activate(page, askButton, mobile);
  const dialog = page.getByRole("dialog", { name: "Ask for a change" });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("slot[name=hl-try-ts]")).toHaveCount(1);
  await axeClean(page);
  await dialog.getByLabel("What would you like to change?").fill("Make the headline different");
  await activate(page, dialog.getByRole("button", { name: "Send" }), mobile);
  await expect(dialog).toHaveCount(0);

  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ page: "/", block: null, ask: "Make the headline different", edits: [], token: "test-token-1" });
  const headline = page.locator('[data-block="hero"] [data-hl-f="/title"]').first();
  await expect(headline).toHaveText("Asked headline");
  await expect(bar.getByText("1 change, only in this tab", { exact: true })).toBeVisible();
  await expect(bar.getByRole("button", { name: "Demo asks used up today" })).toHaveAttribute("aria-disabled", "true");
  await expect(bar.getByText("The demo's asks are used up for today.")).toBeVisible();
  await axeClean(page);

  await bar.getByRole("button", { name: "Drop last ask" }).click();
  await expect(headline).not.toHaveText("Asked headline");
  await expect(bar.getByText("No changes yet")).toBeVisible();
});

test("a same-site ?try-it link loads the next page whole, so the demo starts on it", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === "mobile";
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Edit mode demo" })).toHaveCount(0);
  await page.evaluate(() => {
    const link = document.createElement("a");
    link.href = "/about?try-it";
    link.textContent = "Try the editor";
    document.body.prepend(link);
  });
  await activate(page, page.getByRole("link", { name: "Try the editor" }), mobile);
  await expect(page).toHaveURL(/\/about\?try-it$/);
  await expect(page.getByRole("region", { name: "Edit mode demo" })).toBeVisible();
});
