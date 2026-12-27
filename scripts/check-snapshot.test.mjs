// Tests for scripts/check-snapshot.mjs (`npm run check:snapshot`), on made-up folders.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { checkSnapshot } from "./check-snapshot.mjs";
import { SNAPSHOT_DIR } from "./site-snapshot.mjs";

describe("check:snapshot", () => {
  let root;
  const write = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const snap = (path, text) => write(`${SNAPSHOT_DIR}/${path}`, text);
  const check = ({ editorOn = false, env = {} } = {}) => checkSnapshot({ root, env, editorOn });
  const stale = () => {
    write("src/content/pages/home.json", "now");
    snap("src/content/pages/home.json", "then");
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "check-snapshot-"));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  test("a site with no snapshot passes", () => {
    write("src/content/pages/home.json", "now");
    assert.deepEqual(check(), { ok: true, message: `check:snapshot: no ${SNAPSHOT_DIR}/, so there is nothing to compare.` });
  });

  test("a snapshot equal to the content passes; code and generated files are no part of it", () => {
    for (const path of ["src/content/pages/home.json", "src/content/collections/team/a.json", "src/content/notice.json"]) {
      write(path, "same");
      snap(path, "same");
    }
    write("src/content/nav.ts", "code");
    write("src/app/palette.css", "generated");
    assert.equal(check().ok, true);
  });

  test("a changed file, one missing from the snapshot and one only in the snapshot are each named", () => {
    stale();
    write("src/content/collections/team/new.json", "now");
    snap("src/content/notice.json", "then");
    const { ok, message } = check();
    assert.equal(ok, false);
    assert.match(message, /changed: src\/content\/pages\/home\.json/);
    assert.match(message, /missing from the snapshot: src\/content\/collections\/team\/new\.json/);
    assert.match(message, /no longer in the content: src\/content\/notice\.json/);
    assert.match(message, /Run npm run snapshot:site in this change, then look at what the editor's browser specs see now\./);
  });

  test("no more than 20 files are named", () => {
    snap("src/content/pages/home.json", "same");
    write("src/content/pages/home.json", "same");
    for (let n = 10; n < 35; n += 1) write(`src/content/pages/page-${n}.json`, "now");
    const { message } = check();
    assert.equal(message.match(/missing from the snapshot:/g).length, 20);
    assert.match(message, /and 5 more/);
  });

  test("with the editor on, a difference proves nothing", () => {
    stale();
    assert.equal(check({ editorOn: true }).ok, true);
    assert.match(check({ editorOn: true }).message, /editor is on/);
  });

  test("an owner's change/ branch passes", () => {
    stale();
    assert.equal(check({ env: { GITHUB_HEAD_REF: "change/new-hours" } }).ok, true);
    assert.equal(check({ env: { GITHUB_HEAD_REF: "feat/new-page" } }).ok, false);
  });

  test("the busy owner's copy passes", () => {
    stale();
    assert.equal(check({ env: { BUSY_OWNER_COPY: "1" } }).ok, true);
  });
});
