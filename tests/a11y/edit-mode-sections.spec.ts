import { readFileSync, readdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";

// Edit mode's sections and new pages in a real browser (docs/superpowers/specs/2026-12-10-edit-mode-build-4-design.md, S9), at
// phone width. Every /owner/** request is answered by the real Worker route code over the editor's fakes, as in edit-mode.spec.ts.
//
// WRITTEN AGAINST THE CONTRACT ("Routes and answers" in the design), while the Worker side (drafts.ts, routes.ts) was being built
// in parallel. Run it after the two are merged: `npm run build`, then `npx playwright test tests/a11y/edit-mode-sections.spec.ts`.
// The rig's static assets serve the build's own out/_sections/pieces.json, as the Worker's ASSETS binding does.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
const BASE = "http://localhost:4822";
const RIG_SITE = "https://example.test";
const FAQ = "Questions and answers";

interface OwnerRig {
  t: { github: { merge(change: number): void; pulls: readonly { mergeCommitSha: string | null }[] }; assets: { commit: string | null } };
  handle(request: Request | globalThis.Request): Promise<Response>;
}
interface Rigs {
  makeOwnerRig(pages: Record<string, string>, options?: { assets?: { fetch(request: Request | globalThis.Request): Promise<Response> } }): Promise<OwnerRig>;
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

/** The page's visible sections, by block type, in the order they show. */
const order = (page: Page): Promise<string[]> => page.locator("[data-hl-page] > [data-hl-b]").evaluateAll((nodes) => nodes.filter((n) => getComputedStyle(n).display !== "none").map((n) => n.getAttribute("data-block") ?? ""));

test.describe("sections and new pages in Edit mode, at 390 wide", () => {
  let rig: OwnerRig;
  test.beforeEach(async ({ page, context }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    rig = await (await rigs()).makeOwnerRig(pageFiles(), { assets });
    await setCookie(context);
    await routeOwner(page, rig);
  });

  test("add, edit, move, remove and take back, make a new page with two sections, review, publish, go live and undo", async ({ page }, testInfo) => {
    const mobile = testInfo.project.name === "mobile";
    await page.goto("/");
    const bar = page.getByRole("region", { name: "Edit mode" });
    await expect(bar.getByText("No unpublished changes")).toBeVisible();
    const before = await order(page);
    expect(before[0]).toBe("hero");

    // Each section has a bar; the top one cannot move or go, and says why.
    const top = page.getByRole("group", { name: /^Section 1 of \d+: Hero$/ });
    await expect(top.getByRole("button", { name: "Remove: Hero" })).toHaveAttribute("aria-disabled", "true");
    await expect(top.getByText("This is the top of the page.", { exact: false }).first()).toBeVisible();
    await axeClean(page);

    // Add a section from the picker.
    await activate(page, page.getByRole("button", { name: "Add a section after Highlights" }), mobile);
    const picker = page.getByRole("dialog", { name: "Add a section" });
    await expect(picker).toBeVisible();
    await expect(picker.getByRole("button", { name: new RegExp(`^${FAQ}`) })).toBeVisible();
    await axeClean(page);
    await activate(page, picker.getByRole("button", { name: new RegExp(`^${FAQ}`) }), mobile);
    await expect(picker).toHaveCount(0);
    const faqBar = page.getByRole("group", { name: new RegExp(`^Section 3 of \\d+: ${FAQ}$`) });
    await expect(faqBar.getByText("New section, not published")).toBeVisible();
    await expect(faqBar.locator(".lab")).toBeFocused();
    await expect(bar.getByText(`Added ${FAQ}, not published`)).toBeAttached();
    await expect(bar.getByText("1 unpublished change")).toBeVisible();
    await expect(page.locator('[data-hl-sect="new"]')).toHaveCount(1);
    await axeClean(page);

    // Change its headline: the new section's words are tapped like any other.
    const headline = page.locator('[data-hl-sect="new"] [data-hl-f="/heading"]').first();
    await expect(headline).toHaveAttribute("tabindex", "0");
    await activate(page, headline, mobile);
    await page.keyboard.press("Control+A");
    await page.keyboard.type("What people ask first");
    await page.keyboard.press("Enter");
    await expect(headline).toHaveText("What people ask first");
    await expect(bar.getByText("2 unpublished changes")).toBeVisible();

    // Move it up: the move is announced and focus stays on its Move up control.
    await faqBar.getByRole("button", { name: `Move up: ${FAQ}` }).click();
    await expect(bar.getByText(new RegExp(`^Moved ${FAQ} up, now section 2 of \\d+$`))).toBeAttached();
    await expect(page.getByRole("group", { name: new RegExp(`^Section 2 of \\d+: ${FAQ}$`) }).getByRole("button", { name: `Move up: ${FAQ}` })).toBeFocused();
    expect(await order(page)).toEqual([before[0], "faq", ...before.slice(1)]);
    await axeClean(page);

    // Remove another section and take it back.
    await page.getByRole("button", { name: "Remove: Highlights" }).click();
    const gone = page.getByRole("group", { name: "Section removed, not published: Highlights" });
    await expect(gone.getByRole("button", { name: "Take back: Highlights" })).toBeFocused();
    await expect(page.locator('[data-hl-sect="removed"]')).toHaveCount(1);
    await axeClean(page);
    await gone.getByRole("button", { name: "Take back: Highlights" }).click();
    await expect(page.locator('[data-hl-sect="removed"]')).toHaveCount(0);

    // The draft is the owner's: it is still there after a reload.
    await page.reload();
    await expect(bar.getByText("2 unpublished changes")).toBeVisible();
    await expect(page.locator('[data-hl-sect="new"] [data-hl-f="/heading"]').first()).toHaveText("What people ask first");

    // A new page with two sections.
    await activate(page, bar.getByRole("button", { name: "New page" }), mobile);
    const form = page.getByRole("dialog", { name: "New page" });
    await form.getByLabel("Page name").fill("Our process");
    await expect(form.getByText("Its address will be /our-process")).toBeVisible();
    await form.getByLabel("Title for search (max 60)").fill("Our process");
    await form.getByLabel("Description for search (50 to 160)").fill("How I work with you, from the first call to the finished job, with the steps in between.");
    await form.getByLabel("Show it in the menu").check();
    await axeClean(page);
    await activate(page, form.getByRole("button", { name: "Make the page" }), mobile);
    await expect(page).toHaveURL(/\/our-process$/);
    const note = page.getByRole("group", { name: "New page, not published" });
    await expect(note).toBeVisible();
    await expect(note.getByRole("link", { name: "Back to the home page" })).toBeVisible();
    await expect(page.locator('[data-hl-page="/our-process"] [data-block="hero"] [data-hl-f="/title"]').first()).toHaveText("Our process");
    await expect(bar.getByRole("button", { name: "Open new page: Our process" })).toBeVisible();
    await axeClean(page);

    for (const title of [FAQ, "Numbered steps"]) {
      const groups = page.getByRole("group", { name: /^Section \d+ of \d+: / });
      const last = groups.last();
      const lastName = ((await last.getAttribute("aria-label")) ?? "").replace(/^Section \d+ of \d+: /, "");
      await activate(page, page.getByRole("button", { name: `Add a section after ${lastName}` }), mobile);
      await activate(page, page.getByRole("dialog", { name: "Add a section" }).getByRole("button", { name: new RegExp(`^${title}`) }), mobile);
      await expect(page.getByRole("group", { name: new RegExp(`^Section \\d+ of \\d+: ${title}$`) })).toBeVisible();
    }
    expect(await order(page)).toEqual(["hero", "faq", "steps"]);
    await axeClean(page);

    // Back to the home page, then review, publish and watch it go live.
    await activate(page, note.getByRole("link", { name: "Back to the home page" }), mobile);
    await expect(page).toHaveURL(/\/$/);
    await expect(bar.getByText(/unpublished changes?$/)).toBeVisible();
    await activate(page, bar.getByRole("button", { name: "Review and publish" }), mobile);
    const review = page.getByRole("dialog", { name: "Review your changes" });
    await expect(review).toContainText("Our process");
    await expect(review).toContainText("What people ask first");
    await axeClean(page);
    await page.clock.install();
    await activate(page, review.getByRole("button", { name: "Publish" }), mobile);
    await expect(bar.getByText("Change 1: checking")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Move up: / }).first()).toHaveCount(0);

    rig.t.github.merge(1);
    await page.clock.fastForward(16_000);
    await expect(bar.getByText("Change 1: going live")).toBeVisible();
    rig.t.assets.commit = rig.t.github.pulls[0].mergeCommitSha;
    await page.clock.fastForward(16_000);
    await expect(bar.getByText("Change 1 is live.")).toBeVisible();

    await activate(page, bar.getByRole("button", { name: "Undo last change" }), mobile);
    const undo = page.getByRole("dialog", { name: "Review your changes" });
    await expect(undo).toBeVisible();
    await activate(page, undo.getByRole("button", { name: "Publish" }), mobile);
    await expect(bar.getByText("Change 2: checking")).toBeVisible();
  });
});
