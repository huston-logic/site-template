import { readFileSync, readdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { registry } from "../../src/blocks/definitions";
import type { AnyBlockDefinition } from "../../src/blocks/schema";
import { showcase } from "../../src/content/showcase";
import { editableFields } from "../../src/edit-mode/fields";

// Edit mode in a real browser: the built site, with every /owner/** request answered by the real Worker route code over the
// editor's fakes (a fake sign-in, fake GitHub, KV and uploads).
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
const BASE = "http://localhost:4822";
const RIG_SITE = "https://example.test";
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

// The Worker's fakes are loaded by a variable path, so the site's type check (which leaves worker/ to its own tsconfig) does not read them.
interface OwnerRig {
  t: { github: { merge(change: number): void; pulls: readonly { mergeCommitSha: string | null }[] }; assets: { commit: string | null } };
  handle(request: Request): Promise<Response>;
}
interface Rigs {
  makeOwnerRig(pages: Record<string, string>): Promise<OwnerRig>;
  accessToken(): Promise<string>;
}
const RIG_PATH = "../../worker/editor/edit-mode-rig";
const rigs = (): Promise<Rigs> => import(RIG_PATH) as Promise<Rigs>;
const makeOwnerRig = async (pages: Record<string, string>): Promise<OwnerRig> => (await rigs()).makeOwnerRig(pages);
const accessToken = async (): Promise<string> => (await rigs()).accessToken();

const pageFiles = (): Record<string, string> =>
  Object.fromEntries(
    readdirSync("src/content/pages")
      .filter((name) => name.endsWith(".json") && name !== "blog.json")
      .map((name) => [`src/content/pages/${name}`, readFileSync(`src/content/pages/${name}`, "utf8")]),
  );

/** The showcase gives a repeated heading its block and variant; the first block to use a heading keeps it. */
function exampleFor(def: AnyBlockDefinition, variantName: string, seen: Set<string>): Record<string, unknown> {
  const content = def.example as Record<string, unknown>;
  if (typeof content.heading !== "string") return content;
  const heading = seen.has(content.heading) ? `${content.heading} (${def.type}, ${variantName})` : content.heading;
  seen.add(content.heading);
  return { ...content, heading };
}

/** What /blocks shows at each position: its own hero, then every registered block in every variant. */
function showcaseContents(): { type: string; content: Record<string, unknown> }[] {
  const seen = new Set<string>();
  const list: { type: string; content: Record<string, unknown> }[] = [{ type: "hero", content: { title: showcase.title, intro: showcase.intro } }];
  for (const def of registry) for (const variant of def.variants) list.push({ type: def.type, content: exampleFor(def, variant.name, seen) });
  return list;
}

async function routeOwner(page: Page, rig: OwnerRig): Promise<void> {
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
    const response = await rig.handle(new Request(`${RIG_SITE}${url.pathname}${url.search}`, { method, headers, ...(body ? { body: new Uint8Array(body) } : {}) }));
    const out: Record<string, string> = {};
    response.headers.forEach((value, name) => {
      if (name !== "set-cookie" && name !== "content-length") out[name] = value;
    });
    await route.fulfill({ status: response.status, headers: out, body: Buffer.from(await response.arrayBuffer()) });
  });
}

async function setCookie(context: BrowserContext): Promise<void> {
  await context.addCookies([{ name: "hl_edit", value: "1", url: BASE }]);
}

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

test.describe("Edit mode on the home page", () => {
  let rig: OwnerRig;
  test.beforeEach(async ({ page, context }) => {
    rig = await makeOwnerRig(pageFiles());
    await setCookie(context);
    await routeOwner(page, rig);
  });

  test("change a headline, review, publish, go live and undo", async ({ page, isMobile }) => {
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar).toBeVisible();
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    await axeClean(page);

    const headline = page.locator('[data-block="hero"] [data-hl-f="/title"]').first();
    await expect(headline).toHaveAttribute("tabindex", "0");
    const original = await headline.innerText();
    await activate(page, headline, isMobile);
    await expect(page.locator('[contenteditable][aria-label="Headline"]')).toBeFocused();
    await axeClean(page);
    // The text being edited is never under the bar.
    const box = await headline.boundingBox();
    const barBox = await bar.boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(barBox!.y);

    // Escape puts the words back, ends the edit and leaves focus on the text.
    await page.keyboard.type("scrap");
    await page.keyboard.press("Escape");
    await expect(headline).not.toHaveAttribute("contenteditable", /.*/);
    await expect(headline).toHaveText(original);
    await expect(headline).toBeFocused();
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    await activate(page, headline, isMobile);
    await expect(page.locator('[contenteditable][aria-label="Headline"]')).toBeFocused();

    await page.keyboard.press("Control+A");
    await page.keyboard.type("A headline I typed");
    await page.keyboard.press("Enter");
    await expect(headline).toBeFocused();
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await expect(headline).toHaveText("A headline I typed");
    await expect(headline).toHaveAttribute("data-hl-changed", "draft");

    await page.reload();
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await expect(headline).toHaveText("A headline I typed");

    const before = bar.getByRole("button", { name: "Show before" });
    await activate(page, before, isMobile);
    await expect(before).toHaveAttribute("aria-pressed", "true");
    await expect(headline).not.toHaveText("A headline I typed");
    await activate(page, before, isMobile);
    await expect(headline).toHaveText("A headline I typed");

    await activate(page, bar.getByRole("button", { name: "Review and publish" }), isMobile);
    const dialog = page.getByRole("dialog", { name: "Review your changes" });
    await expect(dialog).toContainText("A headline I typed");
    await axeClean(page);
    // The script polls every 15 seconds, from a timer made when it publishes: fake the clock from here on.
    await page.clock.install();
    await activate(page, dialog.getByRole("button", { name: "Publish" }), isMobile);
    await expect(bar.getByText("Change 1: checking")).toBeVisible();
    await expect(bar.getByText("No unpublished changes")).toBeVisible();

    rig.t.github.merge(1);
    await page.clock.fastForward(16_000);
    await expect(bar.getByText("Change 1: going live")).toBeVisible();
    rig.t.assets.commit = rig.t.github.pulls[0].mergeCommitSha;
    await page.clock.fastForward(16_000);
    await expect(bar.getByText("Change 1 is live.")).toBeVisible();

    await activate(page, bar.getByRole("button", { name: "Undo last change" }), isMobile);
    const undo = page.getByRole("dialog", { name: "Review your changes" });
    await expect(undo.locator("pre")).toContainText("Hero headline");
    await activate(page, undo.getByRole("button", { name: "Publish" }), isMobile);
    await expect(bar.getByText("Change 2: checking")).toBeVisible();
  });

  test("a link to another page loads it whole, so it can be edited there too", async ({ page, isMobile }) => {
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Edit mode" })).toBeVisible();
    await activate(page, page.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: "About" }), isMobile);
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.getByRole("region", { name: "Edit mode" })).toBeVisible();
    await expect(page.locator('[data-block="hero"] [data-hl-f="/title"]').first()).toHaveAttribute("tabindex", "0");
  });
});

