import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CONTRAST_PAIRS, COLOR_TOKENS } from "../../src/brand/contrast-pairs";
import { DARK_FIXTURE_PALETTE, darkFixtureVariables } from "../../src/brand/dark-fixture";
import { darkShowcaseRoute, rowsShowcaseRoute } from "../../src/lib/routes";

// Axe cannot judge text over a gradient or an overlapping element, so on /blocks/dark (every block under the dark fixture
// palette, whose 13 colors are all different) this finds each rendered text color and the color behind it by name, and fails
// on any pair src/brand/contrast-pairs.ts does not check. The pairs it checks are what a client's palette is tested against, so a
// block that uses another one would pass here only by luck of the template's own colors.

const rgb = (hex: string) => `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`;
const NAMES = Object.fromEntries(COLOR_TOKENS.map((token) => [rgb(DARK_FIXTURE_PALETTE[token]), token]));

/** Every text and background pair the page inside the dark wrapper draws must be one the contrast pairs check. */
async function expectCheckedPairs(page: Page): Promise<void> {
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
}

test(`${darkShowcaseRoute}: every text color sits on a background that the contrast pairs check`, async ({ page }) => {
  await page.goto(darkShowcaseRoute, { waitUntil: "networkidle" });
  await expectCheckedPairs(page);
});

// The button rows and the marks in words are on a showcase page of their own, built once, in the site's palette. Here it gets the
// wrapper /blocks/dark has, so a row or a mark is judged on a dark brand too.
test(`${rowsShowcaseRoute} in the dark palette: the same, and no accessibility violations`, async ({ page }) => {
  await page.goto(rowsShowcaseRoute, { waitUntil: "networkidle" });
  await page.locator("main").evaluate((main, variables) => {
    const root = main as HTMLElement;
    root.dataset.darkFixture = "";
    for (const [name, value] of Object.entries(variables)) root.style.setProperty(name, value);
    root.style.background = "var(--hl-silver)";
    root.style.color = "var(--hl-ink)";
  }, darkFixtureVariables());
  await expectCheckedPairs(page);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
});
