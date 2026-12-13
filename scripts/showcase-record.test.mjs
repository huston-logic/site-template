// Tests for the pure parts of scripts/showcase-record.mjs. No browser, no ffmpeg.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { BUDGET_BYTES, STEPS, budgetCheck, captionTimes, checkOut, concatList, holdFor, lengthOk, parseArgs, quote } from "./showcase-record.mjs";

describe("parseArgs", () => {
  test("the default is the local try-it run", () => {
    assert.deepEqual(parseArgs([]), { live: false, url: null, out: "out-showcase" });
  });
  test("--live needs --url, and the url must be http or https", () => {
    assert.throws(() => parseArgs(["--live"]), /--live needs --url/);
    assert.throws(() => parseArgs(["--url"]), /--url needs/);
    assert.throws(() => parseArgs(["--url", "not a url"]), /is not an address/);
    assert.throws(() => parseArgs(["--url", "file:///etc/passwd"]), /http:\/\/ or https:\/\//);
    assert.deepEqual(parseArgs(["--live", "--url", "https://example.test/?try-it"]), { live: true, url: "https://example.test/?try-it", out: "out-showcase" });
  });
  test("an unknown option is refused", () => {
    assert.throws(() => parseArgs(["--fast"]), /Unknown option --fast/);
  });
});

describe("captionTimes", () => {
  const marks = [{ startMs: 300 }, { startMs: 4200 }, { startMs: 9540 }, { startMs: 13_660 }];
  test("captions run edge to edge, in seconds to one decimal, and carry the step texts", () => {
    const captions = captionTimes(marks, 20_000);
    assert.equal(captions.length, 4);
    assert.deepEqual(captions.map((c) => [c.start, c.end]), [[0, 4.2], [4.2, 9.5], [9.5, 13.7], [13.7, 20]]);
    assert.deepEqual(captions.map((c) => c.step), [1, 2, 3, 4]);
    assert.equal(captions[0].text, STEPS[0]);
  });
  test("each caption starts where the last ended", () => {
    const captions = captionTimes(marks, 25_000);
    for (let i = 1; i < captions.length; i += 1) assert.equal(captions[i].start, captions[i - 1].end);
  });
});

describe("length and hold", () => {
  test("a short film is held to 20 seconds, a long one is not extended", () => {
    assert.equal(holdFor(16_400), 3600);
    assert.equal(holdFor(21_000), 0);
  });
  test("20 to 30 seconds is the window", () => {
    assert.equal(lengthOk(19_999), false);
    assert.equal(lengthOk(20_000), true);
    assert.equal(lengthOk(30_000), true);
    assert.equal(lengthOk(30_001), false);
  });
});

describe("budgetCheck", () => {
  test("the files together must stay under 2 MB", () => {
    assert.equal(BUDGET_BYTES, 2 * 1024 * 1024);
    assert.deepEqual(budgetCheck({ mp4: 300_000, webm: 460_000, poster: 50_000 }), { ok: true, total: 810_000, limit: BUDGET_BYTES });
    assert.equal(budgetCheck({ mp4: 1_500_000, webm: 600_000, poster: 10_000 }).ok, false);
  });
});

describe("concatList", () => {
  test("each frame lasts until the next; the last until the end; the last file is repeated for ffmpeg", () => {
    const text = concatList([{ file: "a", t: 100 }, { file: "b", t: 101 }, { file: "c", t: 105 }], 20);
    assert.equal(text, "file 'a'\nduration 1.000\nfile 'b'\nduration 4.000\nfile 'c'\nduration 15.000\nfile 'c'\n");
    assert.equal(concatList([], 5), "");
  });
});

describe("checkOut", () => {
  test("accepts a plain relative folder", () => {
    assert.equal(checkOut("out-showcase"), "out-showcase");
    assert.equal(checkOut("films/one"), "films/one");
    assert.equal(parseArgs(["--out", "mine"]).out, "mine");
    assert.equal(parseArgs([]).out, "out-showcase");
  });
  test("refuses absolute, parent, out and inside out", () => {
    for (const bad of ["/tmp/x", "C:\\x", "../x", "a/../b", "out", "out/", "./out", "out/films", ".", ""]) {
      assert.throws(() => checkOut(bad), /--out/, bad);
    }
    assert.throws(() => parseArgs(["--out", "out"]), /--out/);
  });
  test("a folder that merely starts with out is fine", () => {
    assert.equal(checkOut("out-showcase"), "out-showcase");
    assert.equal(checkOut("outside"), "outside");
  });
});

describe("quote", () => {
  test("escapes a single quote for the ffmpeg concat list", () => {
    assert.equal(quote("a'b"), "a'\\''b");
    assert.equal(quote("plain"), "plain");
    assert.match(concatList([{ file: "it's", t: 1 }], 2), /^file 'it'\\''s'\n/);
  });
});
