import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { classify, gatherGithub, gatherGoogle, gatherKv, gatherLighthouse, isUpkeep, median, ownerNoteLine, plainWords } from "./owner-note/sources.mjs";

const json = (value) => ({ code: 0, stdout: Buffer.from(JSON.stringify(value)), stderr: "" });
const fail = (stderr = "boom") => ({ code: 1, stdout: Buffer.alloc(0), stderr });
const pull = (number, title, login, ref, mergedAt, body = "") => ({ number, title, body, user: { login }, head: { ref }, merged_at: mergedAt, updated_at: mergedAt ?? "2026-11-02T00:00:00Z" });

test("plain words: an Owner note line wins, else the title without its prefix and number", () => {
  assert.equal(plainWords({ title: "feat(hero): add a spring offer (#12)", body: "" }), "Add a spring offer");
  assert.equal(plainWords({ title: "fix: x", body: "Details\nOwner note: Made the menu easier to tap\nMore" }), "Made the menu easier to tap");
  assert.equal(plainWords({ title: "", body: "" }), "A change to your site");
});

test("the Owner note line is one safe line: no markdown, links or HTML, capped, and a blank next line is not borrowed", () => {
  assert.equal(ownerNoteLine("x"), null);
  assert.equal(ownerNoteLine("Owner note: Your **menu** now has a [Services](https://x.test/a) link, see `nav`.\r\nMore"), "Your menu now has a Services link, see nav.");
  assert.equal(ownerNoteLine("Owner note:\nThis is the next line"), "", "a blank note does not take the next line");
  assert.equal(ownerNoteLine("Owner note: <!-- one line -->"), "");
  assert.equal(ownerNoteLine("- Owner note: Faster photos"), "Faster photos");
  const long = ownerNoteLine(`Owner note: ${"word ".repeat(80)}`);
  assert.ok(long && long.length <= 160 && long.endsWith("\u2026"), long ?? "");
  for (const none of ["none", "None.", "n/a", "upkeep", "-"]) assert.equal(ownerNoteLine(`Owner note: ${none}`), "");
});

test("a note that says none falls back to the title and counts as upkeep; a note with words never does", () => {
  const upkeep = { title: "feat(x): add a thing (#3)", body: "Owner note: none" };
  assert.equal(plainWords(upkeep), "Add a thing");
  assert.equal(isUpkeep(upkeep), true);
  assert.equal(isUpkeep({ title: "docs: guide", body: "Owner note: Your guide has a new page." }), false);
  assert.equal(plainWords({ title: "docs: guide", body: "Owner note: Your guide has a new page." }), "Your guide has a new page.");
  assert.equal(isUpkeep({ title: "feat: a page", body: "" }), false);
});

test("every listed pull request goes through plainWords and isUpkeep", async () => {
  const day = "2026-11-10T00:00:00Z";
  const run = async () => json([pull(5, "chore: bump", "grant", "chore/x", day, "Owner note: none"), pull(6, "feat: x", "grant", "feat/x", day, "Owner note: Your **home page** has a new offer\n")]);
  const out = await gatherGithub({ repo: "o/r", month: "2026-11", run });
  assert.deepEqual(out.lists.work.map((w) => [w.text, w.upkeep === true]), [["Bump", true], ["Your home page has a new offer", false]]);
});

test("classify: Dependabot is security, the editor is the owner, the rest is Huston Logic's", () => {
  assert.equal(classify(pull(1, "t", "dependabot[bot]", "dependabot/npm/x", "2026-11-03T00:00:00Z")), "security");
  assert.equal(classify(pull(2, "t", "site-editor[bot]", "x", "2026-11-03T00:00:00Z")), "owner");
  assert.equal(classify(pull(3, "t", "someone", "change/owner-abc", "2026-11-03T00:00:00Z")), "owner");
  assert.equal(classify(pull(4, "t", "grant", "feat/x", "2026-11-03T00:00:00Z")), "work");
});

test("GitHub: counts only pulls merged in the month, with their kinds", async () => {
  const pulls = [
    pull(10, "feat: add offer", "grant", "feat/o", "2026-11-20T10:00:00Z"),
    pull(9, "chore(deps): bump x", "dependabot[bot]", "dependabot/x", "2026-11-10T10:00:00Z"),
    pull(8, "owner edit", "site-editor[bot]", "change/owner-1", "2026-11-05T10:00:00Z"),
    pull(7, "closed unmerged", "grant", "feat/z", null),
    pull(6, "october work", "grant", "feat/y", "2026-10-30T10:00:00Z"),
  ];
  const calls = [];
  const run = async (cmd, args) => {
    calls.push([cmd, ...args]);
    return json(pulls);
  };
  const r = await gatherGithub({ repo: "example/site", month: "2026-11", run });
  assert.deepEqual([r.facts["changes.passed"].value, r.facts["changes.owner"].value, r.facts["changes.security"].value], [3, 1, 1]);
  assert.deepEqual(r.lists.work.map((w) => w.text), ["Add offer"]);
  assert.match(r.facts["changes.passed"].source, /November 2026/);
  assert.equal(calls[0][0], "gh");
  assert.deepEqual(r.missing, []);
});

