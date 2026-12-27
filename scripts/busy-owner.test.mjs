// The busy owner's script around its sessions: the arguments, what it says when a check breaks, which pages are the heaviest. The sessions
// themselves are played by worker/editor/busy-owner.test.ts. No browser, no build.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { cleanWebp } from "../worker/uploads/webp-clean.ts";
import { MAX_CARD_BYTES, MAX_WEB_BYTES } from "../worker/uploads/convert.ts";
import { PICTURE } from "../worker/editor/busy-owner/player.ts";
import { heaviest, onGitHubForCode, parseArgs } from "./busy-owner.mjs";
import { copyEnv, essence, failureText, runIn, tapsNamed } from "./busy-owner/run.mjs";

const work = mkdtempSync(join(tmpdir(), "busy-owner-test-"));
after(() => rmSync(work, { recursive: true, force: true }));

test("the arguments: everything by default, one stage or one copy when asked, never a guess", () => {
  assert.deepEqual(parseArgs([]), { stage: "all", copies: ["busy", "spare"], keep: false, allPages: false, find: null });
  assert.deepEqual(parseArgs(["--stage", "checks", "--copy", "spare", "--keep"]), { stage: "checks", copies: ["spare"], keep: true, allPages: false, find: null });
  assert.equal(parseArgs(["--copy", "busy", "--find", "npm run build"]).find, "npm run build");
  for (const wrong of [["--stage", "fast"], ["--copy"], ["--all"]]) assert.throws(() => parseArgs(wrong), /Not understood/);
});

test("the slow stages run on GitHub for code, never on an owner's publish or inside a copy", () => {
  assert.equal(onGitHubForCode({ GITHUB_ACTIONS: "true", GITHUB_HEAD_REF: "feat/x" }), true);
  assert.equal(onGitHubForCode({ GITHUB_ACTIONS: "true" }), true, "a push to main");
  assert.equal(onGitHubForCode({ GITHUB_ACTIONS: "true", GITHUB_HEAD_REF: "change/owner-pvhdck9k" }), false);
  assert.equal(onGitHubForCode({ GITHUB_ACTIONS: "true", BUSY_OWNER_COPY: "1" }), false);
  assert.equal(onGitHubForCode({}), false);
});

test("a copy is marked, so nothing in it makes copies of its own", () => {
  assert.equal(copyEnv().BUSY_OWNER_COPY, "1");
  assert.equal("NODE_TEST_CONTEXT" in copyEnv(), false);
  assert.equal(copyEnv({ PW_PORT: "4850" }).PW_PORT, "4850");
});

test("a command's output and exit code come back, and one that is not there is a failure", async () => {
  const ok = await runIn(work, [process.execPath, "-e", "console.log('a; b $HOME')"], process.env);
  assert.deepEqual([ok.code, ok.output], [0, "a; b $HOME\n"]);
  assert.equal((await runIn(work, [process.execPath, "-e", "process.exit(3)"], process.env)).code, 3);
  assert.equal((await runIn(work, ["no-such-command"], process.env)).code, 1);
});

describe("what it says when a check breaks", () => {
  const publishes = [
    { change: 1, taps: [{ key: "set section text", what: "/about /blocks/0/content/title" }] },
    { change: 2, taps: [{ key: "layout add", what: "faq (default) on /about" }, { key: "set notice /text", what: "settings:notice /text" }, { key: "layout add-doc", what: "posts" }] },
  ];

  test("shows a test run's failures, not its passes", () => {
    const shown = essence(["ok 1 - fine", "not ok 2 - the shipped notice is empty", "  error: |-", "    true !== false", "ok 3 - fine", "not ok 4 - later # SKIP"].join("\n"));
    assert.match(shown, /not ok 2 - the shipped notice is empty\n {2}error/);
    assert.doesNotMatch(shown, /ok 1 - fine|later/);
    assert.equal(essence("\u001b[31mred\u001b[0m"), "red");
  });

  test("names the owner's changes to what the output names, the last first", () => {
    assert.deepEqual(tapsNamed("about.json, block 2 (faq): too many", publishes), ["change 2: layout add (faq (default) on /about)", "change 1: set section text (/about /blocks/0/content/title)"]);
    assert.deepEqual(tapsNamed("src/content/notice.json is not empty", publishes), ["change 2: set notice /text (settings:notice /text)"]);
    assert.deepEqual(tapsNamed("Accessibility violations on /about (top of page)", publishes).length, 2);
    assert.deepEqual(tapsNamed("nothing known", publishes), []);
  });

  test("names the copy, the check, the change and how to find the one that broke it", () => {
    const text = failureText({ copy: "busy", step: "npm run build", output: "about.json, block 2: wrong", publishes, folder: "/tmp/x" });
    for (const part of ["Copy: busy. Check: npm run build.", "about.json, block 2: wrong", "change 2: layout add", "/tmp/x", '--copy busy --find "npm run build"']) assert.ok(text.includes(part), part);
    assert.match(failureText({ copy: "busy", step: "x", output: "?", publishes, folder: "/tmp/x" }), /The last change of the session: layout add-doc \(posts\)/);
  });
});

test("the heaviest pages count what they name: a page with a big picture comes before a long one", () => {
  const out = join(work, "out");
  mkdirSync(join(out, "images"), { recursive: true });
  writeFileSync(join(out, "images/big.webp"), "x".repeat(5000));
  writeFileSync(join(out, "index.html"), "x".repeat(900));
  writeFileSync(join(out, "about.html"), '<img src="/images/big.webp"/><a href="/gone.pdf">');
  writeFileSync(join(out, "contact.html"), "x".repeat(100));
  assert.deepEqual(heaviest(out, ["/", "/about", "/contact", "/missing"], 2), ["/about", "/"]);
  assert.deepEqual(heaviest(out, ["/", "/about", "/blog/new", "/blog/page/2"], 2), ["/blog/new", "/about"], "the newest post is always one");
});

test("the pictures are what the site's converter would store: real WebP files, inside its limits, with nothing hidden in them", () => {
  const picture = (name) => fileURLToPath(new URL(`../tests/fixtures/pictures/${name}`, import.meta.url));
  for (const [name, most] of [["photo.webp", MAX_WEB_BYTES], ["small.webp", MAX_WEB_BYTES], ["photo-card.webp", MAX_CARD_BYTES]]) {
    const bytes = new Uint8Array(readFileSync(picture(name)));
    assert.ok(statSync(picture(name)).size <= most, name);
    assert.deepEqual(cleanWebp(bytes), bytes, name);
  }
  // A lossy WebP's own header: 14 bits each, after the frame's start code.
  const photo = readFileSync(picture("photo.webp"));
  const at = photo.indexOf(Buffer.from([0x9d, 0x01, 0x2a]));
  assert.deepEqual({ width: photo.readUInt16LE(at + 3) & 0x3fff, height: photo.readUInt16LE(at + 5) & 0x3fff }, { ...PICTURE });
});
