import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { siteConfig } from "../../site.config";
import { nudgesFor, pickNudges } from "../../src/nudges/rules";
import { UPLOADS_SCRIPT } from "../../worker/editor/uploads-script";
import { renderConfirm, renderConnections, renderConsent, renderMessage, renderOwnerHome, renderRemoveConfirm, type PageBase, type UploadsSection } from "../../worker/editor/owner-page";
import { JPEG, makeRig, pageFiles, RIG_SITE, rigs, type OwnerRig } from "./edit-sheet-support";

// Same tag set as site.a11y.spec.ts.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

const base: PageBase = { siteName: "Example Co", siteUrl: "https://example.test", email: "owner@example.test", theme: siteConfig.editor.pageColors };
const proposal = {
  id: "p1",
  summary: "Update the opening hours",
  createdAt: "2026-01-01T12:00:00.000Z",
  changeList: "Page /about\n- Changes the heading to: Open Monday to Friday\n- Adds a block: a call to action with a very long unbroken value https://example.test/some/very/long/address/that/keeps/going/and/going",
  previewLink: "https://change-owner-p1-example.acct.workers.dev",
  uploads: [],
};

const limits = { photoBytes: 20_000_000, pdfBytes: 10_000_000, expireDays: 30 };
const uploadItems: UploadsSection["items"] = [
  { id: "up000003", name: "Price sheet with a very long name that keeps going and going without any breaks at all", kind: "pdf", bytes: 240_000, pages: 3, uploadedAt: "2026-01-01T11:00:00.000Z", expiresAt: "2026-01-31T11:00:00.000Z", onSite: false },
  { id: "up000002", name: "Shop front", kind: "photo", bytes: 180_000, width: 1600, height: 1200, uploadedAt: "2026-01-01T10:00:00.000Z", expiresAt: "2026-01-31T10:00:00.000Z", onSite: true },
  { id: "up000001", name: "Team at the counter", kind: "photo", bytes: 150_000, width: 1200, height: 1600, uploadedAt: "2026-01-01T09:00:00.000Z", expiresAt: "2026-01-02T09:00:00.000Z", onSite: false },
];
const uploads: UploadsSection = { items: uploadItems, limits, now: "2026-01-01T12:00:00.000Z" };

const jobs = [
  { id: "closed-day", words: "We're closed or have different hours for a day", go: { screen: "business" as const, focus: "/hours" } },
  { id: "regular-hours", words: "Change our regular hours", go: { screen: "business" as const, focus: "/hours" } },
  { id: "announcement", words: "Put an announcement at the top of the site", go: { ask: "Put an announcement at the top that says " } },
  { id: "fix-words", words: "Fix or change some words", go: { point: "words" as const } },
  { id: "swap-photo", words: "Swap a photo", go: { point: "photo" as const }, where: { page: "/about", block: 1 } },
  { id: "change-price", words: "Change a price", go: { point: "price" as const } },
];
const day = { opens: "09:00", closes: "17:00" };
/** The most a home asks at once: a holiday, and the hours with their lines under the question. */
const nudges = pickNudges(
  nudgesFor({ today: "2026-11-20", country: "US", business: { hours: { monday: day, tuesday: day, wednesday: day, thursday: day, friday: day, saturday: "closed", sunday: "closed" } }, notice: null, events: [], texts: [], gallery: null, facts: { firstSeen: "2026-01-01" } }),
  {},
  "2026-11-20",
);

