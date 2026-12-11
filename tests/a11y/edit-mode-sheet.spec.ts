import { readFileSync, readdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { registry } from "../../src/blocks/definitions";
import type { AnyBlockDefinition } from "../../src/blocks/schema";
import { showcase } from "../../src/content/showcase";

// Edit mode build 5 in a real browser (docs/superpowers/specs/2026-12-11-edit-mode-build-5-design.md): one tap opens one sheet from
// the bottom; words are typed in a card at the top on a touch screen and in place with a mouse; photos, sections, the page and the
// close paths all work from the sheet. Every /owner/** request is answered by the real Worker route code over the editor's fakes,
// as in edit-mode.spec.ts. The phone project runs at 390 by 844 with touch; the desktop project uses the mouse.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
const BASE = "http://localhost:4822";
const RIG_SITE = "https://example.test";
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

interface OwnerRig {
  handle(request: Request | globalThis.Request): Promise<Response>;
}
interface RigOptions {
  ai?: { monthlyCredits?: number; dailyCredits?: number };
  assets?: { fetch(request: Request | globalThis.Request): Promise<Response> };
}
interface Rigs {
  makeOwnerRig(pages: Record<string, string>, options?: RigOptions): Promise<OwnerRig>;
  accessToken(): Promise<string>;
}
const RIG_PATH = "../../worker/editor/edit-mode-rig";
const rigs = (): Promise<Rigs> => import(RIG_PATH) as Promise<Rigs>;

const pageFiles = (): Record<string, string> =>
  Object.fromEntries(
    readdirSync("src/content/pages")
      .filter((name) => name.endsWith(".json") && name !== "blog.json")
      .map((name) => [`src/content/pages/${name}`, readFileSync(`src/content/pages/${name}`, "utf8")]),
  );

/** The Worker's ASSETS binding for the one file the section route reads. */
const assets = {
  fetch: async (request: Request | globalThis.Request): Promise<Response> =>
    new URL(request.url).pathname === "/_sections/pieces.json" ? new Response(readFileSync("out/_sections/pieces.json"), { headers: { "content-type": "application/json" } }) : new Response("not found", { status: 404 }),
};

async function routeOwner(page: Page, rig: OwnerRig): Promise<void> {
  const { accessToken } = await rigs();
  await page.route("**/owner/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const headers: Record<string, string> = { ...req.headers() };
    for (const name of ["host", "content-length", "origin", "referer", "sec-fetch-site"]) delete headers[name];
    headers["cf-access-jwt-assertion"] = await accessToken();
    const method = req.method();
    if (method !== "GET" && method !== "HEAD") {
      headers.origin = RIG_SITE;
      headers["sec-fetch-site"] = "same-origin";
    }
    const body = method === "GET" || method === "HEAD" ? undefined : (req.postDataBuffer() ?? undefined);
    const response = await rig.handle(new globalThis.Request(`${RIG_SITE}${url.pathname}${url.search}`, { method, headers, ...(body ? { body: new Uint8Array(body) } : {}) }));
    const out: Record<string, string> = {};
    response.headers.forEach((value, name) => {
      if (name !== "set-cookie" && name !== "content-length") out[name] = value;
    });
    await route.fulfill({ status: response.status, headers: out, body: Buffer.from(await response.arrayBuffer()) });
  });
}

const setCookie = (context: BrowserContext): Promise<void> => context.addCookies([{ name: "hl_edit", value: "1", url: BASE }]);

