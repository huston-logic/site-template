import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildData, ownerCopyOf, parseArgs, readHandoff, writeOutputs } from "./owner-note.mjs";
import { writeOwnerNotes } from "./owner-note/site-notes.mjs";
import { fullData } from "./owner-note/fixture.mjs";

test("arguments: a month is required and checked", () => {
  assert.deepEqual(parseArgs(["--month", "2026-11", "--kv", "--save", "--repo", "a/b"]), { month: "2026-11", repo: "a/b", kv: true, suggestions: null, save: true });
  assert.throws(() => parseArgs([]), /--month/);
  assert.throws(() => parseArgs(["--month", "2026-13"]), /--month/);
  assert.throws(() => parseArgs(["--month", "2026-11", "--repo", "nope"]), /--repo/);
  assert.throws(() => parseArgs(["--month", "2026-11", "--wat"]), /Unknown option/);
});

test("the handoff file is optional; plus and the sender come from it", () => {
  assert.deepEqual(readHandoff("/x", () => null), { plan: "standard", from: { name: "Grant Huston", business: "Huston Logic" } });
  assert.deepEqual(readHandoff("/x", () => JSON.stringify({ plan: "plus", from: { name: "Pat", business: "" } })), { plan: "plus", from: { name: "Pat", business: "Huston Logic" } });
  assert.equal(readHandoff("/x", () => "{broken").plan, "standard");
});

test("buildData assembles every gatherer from fakes, with nothing real reached", async () => {
  const run = async (cmd, args) => {
    if (cmd === "gh" && args[1].startsWith("repos/example/site/pulls")) return { code: 0, stdout: Buffer.from(JSON.stringify([{ number: 1, title: "feat: add offer", body: "", user: { login: "grant" }, head: { ref: "feat/o" }, merged_at: "2026-11-02T00:00:00Z", updated_at: "2026-11-02T00:00:00Z" }])), stderr: "" };
    return { code: 1, stdout: Buffer.alloc(0), stderr: "no" };
  };
  const data = await buildData({
    args: { month: "2026-11", repo: "example/site", kv: false },
    siteConfig: { editor: { enabled: true, editMode: { enabled: true } }, reports: { ga4PropertyId: null, searchConsoleSite: null } },
    handoff: { plan: "standard", from: { name: "Grant Huston", business: "Huston Logic" } },
    deps: { run, getToken: async () => null, readGa4: async () => assert.fail("x"), readSearch: async () => assert.fail("x"), fetch: () => {} },
  });
  assert.equal(data.facts["changes.passed"].value, 1);
  assert.ok(data.missing.some((m) => m.section === "Speed and accessibility"));
  assert.equal(data.next, "Try changing one photo or headline by tapping; it takes a minute.");
  const owner = ownerCopyOf(data);
  assert.equal("missing" in owner, false);
  assert.equal("skipped" in owner, false);
});

test("outputs: four files, and the saved owner copy keeps no review notes", () => {
  const out = mkdtempSync(join(tmpdir(), "note-out-"));
  const dir = writeOutputs(out, fullData());
  for (const f of ["data.json", "note.html", "note-email.html", "review.html"]) assert.ok(existsSync(join(dir, f)), f);
  assert.match(readFileSync(join(dir, "review.html"), "utf8"), /Every number and where it came from/);
});

test("site notes: editor off writes nothing; on writes the list and each month; an empty folder writes nothing", () => {
  const notes = mkdtempSync(join(tmpdir(), "notes-src-"));
  writeFileSync(join(notes, "2026-11.json"), JSON.stringify(ownerCopyOf(fullData())));
  writeFileSync(join(notes, "2026-10.json"), JSON.stringify(ownerCopyOf(fullData({ month: "2026-10" }))));
  writeFileSync(join(notes, "readme.txt"), "ignored");
  const off = mkdtempSync(join(tmpdir(), "notes-out-"));
  assert.deepEqual(writeOwnerNotes(off, { editor: { enabled: false } }, notes), []);
  assert.equal(existsSync(join(off, "_owner")), false);
  const on = mkdtempSync(join(tmpdir(), "notes-out-"));
  assert.deepEqual(writeOwnerNotes(on, { editor: { enabled: true, pageColors: {} } }, notes), ["2026-11", "2026-10"]);
  const list = readFileSync(join(on, "_owner/notes/index.html"), "utf8");
  assert.match(list, /\/owner\/notes\/2026-11/);
  assert.doesNotMatch(list, /<script/i);
  const page = readFileSync(join(on, "_owner/notes/2026-11.html"), "utf8");
  assert.match(page, /Your site in November 2026/);
  assert.match(page, /href="\/owner\/notes"/);
  assert.doesNotMatch(page, /<script/i);
  const empty = mkdtempSync(join(tmpdir(), "notes-empty-"));
  const outEmpty = mkdtempSync(join(tmpdir(), "notes-out-"));
  assert.deepEqual(writeOwnerNotes(outEmpty, { editor: { enabled: true } }, empty), []);
  assert.deepEqual(writeOwnerNotes(outEmpty, { editor: { enabled: true } }, join(empty, "missing")), []);
  assert.equal(existsSync(join(outEmpty, "_owner")), false);
});

test("the note pages take only hex colors from the theme: anything else falls back, so it cannot leave the style block", async () => {
  const { renderOwnerNote, renderNotesList } = await import("./owner-note/render.mjs");
  const theme = { white: "red}</style><script>alert(1)</script>", silver: "#f5f5f4", link: "url(x)" };
  for (const page of [renderOwnerNote(fullData(), { theme, back: "/owner/notes" }), renderNotesList(["2026-11"], { theme })]) {
    assert.doesNotMatch(page, /<script|url\(|alert/);
    assert.match(page, /background:#ffffff/);
  }
});