const states: Record<string, string> = {
  "home after a saved answer": renderOwnerHome({ ...base, proposals: [], changes: [], editMode: true, uploads, saved: true, nudges: nudges.slice(1) }),
  "home with questions": renderOwnerHome({ ...base, proposals: [proposal], changes: [], editMode: true, uploads, nudges }),
  "home with items": renderOwnerHome({
    ...base,
    proposals: [proposal, { ...proposal, id: "p2", summary: "Add a new service" }],
    changes: [
      { change: 14, title: "Update the opening hours", state: "live", publishedAt: "2026-01-01T10:00:00.000Z", liveAt: "2026-01-01T10:05:00.000Z" },
      { change: 13, title: "Fix a typo", state: "stuck", publishedAt: "2026-01-01T09:00:00.000Z", failedChecks: ["check"] },
      { change: 12, title: "Rejected idea", state: "stopped", publishedAt: "2025-12-30T09:00:00.000Z" },
    ],
  }),
  "home with uploads": renderOwnerHome({ ...base, proposals: [proposal], changes: [], uploads }),
  "home with upload results": renderOwnerHome({
    ...base,
    proposals: [],
    changes: [],
    uploads: { ...uploads, results: [{ name: "Shop front.jpg", ok: true, message: "Added \"Shop front\"." }, { name: "Holiday.mp4", ok: false, message: "Videos can't be uploaded here. Put the video on YouTube or Vimeo, then ask your AI app to add it with its link." }] },
  }),
  "home with no uploads": renderOwnerHome({ ...base, proposals: [], changes: [], uploads: { items: [], limits, now: uploads.now } }),
  "home uploads unavailable": renderOwnerHome({ ...base, proposals: [], changes: [], uploads: { items: null, limits, now: uploads.now } }),
  "confirm with uploads": renderConfirm({ ...base, proposal: { ...proposal, uploads: [{ id: "up000002", name: "Shop front", kind: "photo" }, { id: "up000003", name: "Price sheet", kind: "pdf" }] } }),
  "remove confirm": renderRemoveConfirm({ ...base, upload: uploadItems[1] }),
  "home with tiles, Edit mode on": renderOwnerHome({ ...base, proposals: [proposal], changes: [], editMode: true }),
  "home with the Quick changes card": renderOwnerHome({ ...base, proposals: [proposal], changes: [], editMode: true, jobs }),
  connections: renderConnections({
    ...base,
    rows: [
      { name: "Form messages", connected: true, line: "Messages from your contact form reach you." },
      { name: "Google Analytics", connected: false, line: "Not set up yet. Huston Logic connects it." },
      { name: "Payments", connected: false, line: "Not turned on for this site." },
    ],
  }),
  "home empty": renderOwnerHome({ ...base, proposals: [], changes: [] }),
  "home unavailable": renderOwnerHome({ ...base, proposals: null, changes: null }),
  confirm: renderConfirm({ ...base, proposal }),
  consent: renderConsent({ ...base, handle: "h", clientName: "Claude", redirectHost: "claude.ai", redirectIsLoopback: false }),
  "consent loopback": renderConsent({ ...base, handle: "h", clientName: "A local app", clientDomain: "app.example.test", redirectHost: "127.0.0.1", redirectIsLoopback: true }),
  message: renderMessage({ ...base, title: "Published", body: "Change 15 was opened.\nIt is not live yet." }),
};

const sizes = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
];

for (const [state, html] of Object.entries(states)) {
  for (const size of sizes) {
    test(`owner page, ${state}, ${size.name}: no axe violations and no sideways scroll`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.setContent(html);
      const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
      const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      expect(fits).toBe(true);
    });
  }
}