test("GitHub: no gh is a not connected section, not a crash", async () => {
  const r = await gatherGithub({ repo: "example/site", month: "2026-11", run: async () => fail() });
  assert.equal(r.missing.length, 1);
  assert.match(r.missing[0].step, /GitHub CLI/);
  assert.deepEqual(r.facts, {});
});

test("median", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(median([]), null);
});

function lighthouseWorld({ unzipCode = 0, scores = [[0.9, 1], [1, 1], [0.95, 0.98]] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "note-test-"));
  const fs = {
    mkdtemp: () => dir,
    write: writeFileSync,
    read: (p, enc) => (p.endsWith("manifest.json") ? "{}" : lhrByPath[p]),
    list: () => Object.keys(lhrByPath),
  };
  const lhrByPath = {};
  scores.forEach(([perf, a11y], i) => (lhrByPath[join(dir, "reports", `lhr-${i}.json`)] = JSON.stringify({ categories: { performance: { score: perf }, accessibility: { score: a11y } } })));
  lhrByPath[join(dir, "reports", "manifest.json")] = "{}";
  const run = async (cmd, args) => {
    if (cmd === "unzip") return unzipCode === 0 ? { code: 0, stdout: Buffer.alloc(0), stderr: "" } : fail();
    const path = args[1];
    if (path.includes("/workflows/ci.yml/runs")) return json({ workflow_runs: [{ id: 5, created_at: "2026-11-27T10:00:00Z" }] });
    if (path.endsWith("/runs/5/artifacts")) return json({ artifacts: [{ id: 77, name: "lighthouse-reports", expired: false }] });
    if (path.endsWith("/artifacts/77/zip")) return { code: 0, stdout: Buffer.from("zipbytes"), stderr: "" };
    return fail();
  };
  return { run, fs };
}

test("Lighthouse: the median score of the run's reports, rounded to whole numbers, with the run's date", async () => {
  const { run, fs } = lighthouseWorld();
  const r = await gatherLighthouse({ repo: "example/site", month: "2026-11", run, fs });
  assert.equal(r.facts["speed.performance"].value, 95);
  assert.equal(r.facts["speed.accessibility"].value, 100);
  assert.equal(r.facts["speed.date"].value, "2026-11-27");
});

test("Lighthouse: no kept report, or no unzip, is a not connected section", async () => {
  const none = await gatherLighthouse({ repo: "example/site", month: "2026-11", run: async (_c, args) => (args[1].includes("/runs?") || args[1].includes("/runs") ? json({ workflow_runs: [] }) : fail()) });
  assert.equal(none.missing.length, 1);
  const { run, fs } = lighthouseWorld({ unzipCode: 1 });
  const noUnzip = await gatherLighthouse({ repo: "example/site", month: "2026-11", run, fs });
  assert.match(noUnzip.missing[0].step, /unzip/);
});

const siteConfig = { editor: { enabled: true, editMode: { ai: { enabled: true } } }, booking: null, payments: null };

test("counts: without --kv the section is not connected, with a plain reason", async () => {
  const r = await gatherKv({ month: "2026-11", kv: false, run: async () => fail(), siteConfig });
  assert.match(r.missing[0].step, /Cloudflare login/);
  const off = await gatherKv({ month: "2026-11", kv: true, run: async () => fail(), siteConfig: { editor: { enabled: false } } });
  assert.match(off.missing[0].step, /keeps no count/);
});

test("counts: reads each key through the runner, a missing key is zero, a failure is not connected", async () => {
  const store = { "count:contact:2026-11": "4", "count:form:2026-11": "1", 'askmonth:2026-11': '{"asks":12}', 'askuse:2026-11': '{"refunded":2}' };
  const keys = [];
  const run = async (_cmd, args) => {
    const key = args.at(-1);
    keys.push(key);
    return key in store ? { code: 0, stdout: Buffer.from(store[key]), stderr: "" } : fail("Value not found");
  };
  const r = await gatherKv({ month: "2026-11", kv: true, run, siteConfig });
  assert.equal(r.facts["count.contact"].value, 4);
  assert.equal(r.facts["count.form"].value, 1);
  assert.equal(r.facts["count.booking"], undefined, "a site with no booking has no booking line");
  assert.equal(r.facts["credits.used"].value, 10);
  assert.ok(keys.every((k) => /^(count|ask)/.test(k)));
  const down = await gatherKv({ month: "2026-11", kv: true, run: async () => fail("Not logged in"), siteConfig });
  assert.equal(down.missing.length, 1);
  assert.deepEqual(down.facts, {});
});

