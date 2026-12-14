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
    big: { say: "Add a new page about how the business works.", what: "A new page." },
    more: [],
  },
  speaker: "neutral",
  brand: { palette: { ink: "#1c1917", accent: "#1e4fa3", tint: "#e8eefa", line: "#d6d3d1" }, logo: null },
  facts: { planName: "Standard", priceText: "$17 a month", feeOverride: false, free: false, lines: ["Hosting", "100 AI credits a month"], note: "Requests to Huston Logic are quoted one at a time.", both: ["Grant answers within two business days."], fromName: "Grant Huston", fromBusiness: "Huston Logic" },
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
  const fixed = renderGuide({ ...complete, limits: { fixedBrand: true, fixedMenu: true }, on: { ...complete.on, uploads: false, askBox: false } }, opts);
  assert.match(fixed, /Your colors, fonts and logo are part of your site's design/);
  assert.ok(!fixed.includes("Try the look"));
  assert.ok(!fixed.includes("Take or choose a photo"));
  assert.match(fixed, /Photos need uploads/);
  assert.match(fixed, /The ask box is not switched on/);
  assert.match(fixed, /The menu<\/dt>/);
  assert.ok(!renderGuide(complete, opts).includes("The menu</dt>"));
});

const off = { ...complete, on: { ...complete.on, editor: false, editMode: false, askBox: false, uploads: false, signInLink: false } };

test("with the editor off, it says so once at the top and the rest stays readable", () => {
  const html = renderGuide(off, opts);
  assert.equal((html.match(/not switched on/gi) ?? []).length, 1);
  assert.ok(html.indexOf("Editing is not switched on") < html.indexOf('id="glance"'));
  assert.match(html, /Open dawn\.test\/owner\./);
  assert.match(html, /Tap anything on your site/);
  assert.match(html, /Take or choose a photo/);
  assert.ok(!html.includes("Photos need uploads"));
  assert.ok(!html.includes("The ask box</dt>"));
  assert.ok(!renderGuide(complete, opts).includes("Before you start"));
});

test("with signing in on but tapping off, it says so once", () => {
  const html = renderGuide({ ...off, on: { ...off.on, editor: true } }, opts);
  assert.equal((html.match(/not switched on/gi) ?? []).length, 1);
  assert.match(html, /Tapping is not|Changing things by tapping, and the ask box, are not switched on/);
  assert.ok(!html.includes("Choose Edit this site"));
});

test("the guide speaks as the site speaks", () => {
  const we = renderGuide({ ...complete, speaker: "we", on: { ...complete.on, booking: true } }, opts);
  assert.match(we, /Visitors can send us a message from our contact page/);
  assert.match(we, /Visitors can book a time with us\./);
  assert.match(renderGuide({ ...complete, speaker: "I" }, opts), /send me a message from my contact page/);
  assert.match(renderGuide(complete, opts), /send you a message from your contact page/);
});

test("example asks for a feature are shown only when the site has it", () => {
  const html = renderGuide({ ...complete, asks: { ...complete.asks, more: [{ say: "Add a new team member to the Team page.", what: "Adds one person." }] } }, opts);
  assert.match(html, /More that fit your site/);
  assert.match(html, /Add a new team member to the Team page\./);
  assert.ok(!renderGuide(complete, opts).includes("More that fit your site"));
});

test("the credits come from the plan, and a fee override reads as a fee", () => {
  assert.match(renderGuide({ ...complete, credits: 300 }, opts), /300 AI credits a month/);
  assert.match(renderGuide({ ...complete, facts: { ...complete.facts, priceText: "$5 a month", feeOverride: true } }, opts), /Your fee: \$5 a month\./);
  const free = renderGuide({ ...complete, facts: { ...complete.facts, priceText: "No charge", feeOverride: true, free: true } }, opts);
  assert.match(free, /This plan is included at no charge\./);
  assert.ok(!/Your (fee|price)/.test(free));
  assert.ok(!free.includes("$17"));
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