test("the questions: one card and the other folded, between Edit this site and Quick changes; 44px buttons that say what they answer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.setContent(states["home with questions"]);
  await expect(page.getByRole("heading", { name: "A quick question", level: 2 })).toBeVisible();
  await expect(page.getByText("Nothing goes live until you press Publish.")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Yes, closed: Thursday is Thanksgiving. Are you closed?" })).toBeVisible();
  const folded = page.locator(".questions details");
  await expect(folded.getByRole("button").first()).toBeHidden();
  expect((await folded.locator("summary").boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await folded.locator("summary").click();
  await expect(page.getByRole("button", { name: /^Not now/ })).toHaveCount(2);
  for (const button of await page.locator(".questions").getByRole("button").all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const edit = (await page.locator(".tile").first().boundingBox())!;
  expect((await page.getByRole("heading", { name: "A quick question" }).boundingBox())!.y - (edit.y + edit.height)).toBeGreaterThanOrEqual(16);
  const last = (await page.locator(".questions").boundingBox())!;
  expect((await page.locator(".tile").nth(1).boundingBox())!.y - (last.y + last.height)).toBeGreaterThanOrEqual(16);
});

test("the saved line: above the questions, and said once, so a reload does not repeat it", async ({ page }) => {
  // The home as the Worker answers it: the line only with the flag in the address, and the page's own script.
  await page.route("https://example.test/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/owner/uploads.js") return route.fulfill({ contentType: "application/javascript", body: UPLOADS_SCRIPT });
    if (url.pathname !== "/owner") return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ contentType: "text/html", body: renderOwnerHome({ ...base, proposals: [], changes: [], editMode: true, nudges, saved: url.searchParams.get("saved") === "draft" }) });
  });
  await page.goto("https://example.test/owner?saved=draft");
  const line = page.getByRole("status").filter({ hasText: "Saved, not published. Choose Edit this site to publish it." });
  await expect(line).toBeVisible();
  const heading = (await page.getByRole("heading", { name: "A quick question" }).boundingBox())!;
  expect((await line.boundingBox())!.y).toBeLessThan(heading.y);
  await expect(page).toHaveURL("https://example.test/owner");
  await page.reload();
  await expect(page.getByRole("heading", { name: "A quick question" })).toBeVisible();
  await expect(line).toHaveCount(0);
});

test.describe("the home tiles", () => {
  for (const [width, columns] of [[390, 1], [1280, 2]] as const) {
    test(`${width} wide: ${columns} column(s), 44px targets, a visible focus ring`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.setContent(renderOwnerHome({ ...base, proposals: [], changes: [], editMode: true }));
      const tiles = page.locator(".tile");
      await expect(tiles).toHaveCount(4);
      const xs = await tiles.evaluateAll((nodes) => new Set(nodes.map((n) => Math.round(n.getBoundingClientRect().x))).size);
      expect(xs).toBe(columns);
      for (const link of await page.locator(".tile a").all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      const outline = await page.evaluate(() => getComputedStyle(document.activeElement!.closest(".tile")!).outlineStyle);
      expect(outline).toBe("solid");
    });
  }
});

interface Post {
  origin?: string;
  site?: string;
  status: number;
}

/**
 * A real HTTP server in front of the rig. A Playwright route never sees Sec-Fetch-Site (the browser adds it after interception), so
 * only a real server shows what a browser sends. The browser's Origin and Sec-Fetch-Site go to the Worker unchanged, except that
 * this server's own origin stands for the rig's site.
 */
async function serveOwner(rig: OwnerRig): Promise<{ base: string; posts: Post[]; close(): void }> {
  const token = await (await rigs()).accessToken();
  const posts: Post[] = [];
  let base = "";
  const server = createServer((req, res) => {
    const record = (status: number): void => {
      if (req.method === "POST") posts.push({ origin: req.headers.origin, site: req.headers["sec-fetch-site"] as string | undefined, status });
    };
    void (async () => {
      try {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const headers = new Headers();
        for (const name of ["content-type", "accept", "origin", "sec-fetch-site"]) {
          const value = req.headers[name];
          if (typeof value === "string") headers.set(name, name === "origin" && value === base ? RIG_SITE : value);
        }
        headers.set("cf-access-jwt-assertion", token);
        const method = req.method ?? "GET";
        const response = await rig.handle(new globalThis.Request(`${RIG_SITE}${req.url}`, { method, headers, ...(method === "POST" ? { body: new Uint8Array(Buffer.concat(chunks)) } : {}) }));
        const body = Buffer.from(await response.arrayBuffer());
        record(response.status);
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(body);
      } catch (error) {
        // The cause goes to the test log, never into the page the browser gets.
        console.error("serveOwner:", error);
        record(500);
        res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
        res.end("The test server failed. The cause is in the test log.");
      }
    })();
  });
  await new Promise<void>((done) => server.listen(0, "localhost", done));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
  return { base, posts, close: () => (server.closeAllConnections(), void server.close()) };
}

