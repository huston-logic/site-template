import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { renderGuide, type GuideData } from "../../src/handoff/guide";

// The handoff guide (docs/superpowers/specs/2026-12-13-owner-home-guide-and-note-design.md, B4), rendered by the pure renderer, as
// owner-page.spec.ts does for the owner pages. Same tag set as site.a11y.spec.ts.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

const complete: GuideData = {
  name: "Dawn Bakery with a very long name that keeps going and going without any breaks at all",
  url: "https://dawn.example.test",
  host: "dawn.example.test",
  pages: [{ path: "/", name: "Home" }, { path: "/about", name: "About" }],
  headline: "Fresh bread, baked at dawn",
  forms: [{ id: "contact", name: "Contact form" }, { id: "events", name: "Event sign-up" }],
  contactPath: "/contact",
  on: { editor: true, editMode: true, askBox: true, uploads: true, booking: true, payments: false, signInLink: true },
  limits: { fixedBrand: false, fixedMenu: false },
  credits: 100,
  asks: {
    small: { say: "Make the home page headline shorter. It says: Fresh bread, baked at dawn", what: "Changes one headline." },
    medium: { say: "Make the About page friendlier.", what: "Rewrites one page." },
    big: { say: "Sell gift cards on the site.", what: "A new feature." },
    more: [{ say: "Add a new event to the Events page.", what: "Adds one event." }],
  },
  speaker: "neutral",
  brand: { palette: { ink: "#1c1917", accent: "#1e4fa3", tint: "#e8eefa", line: "#d6d3d1" }, logo: null },
  facts: { planName: "Standard", priceText: "$17 a month", feeOverride: false, free: false, lines: ["Hosting", "100 AI credits a month"], note: "Requests to Huston Logic are quoted one at a time.", both: ["Grant answers within two business days."], fromName: "Grant Huston", fromBusiness: "Huston Logic" },
  missing: [],
};
// A 1 by 1 picture stands in for each screenshot.
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const shots = Object.fromEntries(["text", "photo", "button", "section", "switch-page", "style", "business", "files", "undo", "publish"].map((name) => [name, PIXEL]));

const states: Record<string, string> = {
  complete: renderGuide(complete, { shots, printScript: true }),
  draft: renderGuide({ ...complete, missing: ["Which plan the client is on", "The home page headline"] }, { shots: {}, printScript: false }),
  "everything off": renderGuide({ ...complete, on: { editor: false, editMode: false, askBox: false, uploads: false, booking: false, payments: false, signInLink: false }, limits: { fixedBrand: true, fixedMenu: true }, credits: null, brand: { ...complete.brand, palette: { ...complete.brand.palette, accent: "#ffeb99" } } }, { shots: {}, printScript: false }),
};

const sizes = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 900 },
];

for (const [state, html] of Object.entries(states)) {
  for (const size of sizes) {
    test(`handoff guide, ${state}, ${size.name}: no axe violations and no sideways scroll`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.setContent(html);
      const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
      const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      expect(fits).toBe(true);
    });
  }
}
