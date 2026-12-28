import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { checkPlaceholders, FEATURE_CONTENT, placeholdersIn } from "./check-placeholders.mjs";

const realRoot = fileURLToPath(new URL("..", import.meta.url));

// A complete config with obviously fake values, no placeholders and every feature off.
function fakeConfig(overrides = {}) {
  return {
    business: { name: "Acme", tagline: "A tagline", oneLiner: "One line" },
    owner: { name: "Ada Fake", givenName: "Ada", familyName: "Fake", role: "Owner", regionLine: "Nowhere" },
    domain: { url: "https://acme.test", workerName: "acme", previewHostSuffix: ".acme.test" },
    contact: {
      siteEmail: "hi@acme.test", fromName: "Acme", replyFromName: "Ada", schedulerUrl: "https://cal.acme.test/ada",
      bookingFallbackPath: "/contact#book", turnstileSiteKey: "0x4AAAA", sheetWriter: "apps-script",
      sheetTabs: { production: "Contacts", preview: "Contacts preview" },
      rateLimitIds: { production: 2001, preview: 2002 }, destination: "sheet",
    },
    booking: null,
    payments: null,
    ...overrides,
  };
}

const FAKE_BOOKING = { calendarId: "cal", busyCalendarIds: [], previewCalendarId: "prev" };
const FAKE_PAYMENTS = { provider: "stripe", currency: "usd" };

function fakeRoot(files) {
  const root = mkdtempSync(join(tmpdir(), "check-placeholders-"));
  mkdirSync(join(root, "src", "content"), { recursive: true });
  mkdirSync(join(root, "src", "app"), { recursive: true });
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  }
  return root;
}

test("JSON: a number-like array of strings is not a placeholder", () => {
  assert.deepEqual(placeholdersIn('{\n  "hours": [["09:00", "17:00"]]\n}', "a.json"), []);
});

test("JSON: a placeholder in a string value counts, on its own line", () => {
  assert.deepEqual(placeholdersIn('{\n  "a": 1,\n  "policy": "[[Booking policy]]"\n}', "a.json"), [{ line: 3, placeholder: "Booking policy" }]);
});

test("JSON: a placeholder in a key counts, and an escaped quote does not end the string", () => {
  const text = '{\n  "[[Key name]]": 1,\n  "b": "say \\"hi\\" [[After quote]]"\n}';
  assert.deepEqual(placeholdersIn(text, "a.json"), [
    { line: 2, placeholder: "Key name" },
    { line: 3, placeholder: "After quote" },
  ]);
});

test("TS: array literals and index expressions are code, not placeholders", () => {
  assert.deepEqual(placeholdersIn("const x = [[1, 2]];\nconst y = x[[0][0]];\n", "a.ts"), []);
});

test("TS: strings, templates and comments count, with the right line numbers", () => {
  const text = [
    "// note [[In line comment]]",
    'const a = "[[In string]]";',
    "const b = `[[In template]]`;",
    "const c = `head [[Head]] ${a} tail [[Tail]]`;",
    "/* block",
    "   [[In block comment]] */",
    "const d = [[1, 2]];",
    "// [[At end of file]]",
  ].join("\n");
  assert.deepEqual(placeholdersIn(text, "a.ts").map((m) => [m.line, m.placeholder]), [
    [1, "In line comment"],
    [2, "In string"],
    [3, "In template"],
    [4, "Head"],
    [4, "Tail"],
    [6, "In block comment"],
    [8, "At end of file"],
  ]);
});

test("TS and TSX: a comment before a closing bracket, in an empty block or in JSX braces still counts", () => {
  const ts = [
    "export const list = [",
    '  "one",',
    "  // [[Before the bracket]]",
    "];",
    "export function f() {",
    "  /* [[In an empty body]] */",
    "}",
    "f(",
    "  // [[Before the paren]]",
    ");",
  ].join("\n");
  assert.deepEqual(placeholdersIn(ts, "a.ts").map((m) => [m.line, m.placeholder]), [
    [3, "Before the bracket"],
    [6, "In an empty body"],
    [9, "Before the paren"],
  ]);
  const tsx = ["export const X = () => (", "  <p>", "    {/* [[In a JSX comment]] */}", "  </p>", ");"].join("\n");
  assert.deepEqual(placeholdersIn(tsx, "a.tsx").map((m) => [m.line, m.placeholder]), [[3, "In a JSX comment"]]);
});

test("TSX: JSX text, attribute strings and comments count; code does not", () => {
  const text = ["export const X = () => (", "  <p title=\"[[In attr]]\">", "    [[In JSX text]]", "    {[[1, 2].length]}", "  </p>", ");"].join("\n");
  assert.deepEqual(placeholdersIn(text, "a.tsx").map((m) => [m.line, m.placeholder]), [
    [2, "In attr"],
    [3, "In JSX text"],
  ]);
});

test("MD: every match counts", () => {
  assert.deepEqual(placeholdersIn("# Title\n\nText [[One]] and [[Two]].\n", "a.md"), [
    { line: 3, placeholder: "One" },
    { line: 3, placeholder: "Two" },
  ]);
});

