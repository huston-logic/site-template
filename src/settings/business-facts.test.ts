import assert from "node:assert/strict";
import { test } from "node:test";
import type { Context } from "../blocks/validate.ts";
import { aiFacts, aiVoice, FACTS_MAX_CHARS } from "../edit-mode/ai-context.ts";
import { checkAddress, checkHours, checkSocial, formatHours, looksLikeEmail, looksLikePhone, type Hours } from "./business-facts.ts";
import { validateBusiness } from "./business.ts";
import { VOICE_FIELDS, VOICE_KEYS, VOICE_LABELS, validateVoice } from "./voice.ts";
import seedVoice from "../content/voice.json" with { type: "json" };

const ctx: Context = { repo: { imageExists: () => true, fileExists: () => true }, pages: null };
const open = { opens: "09:00", closes: "17:00" };
const week: Hours = { monday: open, tuesday: open, wednesday: open, thursday: open, friday: open, saturday: "closed", sunday: "closed" };

test("hours: no hours at all is fine; a good week is fine", () => {
  assert.equal(checkHours(null), null);
  assert.equal(checkHours(week), null);
});

test("hours: a missing day, a bad time, a close before the open are refused in plain words", () => {
  const short: Record<string, unknown> = { ...week };
  delete short.sunday;
  assert.match(checkHours(short) ?? "", /Sunday is missing/);
  assert.match(checkHours({ ...week, monday: { opens: "9am", closes: "17:00" } }) ?? "", /Monday needs real times/);
  assert.match(checkHours({ ...week, monday: { opens: "25:00", closes: "26:00" } }) ?? "", /Monday needs real times/);
  assert.equal(checkHours({ ...week, saturday: { opens: "10:00", closes: "09:00" } }), "Saturday closes at or before it opens. Pick a later closing time.");
  assert.match(checkHours({ ...week, saturday: { opens: "10:00", closes: "10:00" } }) ?? "", /Saturday closes at or before/);
  assert.match(checkHours({ ...week, funday: "closed" }) ?? "", /not a day/);
  assert.match(checkHours("open all week") ?? "", /seven days/);
  assert.match(checkHours({ ...week, monday: "open" }) ?? "", /Monday must be closed or have/);
});

