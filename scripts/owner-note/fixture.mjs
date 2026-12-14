// A full fake month for the owner-note tests (obviously fake numbers and names).
const src = (s) => ({ source: s });
/** @param {Record<string, unknown>} [overrides] */
export function fullData(overrides = {}) {
  return {
    month: "2026-11",
    plan: "plus",
    from: { name: "Pat Example", business: "Example Studio" },
    facts: {
      "changes.passed": { value: 9, ...src("GitHub") },
      "changes.owner": { value: 2, ...src("GitHub") },
      "changes.security": { value: 3, ...src("GitHub") },
      "speed.performance": { value: 97, ...src("Lighthouse") },
      "speed.accessibility": { value: 100, ...src("Lighthouse") },
      "speed.date": { value: "2026-11-27", ...src("Lighthouse") },
      "count.contact": { value: 4, ...src("count") },
      "count.form": { value: 1, ...src("count") },
      "count.booking": { value: 6, ...src("count") },
      "count.order": { value: 2, ...src("count") },
      "credits.used": { value: 12, ...src("ask box") },
      "visits.total": { value: 1240, ...src("GA4") },
      "search.clicks": { value: 210, ...src("GSC") },
      "search.impressions": { value: 9800, ...src("GSC") },
    },
    lists: {
      work: ["Added the spring offer to Home", "Made the menu easier to tap", "Fixed a typo on About", "Sped up the photo gallery", "Added opening hours", "Tidied the footer"].map((text, i) => ({ text, source: `PR ${i}` })),
      sources: [{ name: "google / organic", value: 640, ...src("GA4") }, { name: "(direct) / (none)", value: 310, ...src("GA4") }, { name: "example.com / referral", value: 120, ...src("GA4") }, { name: "x / y", value: 1, ...src("GA4") }],
      queries: [{ name: "example widgets", clicks: 80, impressions: 900, ...src("GSC") }, { name: "widget repair", clicks: 40, impressions: 700, ...src("GSC") }, { name: "widgets near me", clicks: 12, impressions: 3000, ...src("GSC") }, { name: "more", clicks: 1, impressions: 2, ...src("GSC") }],
    },
    next: "Nothing needs your attention this month.",
    suggestions: ["Add two photos of recent jobs to the gallery.", "Write one line about your newest offer for Home."],
    missing: [],
    skipped: [],
    ...overrides,
  };
}