async function axeClean(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

/** A tap on the phone, a click with the mouse. */
async function press(target: Locator, mobile: boolean): Promise<void> {
  if (mobile) await target.tap();
  else await target.click();
}

const sheet = (page: Page, name: string | RegExp): Locator => page.getByRole("dialog", { name });
const headline = (page: Page): Locator => page.locator('[data-block="hero"] [data-hl-f="/title"]').first();

test.describe("the tap sheet on the home page", () => {
  test.beforeEach(async ({ page, context }, testInfo) => {
    if (testInfo.project.name === "mobile") await page.setViewportSize({ width: 390, height: 844 });
    const rig = await (await rigs()).makeOwnerRig(pageFiles(), { assets, ai: {} });
    await setCookie(context);
    await routeOwner(page, rig);
  });

  test("a headline: the sheet, the words (top card on a phone, in place with a mouse), Done", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    // The old bar controls moved into the sheet.
    await expect(bar.getByRole("button", { name: "New page" })).toHaveCount(0);
    await expect(bar.getByRole("button", { name: "Ask", exact: true })).toHaveCount(0);

    const node = headline(page);
    await expect(node).toHaveAttribute("tabindex", "0");
    await press(node, mobile);
    const dlg = sheet(page, "This headline");
    await expect(dlg).toBeVisible();
    await expect(node).toHaveAttribute("data-hl-target", "");
    await expect(dlg.getByRole("button", { name: "Change the words" })).toBeFocused();
    await expect(dlg.getByRole("button", { name: "Close" })).toBeVisible();
    // The tapped thing sits above the sheet, not under it.
    const box = await node.boundingBox();
    const sheetBox = await dlg.boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(sheetBox!.y + 1);
    await axeClean(page);

    await press(dlg.getByRole("button", { name: "Change the words" }), mobile);
    await expect(dlg).toBeHidden();
    if (mobile) {
      const card = sheet(page, "Headline");
      await expect(card).toBeVisible();
      const ta = card.getByRole("textbox", { name: "Headline" });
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
      await expect(page.locator('[contenteditable][aria-label="Headline"]')).toBeFocused();
      await page.keyboard.press("Control+A");
      await page.keyboard.type("Fresh words for the top");
      await page.keyboard.press("Enter");
    }
    await expect(node).toHaveText("Fresh words for the top");
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await expect(bar.getByText("Changed, not published.")).toBeAttached();
  });

  test("a fixed image says it is part of the design; its section and page rows are there", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No unpublished changes")).toBeVisible();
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
    const dlg = sheet(page, "This photo");
    await expect(dlg).toBeVisible();
    await expect(dlg.getByText("This photo is part of the section's design, so it can't be changed here.")).toBeVisible();
    await expect(dlg.getByRole("button", { name: /^This section:/ })).toHaveAttribute("aria-expanded", "false");
    await dlg.getByRole("button", { name: "This page" }).click();
    await expect(dlg.getByRole("button", { name: "New page" })).toBeVisible();
    await axeClean(page);
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();
  });

  test("This page: add a section from the picker; This section: move it up", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    const order = (): Promise<string[]> => page.locator("[data-hl-page] > [data-hl-b]").evaluateAll((nodes) => nodes.filter((n) => getComputedStyle(n).display !== "none").map((n) => n.getAttribute("data-block") ?? ""));
    const before = await order();

    // The page's own rows: Add a section opens the picker as a view of the same sheet.
    await press(headline(page), mobile);
    const top = sheet(page, "This headline");
    await top.getByRole("button", { name: "This page" }).click();
    await top.getByRole("button", { name: "Add a section", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(1);
    const picker = page.getByRole("dialog", { name: "Add a section" });
    await expect(picker).toBeVisible();
    await axeClean(page);
    await picker.getByRole("button", { name: /^Questions and answers/ }).click();
    await expect(picker).toBeHidden();
    await expect(page.locator('[data-hl-sect="new"]')).toHaveCount(1);
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    const added = await order();
    expect(added.length).toBe(before.length + 1);

    // Any words in the new section open its sheet with its own name; This section has Move up.
    const fresh = page.locator('[data-hl-sect="new"] [data-hl-f]').first();
    await fresh.scrollIntoViewIfNeeded();
    await press(fresh, mobile);
    const dlg = page.getByRole("dialog").filter({ hasText: "In: " });
    await expect(dlg).toBeVisible();
    const disclosure = dlg.getByRole("button", { name: /^This section:/ });
    await disclosure.click();
    await expect(disclosure).toHaveAttribute("aria-expanded", "true");
    await expect(dlg.getByRole("button", { name: "Move up" })).toBeVisible();
    await dlg.getByRole("button", { name: "Move up" }).click();
    await expect(bar.getByText(/^Moved .* up, now section \d+ of \d+$/)).toBeAttached();
    // The sheet stays open on the moved section, with focus still on Move up.
    await expect(dlg.getByRole("button", { name: "Move up" })).toBeFocused();
    expect(await order()).not.toEqual(added);
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();
    // A section added in this draft and moved is still one change.
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
  });

  test("Escape, Close, Back and a swipe down close the sheet; Back does not reload the page", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No unpublished changes")).toBeVisible();
    await page.evaluate(() => { (window as unknown as { __kept: number }).__kept = 1; });
    const kept = (): Promise<number | undefined> => page.evaluate(() => (window as unknown as { __kept?: number }).__kept);
    const open = async (): Promise<Locator> => {
      await press(headline(page), mobile);
      const dlg = sheet(page, "This headline");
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

    // After all those, the next open still works, and a swipe down on the handle closes it.
    dlg = await open();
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
    const mobile = testInfo.project.name === "mobile";
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No unpublished changes")).toBeVisible();
    await press(headline(page), mobile);
    const dlg = sheet(page, "This headline");
    await expect(dlg).toBeVisible();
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
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await expect(sheet(page, /^This (link|page)$/)).toBeVisible();
  });

  test("the keyboard reaches each section through its quiet mark", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No unpublished changes")).toBeVisible();
    const mark = page.getByRole("button", { name: /^Section 1 of \d+: / }).first();
    await expect(mark).toBeAttached();
    // Out of sight and out of the way of taps until it has focus.
    const quiet = await mark.boundingBox();
    expect(quiet === null || quiet.width <= 2).toBeTruthy();
    await mark.focus();
    await expect(mark).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(sheet(page, "This section")).toBeVisible();
    await expect(sheet(page, "This section").getByRole("button", { name: "Move up" })).toHaveAttribute("aria-disabled", "true");
    await axeClean(page);
  });

  test("Something else is the free ask, in the sheet: a question back, then the change", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    await press(headline(page), mobile);
    const dlg = sheet(page, "This headline");
    await press(dlg.getByRole("button", { name: "Something else" }), mobile);
    const ask = page.getByRole("dialog", { name: "Something else" });
    await expect(ask.getByText("About: This headline, in Hero")).toBeVisible();
    await expect(ask.getByRole("textbox")).toBeFocused();
    await axeClean(page);
    await ask.getByRole("textbox").fill("which days");
    await ask.getByRole("button", { name: "Send" }).click();
    await expect(ask.getByText("Which days are you closed?")).toBeVisible();
    await ask.getByRole("textbox").fill("Dec 24 and 25");
    await ask.getByRole("button", { name: "Send" }).click();
    await expect(ask).toBeHidden();
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await expect(bar.getByRole("button", { name: "Drop last ask" })).toBeVisible();
  });

  test("a suggestion answer (stubbed): a refusal is said in words, options are picked from, and a pick is saved", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    let calls = 0;
    await page.route("**/owner/edit/ask/suggest", async (route) => {
      calls += 1;
      const credits = { left: 9, monthly: 10, dailyLeft: 3, daily: 3, renews: "tomorrow" };
      if (calls === 1) await route.fulfill({ json: { ok: false, outcome: "cannot", reason: "This is already short.", message: "This is already short.", credits } });
      else await route.fulfill({ json: { ok: true, outcome: "options", options: ["Brighter days start here", "A fresh start"], credits, message: "Pick one" } });
    });
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    await press(headline(page), mobile);
    const dlg = sheet(page, "This headline");
    await expect(dlg.getByRole("group", { name: "Suggestions" })).toBeVisible();
    await expect(dlg.getByRole("button", { name: "Punchier" })).toBeVisible();
    await press(dlg.getByRole("button", { name: "Friendlier" }), mobile);
    const refused = page.getByRole("dialog", { name: "Friendlier" });
    await expect(refused.getByText("This is already short.")).toBeVisible();
    await press(refused.getByRole("button", { name: "Back" }), mobile);
    await press(sheet(page, "This headline").getByRole("button", { name: "Shorter" }), mobile);
    const view = page.getByRole("dialog", { name: "Shorter" });
    await expect(view.getByText("Pick one")).toBeVisible();
    await expect(view.getByRole("button", { name: "Keep mine" })).toBeVisible();
    await axeClean(page);
    await press(view.getByRole("button", { name: "Brighter days start here" }), mobile);
    await expect(view).toBeHidden();
    await expect(headline(page)).toHaveText("Brighter days start here");
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    expect(calls).toBe(2);
  });

  test("suggestions: a chip offers options and picking one saves it (skipped until the suggestion route answers)", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("No unpublished changes")).toBeVisible();
    const status = await page.evaluate(async () => (await fetch("/owner/edit/ask/suggest", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status);
    test.skip(status === 404, "the suggestion route is not in this build yet");
    await press(headline(page), mobile);
    const dlg = sheet(page, "This headline");
    await expect(dlg.getByRole("group", { name: "Suggestions" })).toBeVisible();
    await dlg.getByRole("button", { name: "Shorter" }).click();
    await expect(dlg.getByText("Pick one")).toBeVisible();
    await axeClean(page);
    await dlg.locator("button.opt2").first().click();
    await expect(dlg).toBeHidden();
    await expect(page.getByRole("region", { name: "Edit mode" }).getByText("1 unpublished change")).toBeVisible();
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

test("a photo: Swap photo opens the chooser, then the description is required and saved", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === "mobile";
  if (mobile) await page.setViewportSize({ width: 390, height: 844 });
  const contents = showcaseContents();
  const hero = contents[0]!;
  const photo = contents.find((entry) => entry.type === "photo-text")!;
  const cta = contents.find((entry) => entry.type === "closing-cta")!;
  const demo = { path: "/edit-demo", title: "Edit demo", description: "A page made to try Edit mode.", status: "live", blocks: [hero, photo, cta] };
  const src = (photo.content.image as { src: string }).src;
  const rig = await (await rigs()).makeOwnerRig({ ...pageFiles(), "src/content/pages/edit-demo.json": JSON.stringify(demo, null, 2) + "\n", [`public${src}`]: "image-bytes" });
  // No hl_edit cookie: the editor is loaded by hand, after the showcase is rearranged into a page of three sections.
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
  const bar = page.getByRole("region", { name: "Edit mode" });
  await expect(bar.getByText("No unpublished changes")).toBeVisible();

  const holder = page.locator('[data-block="photo-text"] [data-hl-f="/image"]');
  await expect(holder).toHaveAttribute("tabindex", "0");
  // The old "Change photo" buttons are gone.
  await expect(page.locator("button[aria-label^='Change photo']")).toHaveCount(0);
  await holder.scrollIntoViewIfNeeded();
  await press(holder, mobile);
  await expect(sheet(page, "This photo")).toBeVisible();
  // The sheet is one dialog whose name follows its view, so it is found by role from here on.
  const dlg = page.getByRole("dialog");
  await axeClean(page);
  const chooser = page.waitForEvent("filechooser");
  await press(dlg.getByRole("button", { name: "Swap photo" }), mobile);
  await (await chooser).setFiles({ name: "team.jpg", mimeType: "image/jpeg", buffer: Buffer.from(JPEG) });
  await expect(dlg.getByText("Photo added.")).toBeVisible();
  await axeClean(page);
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
  await expect(bar.getByText("1 unpublished change")).toBeVisible();

  // Choose what shows, then change its description, are views of the same sheet.
  await press(holder, mobile);
  await press(dlg.getByRole("button", { name: "Choose what shows" }), mobile);
  await dlg.getByLabel("Top").check();
  await dlg.getByRole("button", { name: "Save" }).click();
  await expect(dlg).toBeHidden();
  await expect(img).toHaveCSS("object-position", /50% 0%|center top|top/);
});
