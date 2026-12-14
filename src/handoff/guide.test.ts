import assert from "node:assert/strict";
import { test } from "node:test";
import { contrast, esc, renderGuide, type GuideData } from "./guide.ts";

export const complete: GuideData = {
  name: "Dawn Bakery",
  url: "https://dawn.test",
  host: "dawn.test",
  pages: [{ path: "/", name: "Home" }, { path: "/about", name: "About" }],
  headline: "Fresh bread, baked at dawn",
  forms: [{ id: "contact", name: "Contact form" }],
  contactPath: "/contact",
  on: { editor: true, editMode: true, askBox: true, uploads: true, booking: false, payments: false, signInLink: true },
  limits: { fixedBrand: false, fixedMenu: false },
  credits: 100,
  asks: {
    small: { say: "Make the home page headline shorter. It says: Fresh bread, baked at dawn", what: "Changes one headline." },
    medium: { say: "Make the About page friendlier.", what: "Rewrites one page." },
    big: { say: "Add online booking, so people can pick a time.", what: "A new feature." },
  },
  brand: { palette: { ink: "#1c1917", accent: "#1e4fa3", tint: "#e8eefa", line: "#d6d3d1" }, logo: null },
  facts: { planName: "Standard", priceText: "$17 a month", feeOverride: false, lines: ["Hosting", "100 AI credits a month"], note: "Requests to Huston Logic are quoted one at a time.", both: ["Grant answers within two business days."], fromName: "Grant Huston", fromBusiness: "Huston Logic" },
  missing: [],
};
const opts = { shots: {}, printScript: true };

test("a complete guide has the nine parts in order and no DRAFT mark", () => {
  const html = renderGuide(complete, opts);
  const order = ["glance", "signing-in", "tapping", "asking", "only-us", "send", "checked", "plan", "card"].map((id) => html.indexOf(`id="${id}"`));
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1]!)));
  assert.ok(!html.includes("DRAFT"));
  assert.ok(!html.includes("Missing before handoff"));
  assert.ok(html.includes("The five things you'll do most"));
});

test("a draft says so on the page and lists what is missing", () => {
  const html = renderGuide({ ...complete, missing: ["Which plan the client is on"] }, opts);
  assert.match(html, /class="draft"/);
  assert.match(html, /Missing before handoff/);
  assert.match(html, /Which plan the client is on/);
});

test("no inline style attribute, no inline script, and one stylesheet", () => {
  const html = renderGuide(complete, opts);
  assert.ok(!/\sstyle=/.test(html));
  assert.ok(!/<script(?![^>]*\ssrc=)/.test(html));
  assert.equal((html.match(/<style>/g) ?? []).length, 1);
  assert.match(html, /<script src="\/owner\/guide\/print.js" defer>/);
  assert.match(html, /<button type="button" id="print" hidden>/);
  const portable = renderGuide(complete, { shots: {}, printScript: false });
  assert.ok(!portable.includes("<script") && !portable.includes('id="print"'));
});

test("every value is escaped", () => {
  const html = renderGuide({ ...complete, name: '<img src=x onerror="a">', headline: "<b>", host: "a&b", asks: { ...complete.asks, small: { say: "<script>x</script>", what: "w" } }, brand: { ...complete.brand, palette: { ...complete.brand.palette, accent: "red;}</style><script>" } } }, opts);
  assert.ok(!html.includes("<img src=x"));
  assert.ok(!html.includes("<script>x"));
  assert.ok(!html.includes("</style><script>"));
  assert.equal(esc(`<>&"'`), "&lt;&gt;&amp;&quot;&#39;");
});

test("what the settings do not allow is not promised", () => {
  const fixed = renderGuide({ ...complete, limits: { fixedBrand: true, fixedMenu: true }, on: { ...complete.on, uploads: false, askBox: false, editMode: false, editor: false } }, opts);
  assert.match(fixed, /Your colors, fonts and logo are part of your site's design/);
  assert.ok(!fixed.includes("Try the look"));
  assert.ok(!fixed.includes("Take or choose a photo"));
  assert.match(fixed, /Photos need uploads/);
  assert.match(fixed, /The ask box is not switched on/);
  assert.match(fixed, /not switched on for your site yet/);
  assert.match(fixed, /The menu<\/dt>/);
  assert.ok(!renderGuide(complete, opts).includes("The menu</dt>"));
});

test("the credits come from the plan, and a fee override reads as a fee", () => {
  assert.match(renderGuide({ ...complete, credits: 300 }, opts), /300 AI credits a month/);
  assert.match(renderGuide({ ...complete, facts: { ...complete.facts, priceText: "No charge", feeOverride: true } }, opts), /Your fee: No charge\./);
});

test("screenshots become figures with alt text only when they exist", () => {
  const html = renderGuide(complete, { shots: { text: "text.jpg" }, printScript: false });
  assert.match(html, /<figure><img src="text.jpg" alt="[^"]+"/);
  assert.equal((html.match(/<figure>/g) ?? []).length, 1);
});

test("contrast is the WCAG ratio, and a pale brand color is not used for text", () => {
  assert.ok(contrast("#000000", "#ffffff") > 20.9);
  const html = renderGuide({ ...complete, brand: { ...complete.brand, palette: { ...complete.brand.palette, accent: "#ffeb99" } } }, opts);
  assert.match(html, /--accent-text:#1c1917/);
});