const FEATURE_FILES = {
  "src/content/booking.json": '{"policy": "[[Booking policy]]", "hours": [["09:00", "17:00"]], "x": "[[Second]]"}',
  "src/content/gift-cards.json": '{"title": "[[Gift title]]"}',
  "src/content/stuck-payment-email.ts": 'export const stuckPaymentEmail = "[[Stuck copy]]";\n',
};

test("features off: their files are skipped and reported with reason and count", () => {
  const root = fakeRoot(FEATURE_FILES);
  const { problems, skipped } = checkPlaceholders({ root, config: fakeConfig() });
  assert.deepEqual(problems, []);
  const byFile = Object.fromEntries(skipped.map((s) => [s.file, s]));
  assert.equal(byFile["src/content/booking.json"].count, 2);
  assert.equal(byFile["src/content/booking.json"].feature, "booking");
  assert.match(byFile["src/content/booking.json"].reason, /booking is null/);
  assert.equal(byFile["src/content/gift-cards.json"].count, 1);
  assert.equal(byFile["src/content/stuck-payment-email.ts"].count, 1);
});

test("features on: the same placeholders are problems", () => {
  const root = fakeRoot(FEATURE_FILES);
  const { problems, skipped } = checkPlaceholders({ root, config: fakeConfig({ booking: FAKE_BOOKING, payments: FAKE_PAYMENTS }) });
  assert.deepEqual(skipped, []);
  assert.deepEqual(problems, [
    "src/content/booking.json:1  [[Booking policy]]",
    "src/content/booking.json:1  [[Second]]",
    "src/content/gift-cards.json:1  [[Gift title]]",
    "src/content/stuck-payment-email.ts:1  [[Stuck copy]]",
  ]);
});

test("booking on, payments off: the booking file and the stuck-payment email are checked, gift cards are skipped", () => {
  const root = fakeRoot(FEATURE_FILES);
  const { problems, skipped } = checkPlaceholders({ root, config: fakeConfig({ booking: FAKE_BOOKING }) });
  assert.ok(problems.some((p) => p.startsWith("src/content/booking.json:")));
  assert.ok(problems.some((p) => p.startsWith("src/content/stuck-payment-email.ts:")));
  assert.deepEqual(skipped.map((s) => s.file), ["src/content/gift-cards.json"]);
});

test("pages, other forms and src/app are checked even with every feature off", () => {
  const root = fakeRoot({
    "src/content/pages/home.json": '{\n  "title": "[[Home title]]"\n}',
    "src/content/forms/contact.json": '{"label": "[[Contact label]]"}',
    "src/app/page.tsx": "export default function P() {\n  return <p>[[App copy]]</p>;\n}\n",
  });
  const { problems } = checkPlaceholders({ root, config: fakeConfig() });
  assert.deepEqual(problems.sort(), [
    "src/app/page.tsx:2  [[App copy]]",
    "src/content/forms/contact.json:1  [[Contact label]]",
    "src/content/pages/home.json:2  [[Home title]]",
  ]);
});

test("the site.config checks still fire", () => {
  const root = fakeRoot({});
  const config = fakeConfig({
    business: { name: "[[Business name]]", tagline: "t", oneLiner: "o" },
    domain: { url: "https://example.com", workerName: "w", previewHostSuffix: ".x" },
  });
  config.contact.siteEmail = null;
  config.contact.sheetWriter = "other";
  const { problems } = checkPlaceholders({ root, config });
  assert.ok(problems.includes("site.config.ts  business.name still has the placeholder [[Business name]]"));
  assert.ok(problems.includes("site.config.ts  contact.siteEmail is still null (provider/value not chosen)"));
  assert.ok(problems.includes("site.config.ts  domain.url is still the example.com stand-in"));
  assert.ok(problems.some((p) => p.includes("contact.sheetWriter must be")));
});

test("a complete config with clean files has no problems", () => {
  const root = fakeRoot({ "src/content/pages/home.json": '{"hours": [["09:00", "17:00"]], "title": "Welcome"}' });
  assert.deepEqual(checkPlaceholders({ root, config: fakeConfig() }), { problems: [], skipped: [] });
});

test("every path in FEATURE_CONTENT exists in the real repo", () => {
  for (const entry of FEATURE_CONTENT) {
    for (const file of entry.files) assert.ok(existsSync(join(realRoot, file)), `${file} is listed for ${entry.feature} but does not exist`);
  }
});

test("a test file is never scanned: it is code that ships nowhere, and its fixtures may hold double brackets", () => {
  const root = fakeRoot({
    "src/content/pins.test.ts": `look('for (const [a, b] of [["x", "src/content/notice.json"]]) read(b);'); // [[note]]`,
    "src/app/page.test.tsx": "export const El = () => <p>[[JSX words]]</p>;",
    "src/content/testing.ts": 'export const title = "[[Real copy]]";',
  });
  assert.deepEqual(checkPlaceholders({ root, config: fakeConfig() }).problems, ["src/content/testing.ts:1  [[Real copy]]"]);
});
