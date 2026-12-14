import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { siteConfig } from "../../site.config";
import { fullData } from "../../scripts/owner-note/fixture.mjs";
import { renderNoteEmail, renderNotesList, renderOwnerNote } from "../../scripts/owner-note/render.mjs";

// Same tag set as owner-page.spec.ts.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
const theme = siteConfig.editor.pageColors;

const minimal = { month: "2026-11", plan: "standard", from: { name: "Grant Huston", business: "Huston Logic" }, facts: {}, lists: {}, next: "Nothing needs your attention this month.", suggestions: [], missing: [], skipped: [] };

const states: Record<string, string> = {
  "note, full": renderOwnerNote(fullData(), { theme, back: "/owner/notes" }),
  "note, minimal": renderOwnerNote(minimal, { theme, back: "/owner/notes" }),
  "notes list": renderNotesList(["2026-09", "2026-10", "2026-11"], { theme }),
  "email": renderNoteEmail(fullData(), { theme }),
};

const sizes = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 900 },
];

for (const [state, html] of Object.entries(states)) {
  for (const size of sizes) {
    test(`owner note, ${state}, ${size.name}: no axe violations and no sideways scroll`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.setContent(html);
      const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
      const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      expect(fits).toBe(true);
    });
  }
}
