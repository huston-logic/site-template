import { expect, test, type Page } from "@playwright/test";
import { pageFiles } from "./edit-sheet-support";

// The editor puts the sections of a page in the draft's order and sets the room around each, by the rule the published page is built with
// (src/blocks/rhythm.ts, sent with each section's piece by scripts/finish-build.mjs). So a page nobody changed stands exactly as a visitor
// sees it, on a site with rhythms of its own too. The demo runs the same script as the owner's editor.

type Room = Record<string, string>;
const rooms = (page: Page): Promise<Room> =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll("[data-hl-page] [data-hl-b]")].map((node) => {
        const style = getComputedStyle(node);
        return [`${node.getAttribute("data-hl-b")} ${node.getAttribute("data-block")}`, `${style.paddingTop} ${style.paddingBottom}`];
      }),
    ),
  );

/** Opens the page in the demo, and waits until the sections stand where the editor puts them. */
async function openDemo(page: Page, path: string): Promise<void> {
  const pieces = page.waitForResponse((response) => new URL(response.url()).pathname === "/_try-it/sections.json");
  await page.goto(`${path}?try-it`);
  await expect(page.getByRole("region", { name: "Edit mode demo" })).toBeVisible();
  await (await pieces).finished();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 100))));
}

const paths = Object.entries(pageFiles())
  .filter(([file]) => file.startsWith("src/content/pages/"))
  .map(([, text]) => JSON.parse(text) as { path: string; status: string })
  .filter((file) => file.status === "live")
  .map((file) => file.path);

for (const path of [...paths, "/blocks/sample"]) {
  test(`${path}: the editor leaves the room around every section as the page has it`, async ({ page }) => {
    await page.goto(path);
    const before = await rooms(page);
    expect(Object.keys(before).length).toBeGreaterThan(0);
    await openDemo(page, path);
    expect(await rooms(page)).toEqual(before);
  });
}

test("a rhythm only this site has keeps its own room in the editor", async ({ page }) => {
  const own = { full: "pt-6 pb-2", bottom: "pb-2" };
  let type = "";
  await page.route("**/_try-it/sections.json", async (route) => {
    const response = await route.fetch();
    const file = (await response.json()) as { sections: { type: string; rhythm: string; spacing: { full: string; bottom: string } }[] };
    // The page's own markup is made to match before the editor starts, below.
    const sections = file.sections.map((piece) => (piece.type === type ? { ...piece, rhythm: "own", joinsHero: false, spacing: own } : piece));
    await route.fulfill({ response, json: { ...file, sections } });
  });
  await page.addInitScript((classes) => {
    document.addEventListener("DOMContentLoaded", () => {
      const node = [...document.querySelectorAll("[data-hl-page] [data-hl-b]")].at(-1)!;
      node.className = node.className.replace(/(?:^|\s)(?:md:)?p[tby]-\S+/g, "").trim() + ` ${classes}`;
    });
  }, own.full);
  await page.goto("/blocks/sample");
  type = (await page.locator("[data-hl-page] [data-hl-b]").last().getAttribute("data-block"))!;
  const before = await rooms(page);
  await openDemo(page, "/blocks/sample");
  expect(await rooms(page)).toEqual(before);
});