test.describe("Edit mode on a photo", () => {
  test("change a photo with its description and crop", async ({ page, context, isMobile }) => {
    const contents = showcaseContents();
    const hero = contents[0];
    const photo = contents.find((entry) => entry.type === "photo-text")!;
    const cta = contents.find((entry) => entry.type === "closing-cta")!;
    const demo = {
      path: "/edit-demo",
      title: "Edit demo",
      description: "A page made to try Edit mode.",
      status: "live",
      blocks: [hero, photo, cta],
    };
    const src = (photo.content.image as { src: string }).src;
    const rig = await makeOwnerRig({ ...pageFiles(), "src/content/pages/edit-demo.json": JSON.stringify(demo, null, 2) + "\n", [`public${src}`]: "image-bytes" });
    await routeOwner(page, rig);
    void context;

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
    const change = page.getByRole("button", { name: /Change photo/ });
    await expect(change).toBeVisible();
    await activate(page, change, isMobile);
    const dialog = page.getByRole("dialog", { name: "Change photo" });
    await expect(dialog).toBeVisible();
    await axeClean(page);

    await dialog.getByLabel("Choose a photo").setInputFiles({ name: "team.jpg", mimeType: "image/jpeg", buffer: Buffer.from(JPEG) });
    await expect(dialog.getByText("Photo added.")).toBeVisible();

    const description = dialog.getByLabel("Describe the photo");
    await description.fill("");
    await activate(page, dialog.getByRole("button", { name: "Save" }), isMobile);
    await expect(dialog.getByRole("alert")).toContainText("Describe the photo");
    await description.fill("The team on the shop steps");
    await dialog.getByLabel("Top").check();
    await activate(page, dialog.getByRole("button", { name: "Save" }), isMobile);
    await expect(dialog).toBeHidden();

    const img = page.locator('[data-block="photo-text"] [data-hl-f="/image"] img');
    await expect(img).toHaveAttribute("src", /\/owner\/uploads\/up\d{6}\/preview$/);
    await expect(img).toHaveAttribute("alt", "The team on the shop steps");
    await expect(bar.getByText("1 unpublished change")).toBeVisible();

    await activate(page, bar.getByRole("button", { name: "Review and publish" }), isMobile);
    const review = page.getByRole("dialog", { name: "Review your changes" });
    await expect(review.locator("pre")).toContainText("The team on the shop steps");
  });
});

test("every field a block lists is marked on the showcase, and nothing else is", async ({ page }) => {
  await page.goto("/blocks");
  const found = await page.evaluate(() => {
    const out: Record<string, string[]> = {};
    document.querySelectorAll("[data-hl-b]").forEach((wrap) => {
      const pointers: string[] = [];
      wrap.querySelectorAll("[data-hl-f]").forEach((node) => {
        // A field inside a document (a team member's photo) belongs to that document, not to the block (design E15).
        if (node.closest("[data-hl-b]") === wrap && node.closest("[data-hl-doc]") === null) pointers.push(node.getAttribute("data-hl-f") ?? "");
      });
      out[wrap.getAttribute("data-hl-b") ?? ""] = pointers;
    });
    return out;
  });
  const problems: string[] = [];
  const contents = showcaseContents();
  contents.forEach((entry, index) => {
    const def = registry.find((d) => d.type === entry.type)!;
    const expected = editableFields(def.fields, entry.content).map((f) => f.pointer);
    const marked = found[String(index)] ?? [];
    const missing = expected.filter((p) => !marked.includes(p) && !(entry.type === "post-index" && p === "/emptyText") && !(entry.type === "contact-form" && p === "/buttonLabel"));
    const extra = marked.filter((p) => !expected.includes(p));
    if (missing.length > 0 || extra.length > 0) problems.push(`block ${index} (${entry.type}): ${missing.length ? `not marked: ${missing.join(", ")}` : ""}${extra.length ? ` marked but not listed: ${extra.join(", ")}` : ""}`);
  });
  expect(Object.keys(found).length).toBe(contents.length);
  expect(problems).toEqual([]);
});
