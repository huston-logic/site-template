import { readFileSync, readdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Locator, type Page, type Request } from "@playwright/test";

// Edit mode's documents in a real browser (design E15), at phone width: a post's title on the post's own page, the phone in the
// footer, an optional line emptied and typed back, and the same in try-it mode. /owner/** is answered by the real Worker route
// code over the editor's fakes, as in edit-mode.spec.ts.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
const BASE = "http://localhost:4822";
const RIG_SITE = "https://example.test";
const POST = "item:posts/example";
const EMPTY = "This line will be removed";

interface OwnerRig {
  handle(request: Request | globalThis.Request): Promise<Response>;
}
interface Rigs {
  makeOwnerRig(pages: Record<string, string>): Promise<OwnerRig>;
  accessToken(): Promise<string>;
}
interface Support {
  blogFiles(): Record<string, string>;
}
const RIG_PATH = "../../worker/editor/edit-mode-rig";
const SUPPORT_PATH = "../../worker/editor/test-support";
const rigs = (): Promise<Rigs> => import(RIG_PATH) as Promise<Rigs>;
const support = (): Promise<Support> => import(SUPPORT_PATH) as Promise<Support>;

const pageFiles = (): Record<string, string> =>
  Object.fromEntries(
    readdirSync("src/content/pages")
      .filter((name) => name.endsWith(".json") && name !== "blog.json")
      .map((name) => [`src/content/pages/${name}`, readFileSync(`src/content/pages/${name}`, "utf8")]),
  );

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

async function setCookie(context: BrowserContext): Promise<void> {
  await context.addCookies([{ name: "hl_edit", value: "1", url: BASE }]);
}

async function axeClean(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

async function activate(page: Page, target: Locator, mobile: boolean): Promise<void> {
  if (mobile) await target.tap();
  else {
    await target.focus();
    await page.keyboard.press("Enter");
  }
}

test.describe("documents in Edit mode, at 390 wide", () => {
  let rig: OwnerRig;
  test.beforeEach(async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { makeOwnerRig } = await rigs();
    rig = await makeOwnerRig({ ...pageFiles(), ...(await support()).blogFiles() });
    await setCookie(context);
    await routeOwner(page, rig);
  });

  test("a post's title and the footer phone are edited where they show, and a required line refuses empty", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    await page.goto("/blog/example");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar).toBeVisible();
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    // A post page has no page file, so there is no ask box here.
    await expect(bar.getByRole("button", { name: "Ask" })).toHaveCount(0);

    const title = page.locator(`[data-hl-doc="${POST}"] h1[data-hl-f="/title"]`);
    const summary = page.locator(`[data-hl-doc="${POST}"] [data-hl-f="/description"]`);
    const phone = page.locator('footer [data-hl-doc="settings:business"] [data-hl-f="/phone"]');
    await expect(title).toHaveAttribute("tabindex", "0");
    await expect(summary).toHaveAttribute("tabindex", "0");
    await expect(phone).toHaveAttribute("tabindex", "0");
    await axeClean(page);

    const original = await title.innerText();
    await activate(page, title, mobile);
    await expect(page.locator('[contenteditable][aria-label="Title"]')).toBeFocused();
    await axeClean(page);
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Delete");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("region", { name: "Edit text" })).toContainText("This needs some text.");
    await page.keyboard.type("A post title I typed");
    await page.keyboard.press("Enter");
    await expect(title).toHaveText("A post title I typed");
    await expect(title).toHaveAttribute("data-hl-changed", "draft");
    await expect(bar.getByText("1 unpublished change")).toBeVisible();

    await activate(page, phone, mobile);
    await expect(page.locator('[contenteditable][aria-label="Phone"]')).toBeFocused();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("555 0199");
    await page.keyboard.press("Enter");
    await expect(phone).toHaveText("555 0199");
    await expect(bar.getByText("2 unpublished changes")).toBeVisible();

    // The draft is the owner's, so it shows on another page too: the footer phone, not the post.
    await page.goto("/about");
    await expect(page.locator('footer [data-hl-f="/phone"]')).toHaveText("555 0199");
    await expect(bar.getByText("2 unpublished changes")).toBeVisible();
    await page.goto("/blog/example");
    await expect(title).toHaveText("A post title I typed");

    const before = bar.getByRole("button", { name: "Show before" });
    await activate(page, before, mobile);
    await expect(title).toHaveText(original);
    await activate(page, before, mobile);

    await activate(page, bar.getByRole("button", { name: "Review and publish" }), mobile);
    const dialog = page.getByRole("dialog", { name: "Review your changes" });
    await expect(dialog).toContainText("A post title I typed");
    await expect(dialog).toContainText("555 0199");
    await axeClean(page);
  });

  test("an optional line is emptied, shows that it will be removed, and can be typed back", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    const intro = page.locator('[data-block="hero"] [data-hl-f="/intro"]').first();
    const original = await intro.innerText();

    await activate(page, intro, mobile);
    await expect(page.locator('[contenteditable][aria-label="Introduction"]')).toBeFocused();
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Delete");
    await page.keyboard.press("Enter");
    await expect(intro).toHaveText(EMPTY);
    await expect(intro).toHaveAttribute("data-hl-empty", "");
    await expect(intro).toHaveAttribute("tabindex", "0");
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await axeClean(page);

    await page.reload();
    await expect(intro).toHaveText(EMPTY);
    const box = await intro.boundingBox();
    expect(box!.height).toBeGreaterThan(10);

    await activate(page, intro, mobile);
    await expect(page.locator('[contenteditable][aria-label="Introduction"]')).toHaveText("");
    await page.keyboard.type("Back for good");
    await page.keyboard.press("Enter");
    await expect(intro).toHaveText("Back for good");
    await expect(intro).not.toHaveAttribute("data-hl-empty", /.*/);

    await activate(page, intro, mobile);
    await page.keyboard.press("Control+A");
    await page.keyboard.type(original);
    await page.keyboard.press("Enter");
    await expect(intro).toHaveText(original);
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
  });
});

