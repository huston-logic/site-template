import { expect, test } from "@playwright/test";
import { CONTRAST_PAIRS, COLOR_TOKENS } from "../../src/brand/contrast-pairs";
import { DARK_FIXTURE_PALETTE } from "../../src/brand/dark-fixture";
import { darkShowcaseRoute } from "../../src/lib/routes";

// Axe cannot judge text over a gradient or an overlapping element, so on /blocks/dark (every block under the dark fixture
// palette, whose 13 colors are all different) this finds each rendered text color and the color behind it by name, and fails
// on any pair src/brand/contrast-pairs.ts does not check. The pairs it checks are what a client's palette is tested against, so a
// block that uses another one would pass here only by luck of the template's own colors.

const rgb = (hex: string) => `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`;
const NAMES = Object.fromEntries(COLOR_TOKENS.map((token) => [rgb(DARK_FIXTURE_PALETTE[token]), token]));

test(`${darkShowcaseRoute}: every text color sits on a background that the contrast pairs check`, async ({ page }) => {
  await page.goto(darkShowcaseRoute, { waitUntil: "networkidle" });
  const used = await page.evaluate((names: Record<string, string>) => {
    const found: Record<string, string> = {};
    const root = document.querySelector("[data-dark-fixture]");
    if (!root) return found;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode;
      const el = text.parentElement;
      if (!el || !text.textContent?.trim() || el.closest("template,script,style,noscript,[hidden],mark.ph,[disabled],[aria-disabled=true]")) continue;
      if (el.getBoundingClientRect().width === 0) continue;
      const fg = names[getComputedStyle(el).color];
      let bg: string | undefined;
      for (let node: Element | null = el; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        // The link underline (.hl-u) is a gradient drawn behind the text; any other image or translucent fill is not judged here.
        if (style.backgroundImage !== "none" && !node.classList.contains("hl-u")) break;
        if (style.backgroundColor !== "rgba(0, 0, 0, 0)") {
          bg = names[style.backgroundColor];
          break;
        }
      }
      if (fg === undefined || bg === undefined) continue;
      found[`${fg} on ${bg}`] = `${el.tagName.toLowerCase()} "${text.textContent.trim().slice(0, 30)}"`;
    }
    return found;
  }, NAMES);
  const checked = new Set(CONTRAST_PAIRS.map((pair) => `${pair.fg} on ${pair.bg}`));
  const unchecked = Object.entries(used).filter(([pair]) => !checked.has(pair));
  expect(Object.keys(used).length, "the page should show text on several backgrounds").toBeGreaterThan(4);
  expect(unchecked, "These text and background pairs are not in CONTRAST_PAIRS (src/brand/contrast-pairs.ts): add the pair or use one it checks.").toEqual([]);
});