/** A rig whose owner has uploaded one photo. */
async function rigWithUpload(): Promise<{ rig: OwnerRig; id: string }> {
  const rig = await makeRig(pageFiles());
  const form = new FormData();
  form.append("file", new File([JPEG], "Shop front.jpg", { type: "image/jpeg" }));
  const added = await rig.handle(
    new globalThis.Request(`${RIG_SITE}/owner/uploads`, { method: "POST", headers: { origin: RIG_SITE, accept: "application/json", "cf-access-jwt-assertion": await (await rigs()).accessToken() }, body: form }),
  );
  expect(added.status).toBe(200);
  const { upload } = (await added.json()) as { upload: { id: string } };
  return { rig, id: upload.id };
}

test("a plain form on the owner page is accepted with the headers a real browser sends", async ({ page }) => {
  const { rig, id } = await rigWithUpload();
  const server = await serveOwner(rig);
  try {
    await page.goto(`${server.base}/owner/uploads/remove?upload=${id}`);
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Removed");
    // What the browser sent for a plain form post from a no-referrer page.
    expect(server.posts).toEqual([{ origin: "null", site: "same-origin", status: 200 }]);
  } finally {
    server.close();
  }
});

test.describe("the site's questions with JavaScript off", () => {
  test.use({ javaScriptEnabled: false });
  test("the answers are plain forms: Yes saves the day off, and the home says it is not published", async ({ page }) => {
    const rig = await makeRig(pageFiles(), { nudges: {}, now: "2026-12-20T18:00:00.000Z" });
    const server = await serveOwner(rig);
    try {
      for (const [width, height] of [[1280, 900], [390, 844]]) {
        await page.setViewportSize({ width, height });
        await page.goto(`${server.base}/owner`);
        await expect(page.getByRole("heading", { name: "Friday is Christmas Day. Are you closed?" })).toBeVisible();
        const tops = await Promise.all(["Edit this site", "A quick question", "What do you want to do?", "Your guide"].map(async (name) => (await page.getByRole("heading", { name, exact: true }).boundingBox())!.y));
        expect(tops).toEqual([...tops].sort((a, b) => a - b));
        if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/f1-home-${width}.png`, fullPage: true });
      }
      await page.getByText("One more question").click();
      await expect(page.getByRole("heading", { name: "Friday, January 1 is New Year's Day. Are you closed?" })).toBeVisible();
      await page.getByRole("button", { name: "Not now: Friday, January 1 is New Year's Day. Are you closed?" }).click();
      await expect(page.getByText("We'll ask again in a month.")).toBeVisible();
      await page.getByRole("button", { name: "Yes, closed: Friday is Christmas Day. Are you closed?" }).click();
      await expect(page.getByText("Saved, not published. Choose Edit this site to publish it.")).toBeVisible();
      await expect(page.getByRole("heading", { name: "Friday is Christmas Day. Are you closed?" })).toHaveCount(0);
      expect(server.posts.map(({ status }) => status)).toEqual([303, 303]);
    } finally {
      server.close();
    }
  });
});

const attr = (value: string): string => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The real remove-confirm form as another page would copy it: the same fields and values, posting to the owner server. */
async function copiedRemoveForm(page: Page, base: string, id: string): Promise<string> {
  await page.goto(`${base}/owner/uploads/remove?upload=${id}`);
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Remove", exact: true }) });
  const action = await form.getAttribute("action");
  const fields = await form.locator("input").evaluateAll((nodes) => nodes.map((n) => ({ name: n.getAttribute("name") ?? "", value: n.getAttribute("value") ?? "" })));
  expect(action).toBeTruthy();
  expect(fields.length).toBeGreaterThan(0);
  const inputs = fields.map((f) => `<input type="hidden" name="${attr(f.name)}" value="${attr(f.value)}">`).join("");
  return `<form method="post" action="${attr(new URL(action ?? "", base).href)}">${inputs}<button type="submit">Send</button></form>`;
}

/** Another site to the browser: 127.0.0.1, while the owner server is on localhost. */
async function serveHostile(html: string, headers: Record<string, string> = {}): Promise<{ url: string; close(): void }> {
  const server = createServer((_req, res) => {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", ...headers });
    res.end(`<!doctype html><html lang="en"><title>Another site</title>${html}</html>`);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, close: () => (server.closeAllConnections(), void server.close()) };
}

const REFUSED: Post = { origin: "null", site: "cross-site", status: 403 };

test("a no-referrer page on another site cannot post the owner's form", async ({ page }) => {
  const { rig, id } = await rigWithUpload();
  const server = await serveOwner(rig);
  let hostile: Awaited<ReturnType<typeof serveHostile>> | undefined;
  try {
    hostile = await serveHostile(await copiedRemoveForm(page, server.base, id), { "referrer-policy": "no-referrer" });
    await page.goto(hostile.url);
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Not allowed");
    expect(server.posts).toEqual([REFUSED]);
    await page.goto(`${server.base}/owner/uploads/remove?upload=${id}`);
    await expect(page.getByRole("button", { name: "Remove", exact: true })).toBeVisible();
  } finally {
    hostile?.close();
    server.close();
  }
});

test("a sandboxed frame cannot post the owner's form", async ({ page }) => {
  const { rig, id } = await rigWithUpload();
  const server = await serveOwner(rig);
  let hostile: Awaited<ReturnType<typeof serveHostile>> | undefined;
  try {
    const form = await copiedRemoveForm(page, server.base, id);
    hostile = await serveHostile(`<iframe title="Offer" sandbox="allow-forms" srcdoc="${attr(form)}"></iframe>`);
    await page.goto(hostile.url);
    // Sent by the keyboard, and the request itself is awaited. A pointer click into the frame once sent nothing in a full run
    // (never reproduced, 160 runs under load); a key press does not depend on where the frame is drawn, and a lost send now
    // fails on this wait, not on the count below.
    const sent = page.waitForRequest((request) => request.method() === "POST" && request.url().startsWith(server.base));
    await page.frameLocator("iframe").getByRole("button", { name: "Send" }).press("Enter");
    await sent;
    // The owner page forbids framing, so the frame shows nothing to check: the server's record is what was answered.
    await expect.poll(() => server.posts.length).toBe(1);
    expect(server.posts).toEqual([REFUSED]);
    await page.goto(`${server.base}/owner/uploads/remove?upload=${id}`);
    await expect(page.getByRole("button", { name: "Remove", exact: true })).toBeVisible();
  } finally {
    hostile?.close();
    server.close();
  }
});

test.describe("the Quick changes card", () => {
  for (const [width, columns] of [[390, 1], [1280, 2]] as const) {
    test(`${width} wide: ${columns} column(s), 44px targets, a visible focus ring`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.setContent(renderOwnerHome({ ...base, proposals: [], changes: [], editMode: true, jobs }));
      await expect(page.getByRole("heading", { level: 2, name: "What do you want to do?" })).toBeVisible();
      const tops = async (selector: string): Promise<number> => (await page.locator(selector).first().boundingBox())!.y;
      expect(await tops('.tile[data-tone="lead"]')).toBeLessThan(await tops(".quick-card"));
      expect(await tops(".quick-card")).toBeLessThan(await tops(".tiles.rest"));
      if (width === 390) {
        const full = async (selector: string): Promise<number> => (await page.locator(selector).first().boundingBox())!.width;
        expect(await full('.tile[data-tone="lead"]')).toBe(await full(".quick-card"));
      }
      const links = page.locator(".quick a");
      await expect(links).toHaveCount(jobs.length + 1);
      await expect(links.last()).toHaveText("More things you can do");
      const xs = await links.evaluateAll((nodes) => new Set(nodes.map((n) => Math.round(n.getBoundingClientRect().x))).size);
      expect(xs).toBe(columns);
      for (const link of await links.all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      // The keyboard goes from "Edit this site" straight into the card.
      await page.locator('.tile[data-tone="lead"] a').focus();
      await page.keyboard.press("Tab");
      await expect(links.first()).toBeFocused();
      expect(await links.first().evaluate((node) => getComputedStyle(node).outlineStyle)).toBe("solid");
    });
  }
});