test("the showcase marks a team member's photo as the document's, and shows the example business details unmarked", async ({ page }) => {
  await page.goto("/blocks");
  await expect(page.locator('[data-hl-doc="item:team/example"] [data-hl-f="/photo"]').first()).toBeAttached();
  await expect(page.locator('[data-block="business-details"] [data-hl-doc]')).toHaveCount(0);
  await expect(page.locator('[data-block="business-details"] [data-hl-f]:not([data-hl-f="/heading"])')).toHaveCount(0);
});

test.describe("documents in try-it mode, at 390 wide", () => {
  test("a post title and the footer phone change in the tab, the empty marker shows, and nothing is sent", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    await page.setViewportSize({ width: 390, height: 844 });
    const seen: Request[] = [];
    page.on("request", (request) => seen.push(request));
    await page.goto("/blog/example?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar).toBeVisible();
    await expect(bar.getByText("No changes yet")).toBeVisible();

    const title = page.locator(`[data-hl-doc="${POST}"] h1[data-hl-f="/title"]`);
    await expect(title).toHaveAttribute("tabindex", "0");
    await axeClean(page);
    await activate(page, title, mobile);
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Delete");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("region", { name: "Edit text" })).toContainText("This needs some text.");
    await page.keyboard.type("A demo title");
    await page.keyboard.press("Enter");
    await expect(title).toHaveText("A demo title");
    const phone = page.locator('footer [data-hl-f="/phone"]');
    await activate(page, phone, mobile);
    await page.keyboard.press("Control+A");
    await page.keyboard.type("555 0123");
    await page.keyboard.press("Enter");
    await expect(phone).toHaveText("555 0123");
    await expect(bar.getByText("2 changes, only in this tab")).toBeVisible();
    await axeClean(page);

    expect(seen.some((r) => new URL(r.url()).pathname === "/_try-it/docs.json")).toBe(true);
    expect(seen.filter((r) => new URL(r.url()).pathname.startsWith("/owner/")).map((r) => r.url())).toEqual([]);
    expect(seen.filter((r) => r.method() !== "GET" && r.method() !== "HEAD").map((r) => `${r.method()} ${r.url()}`)).toEqual([]);
  });

  test("an optional line on the page is emptied and typed back in the tab", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/?try-it");
    const bar = page.getByRole("region", { name: "Edit mode demo" });
    await expect(bar.getByText("No changes yet")).toBeVisible();
    const intro = page.locator('[data-block="hero"] [data-hl-f="/intro"]').first();
    await activate(page, intro, mobile);
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Delete");
    await page.keyboard.press("Enter");
    await expect(intro).toHaveText(EMPTY);
    await expect(bar.getByText("1 change, only in this tab")).toBeVisible();
    await axeClean(page);
  });
});
