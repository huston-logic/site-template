import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { siteConfig } from "../../site.config";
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

const states: Record<string, string> = {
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

/**
 * A real HTTP server in front of the rig. A Playwright route never sees Sec-Fetch-Site (the browser adds it after interception), so
 * only a real server shows what a browser sends. The browser's Origin and Sec-Fetch-Site go to the Worker unchanged, except that
 * this server's own origin stands for the rig's site.
 */
async function serveOwner(rig: OwnerRig): Promise<{ base: string; posts: { origin?: string; site?: string }[]; close(): void }> {
  const token = await (await rigs()).accessToken();
  const posts: { origin?: string; site?: string }[] = [];
  let base = "";
  const server = createServer((req, res) => {
    void (async () => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const headers = new Headers();
      for (const name of ["content-type", "accept", "origin", "sec-fetch-site"]) {
        const value = req.headers[name];
        if (typeof value === "string") headers.set(name, name === "origin" && value === base ? RIG_SITE : value);
      }
      headers.set("cf-access-jwt-assertion", token);
      const method = req.method ?? "GET";
      if (method === "POST") posts.push({ origin: req.headers.origin, site: req.headers["sec-fetch-site"] as string | undefined });
      const response = await rig.handle(new globalThis.Request(`${RIG_SITE}${req.url}`, { method, headers, ...(method === "POST" ? { body: new Uint8Array(Buffer.concat(chunks)) } : {}) }));
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    })();
  });
  await new Promise<void>((done) => server.listen(0, "localhost", done));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
  return { base, posts, close: () => (server.closeAllConnections(), void server.close()) };
}

test("a plain form on the owner page is accepted with the headers a real browser sends", async ({ page }) => {
  const rig = await makeRig(pageFiles());
  const form = new FormData();
  form.append("file", new File([JPEG], "Shop front.jpg", { type: "image/jpeg" }));
  const added = await rig.handle(
    new globalThis.Request(`${RIG_SITE}/owner/uploads`, { method: "POST", headers: { origin: RIG_SITE, accept: "application/json", "cf-access-jwt-assertion": await (await rigs()).accessToken() }, body: form }),
  );
  const { upload } = (await added.json()) as { upload: { id: string } };
  const server = await serveOwner(rig);
  try {
    await page.goto(`${server.base}/owner/uploads/remove?upload=${upload.id}`);
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Removed");
    // What the browser sent for a plain form post from a no-referrer page.
    expect(server.posts).toEqual([{ origin: "null", site: "same-origin" }]);
  } finally {
    server.close();
  }
});
