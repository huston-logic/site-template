import { expect, type Locator, type Page } from "@playwright/test";

// What the owner's and the demo's specs of the site's questions share (Edit mode build 12, PR 7).
export const question = (page: Page): Locator => page.getByRole("region", { name: "A quick question" });
export const answer = (page: Page, name: string): Locator => question(page).getByRole("button", { name, exact: true });
/** The one line under every question. */
export const SMALL = "Nothing goes live until you press Publish.";
export const undoButton = (page: Page): Locator => page.locator('[data-act="nudge-undo"]');

/** Saves a picture when SHOTS names a folder; the suite itself takes none. */
export async function shot(page: Page, name: string): Promise<void> {
  const dir = process.env.SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

/** The line stands clear above the bar, inside the screen, with one-line buttons at least 44 px tall. */
export async function expectLineFits(page: Page): Promise<void> {
  // A new size of the screen reaches the editor with the next frame, which moves the line before anything is painted: measured after that, never between.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const bad = await question(page).evaluate((box) => {
    const out: string[] = [];
    const bar = (box.getRootNode() as ShadowRoot).querySelector(".bar")!.getBoundingClientRect();
    const line = box.getBoundingClientRect();
    if (line.bottom > bar.top + 0.5) out.push("it lies over the bar");
    if (line.height > window.innerHeight / 3 + 0.5) out.push(`${line.height} px is more than a third of the screen`);
    if (line.left < 0 || line.right > window.innerWidth || line.top < 0) out.push("it is cut off");
    for (const part of box.children) if (part.getBoundingClientRect().bottom > line.bottom + 0.5) out.push(`${part.className}: hangs out of the line`);
    for (const node of [box, ...box.querySelectorAll("*")]) if (node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflowX !== "visible" && node.clientWidth > 1) out.push(`${node.className || node.tagName}: scrolls sideways`);
    for (const node of box.querySelectorAll("button")) {
      const range = document.createRange();
      range.selectNodeContents(node);
      const tops = [...range.getClientRects()].map((r) => r.top);
      if (Math.max(...tops) - Math.min(...tops) > 8) out.push(`${node.textContent}: takes two lines`);
      if (node.getBoundingClientRect().height < 43.5) out.push(`${node.textContent}: too small`);
    }
    return out;
  });
  expect(bad).toEqual([]);
}