test("social: a good list, wrong host, a repeated network, http and too many are refused", () => {
  assert.equal(checkSocial([]), null);
  assert.equal(checkSocial([{ network: "instagram", url: "https://www.instagram.com/shop" }, { network: "x", url: "https://twitter.com/shop" }]), null);
  assert.match(checkSocial([{ network: "instagram", url: "https://www.facebook.com/shop" }]) ?? "", /not a Instagram address/);
  assert.match(checkSocial([{ network: "instagram", url: "https://instagram.com/a" }, { network: "instagram", url: "https://instagram.com/b" }]) ?? "", /Instagram is there twice/);
  assert.match(checkSocial([{ network: "instagram", url: "http://instagram.com/a" }]) ?? "", /must start with https:\/\//);
  assert.match(checkSocial([{ network: "myspace", url: "https://myspace.com/a" }]) ?? "", /not a network/);
  const nine = Array.from({ length: 9 }, () => ({ network: "x", url: "https://x.com/a" }));
  assert.match(checkSocial(nine) ?? "", /at most 8/);
  assert.match(checkSocial("https://x.com/a") ?? "", /must be a list/);
});

test("address: up to four lines of at most 80, no line breaks", () => {
  assert.equal(checkAddress([]), null);
  assert.equal(checkAddress(["1 Main Street", "Springfield", "IL 62701", "USA"]), null);
  assert.match(checkAddress(["a", "b", "c", "d", "e"]) ?? "", /at most 4/);
  assert.match(checkAddress(["x".repeat(81)]) ?? "", /too long/);
  assert.match(checkAddress(["one\ntwo"]) ?? "", /one line/);
  assert.match(checkAddress([3]) ?? "", /must be text/);
});

test("business.json accepts a service area up to 120 characters and refuses more", () => {
  const file = { name: "Ridgeline", phone: "555 0142", email: "", address: [], hours: null, social: [], serviceArea: "Greater Springfield and the river towns" };
  assert.deepEqual(validateBusiness(file, ctx), []);
  assert.ok(validateBusiness({ ...file, serviceArea: "x".repeat(121) }, ctx).some((m) => /"serviceArea" is 121/.test(m)));
});

test("formatHours is unchanged by the move", () => {
  assert.deepEqual(formatHours(week), [{ days: "Monday to Friday", time: "9 am to 5 pm" }, { days: "Saturday and Sunday", time: "closed" }]);
  assert.deepEqual(formatHours(null), []);
});

const SEED = { tone: "", speaks: "Short.", use: "", avoid: "unlock", example: "" };

test("voice: the seed passes, every cap is enforced, an unknown key and < or > are refused", () => {
  assert.deepEqual(validateVoice(seedVoice, ctx), []);
  assert.deepEqual(validateVoice({}, ctx), []);
  for (const key of VOICE_KEYS) {
    const max = (VOICE_FIELDS[key] as { max: number }).max;
    assert.deepEqual(validateVoice({ ...SEED, [key]: "x".repeat(max) }, ctx), [], key);
    assert.ok(validateVoice({ ...SEED, [key]: "x".repeat(max + 1) }, ctx).length > 0, `${key} over its cap`);
  }
  assert.ok(validateVoice({ ...SEED, mood: "calm" }, ctx).some((m) => /"mood" is not a voice field/.test(m)));
  assert.ok(validateVoice({ ...SEED, tone: "calm <b>" }, ctx).some((m) => m.includes(VOICE_LABELS.tone) && /< or >/.test(m)));
  assert.ok(validateVoice({ ...SEED, use: "a > b" }, ctx).length > 0);
  assert.ok(validateVoice({ ...SEED, use: "[[words]]" }, ctx).length > 0);
  assert.ok(validateVoice([], ctx).length > 0);
});

test("aiVoice keeps the non-empty fields, trimmed and capped; none gives null", () => {
  assert.equal(aiVoice(null), null);
  assert.equal(aiVoice({ tone: "  ", speaks: "" }), null);
  assert.deepEqual(aiVoice({ tone: " calm, direct ", avoid: "x".repeat(500), junk: "no", use: 3 }), { tone: "calm, direct", avoid: "x".repeat(200) });
});

test("aiVoice leaves out a value holding a [[placeholder]]", () => {
  assert.deepEqual(aiVoice({ tone: "[[three words]]", use: "plain" }), { use: "plain" });
});

test("validateVoice refuses a line break, like the draft route", () => {
  assert.ok(validateVoice({ ...seedVoice, tone: "calm\nwarm" }, ctx).some((m) => /one line/.test(m)));
});

test("validateBusiness judges social hosts and hours with the shared rules", () => {
  const base = { name: "A", phone: "", email: "", address: [], hours: week, social: [] };
  assert.ok(validateBusiness({ ...base, social: [{ network: "instagram", url: "http://instagram.com/a" }] }, ctx).some((m) => /must start with https/.test(m)));
  assert.ok(validateBusiness({ ...base, hours: { ...week, saturday: { opens: "10:00", closes: "09:00" } } }, ctx).some((m) => /Saturday closes at or before it opens/.test(m)));
});

test("aiFacts: the site's own words, no links, nothing empty or placeholder, at most 1200 characters", () => {
  assert.equal(aiFacts(null), null);
  assert.equal(aiFacts({ name: "[[Business name]]", phone: "", email: "", address: [], hours: null, social: [] }), null);
  const facts = aiFacts({
    name: " Ridgeline ",
    phone: "555 0142",
    email: "[[Email]]",
    address: ["12 Main Street", "", "Springfield"],
    serviceArea: "Greater Springfield",
    hours: week,
    hoursNote: "Closed on holidays.",
    social: [{ network: "instagram", url: "https://instagram.com/secret-handle" }, { network: "x", url: "https://x.com/y" }],
  });
  assert.deepEqual(facts, {
    name: "Ridgeline",
    phone: "555 0142",
    address: ["12 Main Street", "Springfield"],
    serviceArea: "Greater Springfield",
    hours: ["Monday to Friday: 9 am to 5 pm", "Saturday and Sunday: closed"],
    hoursNote: "Closed on holidays.",
    social: ["Instagram", "X"],
  });
  assert.ok(!JSON.stringify(facts).includes("secret-handle"));
  const huge = aiFacts({ name: "n".repeat(80), phone: "5".repeat(20), email: "e".repeat(120), address: ["a".repeat(80), "b".repeat(80), "c".repeat(80), "d".repeat(80)], serviceArea: "s".repeat(120), hours: week, hoursNote: "h".repeat(120), social: [{ network: "instagram", url: "https://instagram.com/a" }] });
  assert.ok(huge !== null && JSON.stringify(huge).length <= FACTS_MAX_CHARS);
});

test("a phone number: 7 to 15 digits once spaces, dashes, dots, brackets and a leading + are gone", () => {
  for (const good of ["555 0142", "+1 (555) 014-2000", "555.014.2000", "01234567", "+44 20 7946 0958", "1234567", "123456789012345", " 555\u2013014\u20132000 "]) assert.equal(looksLikePhone(good), true, good);
  for (const bad of ["", "555", "123456", "1234567890123456", "call us", "555 0142 ext 2", "555+0142123", "++1 555 0142 000", "me@example.com"]) assert.equal(looksLikePhone(bad), false, bad);
});

test("an email address: one address with a name, an @ and a dotted domain", () => {
  for (const good of ["hello@example.com", "a.b+c@shop.co.uk", " hello@example.com "]) assert.equal(looksLikeEmail(good), true, good);
  for (const bad of ["", "hello", "hello@", "@example.com", "hello@example", "two words@example.com", "a@b.com, c@d.com", "hello@example.com."]) assert.equal(looksLikeEmail(bad), false, bad);
});