test("counts: bookings and orders are the keys listed under their month's prefix", async () => {
  const lists = [];
  const run = async (_cmd, args) => {
    if (args.includes("list")) {
      const prefix = args[args.indexOf("--prefix") + 1];
      lists.push(prefix);
      return json(prefix.startsWith("count:booking:") ? [{ name: "count:booking:2026-11:aaaaaaaaaaaaaaaa" }, { name: "count:booking:2026-11:bbbbbbbbbbbbbbbb" }, { name: "count:booking:2026-11:cccccccccccccccc" }] : []);
    }
    return fail("Value not found");
  };
  const r = await gatherKv({ month: "2026-11", kv: true, run, siteConfig: { ...siteConfig, booking: { calendarId: "x" }, payments: { provider: "stripe" } } });
  assert.equal(r.facts["count.booking"].value, 3);
  assert.equal(r.facts["count.order"].value, 0);
  assert.deepEqual(lists, ["count:booking:2026-11:", "count:order:2026-11:"]);
  const broken = await gatherKv({ month: "2026-11", kv: true, run: async (_c, args) => (args.includes("list") ? json({ nope: 1 }) : fail("Value not found")), siteConfig: { ...siteConfig, booking: { calendarId: "x" } } });
  assert.equal(broken.missing.length, 1);
});

test("Google: standard plan skips; plus without ids or key is not connected with the exact next step", async () => {
  const base = { month: "2026-11", getToken: async () => null, readGa4: async () => assert.fail("no call"), readSearch: async () => assert.fail("no call"), fetch: () => {} };
  const standard = await gatherGoogle({ ...base, plan: "standard", reports: { ga4PropertyId: "123456", searchConsoleSite: null } });
  assert.equal(standard.skipped.length, 1);
  const noIds = await gatherGoogle({ ...base, plan: "plus", reports: { ga4PropertyId: null, searchConsoleSite: null } });
  assert.deepEqual(noIds.missing.map((m) => m.section), ["Visits", "Google searches"]);
  assert.match(noIds.missing[0].step, /reports\.ga4PropertyId/);
  const noKey = await gatherGoogle({ ...base, plan: "plus", reports: { ga4PropertyId: "123456", searchConsoleSite: "sc-domain:example.com" } });
  assert.match(noKey.missing[0].step, /GOOGLE_REPORTS_KEY_FILE/);
});

test("Google: a connected plus site gets visits, sources, campaigns and searches", async () => {
  const r = await gatherGoogle({
    month: "2026-11",
    plan: "plus",
    reports: { ga4PropertyId: "123456", searchConsoleSite: "sc-domain:example.com" },
    getToken: async () => "tok",
    readGa4: async () => ({ ok: true, value: { visits: 100, sources: [{ name: "a / b", visits: 60 }], campaigns: [{ name: "C", visits: 5, keyEvents: 1, cost: 2.5 }] } }),
    readSearch: async () => ({ ok: true, value: { clicks: 9, impressions: 90, topQueries: [{ query: "q", clicks: 3, impressions: 30 }] } }),
    fetch: () => {},
  });
  assert.equal(r.facts["visits.total"].value, 100);
  assert.equal(r.lists.sources[0].value, 60);
  assert.equal(r.lists.campaigns[0].cost, 2.5);
  assert.equal(r.facts["search.clicks"].value, 9);
  assert.deepEqual(r.missing, []);
});

test("Google: a refused property is not connected with the reader's plain reason", async () => {
  const r = await gatherGoogle({
    month: "2026-11", plan: "plus", reports: { ga4PropertyId: "123456", searchConsoleSite: null },
    getToken: async () => "tok",
    readGa4: async () => ({ ok: false, reason: "not_shared", message: "not connected: add the service account as a Viewer under Admin." }),
    readSearch: async () => assert.fail("no"), fetch: () => {},
  });
  assert.match(r.missing[0].step, /^add the service account as a Viewer/);
  assert.equal(r.facts["visits.total"], undefined);
});

test("ownerNoteLine keeps plain text only: comments, tags and stray angle brackets go, even an unclosed comment", () => {
  assert.equal(ownerNoteLine("Owner note: <!-- one line for the owner --> New page <b>x</b>"), "New page x");
  assert.equal(ownerNoteLine("Owner note: a <script>alert(1)</script> b"), "a alert(1) b");
  assert.equal(ownerNoteLine("Owner note: <!-- unclosed hint"), "");
  assert.equal(ownerNoteLine("Owner note: 3 < 4 and 5 > 2"), "3 4 and 5 2");
});

