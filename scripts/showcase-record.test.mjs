// Tests for the pure parts of scripts/showcase-record.mjs. No browser, no ffmpeg.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { BUDGET_BYTES, CHAPTERS, FILMS, HOLD_AFTER_MS, HOLD_BEFORE_TAP_MS, MAX_SECONDS, MIN_SECONDS, STEPS, TYPE_DELAY_MS, budgetCheck, captionTimes, captionsText, checkOut, concatList, holdFor, lengthOk, parseArgs, quote, vttFromCaptions, vttTime } from "./showcase-record.mjs";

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

describe("the story", () => {
  test("four chapters in order, every caption one short plain line with no exclamation mark", () => {
    assert.deepEqual(CHAPTERS.map((c) => c.title), ["Change a headline by tapping", "Ask for something bigger", "Try a look and undo it", "Ask for an events page"]);
    assert.equal(STEPS.length, CHAPTERS.reduce((n, c) => n + c.lines.length, 0));
    assert.equal(STEPS[0], "Tap the headline.");
    for (const line of STEPS) {
      assert.ok(line.length <= 60, line);
      assert.ok(!line.includes("!"), line);
    }
  });
  test("the pace: 1.5 seconds before a tap, 2 on a result, typing at about nine letters a second", () => {
    assert.equal(HOLD_BEFORE_TAP_MS, 1500);
    assert.equal(HOLD_AFTER_MS, 2000);
    assert.ok(1000 / TYPE_DELAY_MS >= 8 && 1000 / TYPE_DELAY_MS <= 10);
  });
});

describe("the two films", () => {
  test("a phone film at 390 by 844 and a computer film at 1280 by 800, each page inside its frame, even sizes for H.264", () => {
    assert.deepEqual(Object.keys(FILMS), ["phone", "computer"]);
    assert.deepEqual(FILMS.phone.viewport, { width: 390, height: 844 });
    assert.deepEqual(FILMS.computer.viewport, { width: 1280, height: 800 });
    assert.equal(FILMS.phone.touch, true);
    assert.equal(FILMS.computer.touch, false);
    for (const film of Object.values(FILMS)) {
      assert.equal(film.canvas.width % 2, 0);
      assert.equal(film.canvas.height % 2, 0);
      assert.ok(film.at.x + film.viewport.width <= film.canvas.width);
      assert.ok(film.at.y + film.viewport.height <= film.canvas.height);
    }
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

describe("WebVTT", () => {
  test("times are hours:minutes:seconds.milliseconds", () => {
    assert.equal(vttTime(0), "00:00:00.000");
    assert.equal(vttTime(4.2), "00:00:04.200");
    assert.equal(vttTime(65.25), "00:01:05.250");
    assert.equal(vttTime(3723.5), "01:02:03.500");
    assert.equal(vttTime(-1), "00:00:00.000");
  });
  test("one numbered cue per caption, timed to the film", () => {
    const vtt = vttFromCaptions(captionTimes([{ startMs: 0 }, { startMs: 2800 }], 6500, ["Tap the headline.", "Pick Text."]));
    assert.equal(vtt, "WEBVTT\n\n1\n00:00:00.000 --> 00:00:02.800\nTap the headline.\n\n2\n00:00:02.800 --> 00:00:06.500\nPick Text.\n");
  });
  test("the text version lists each film's lines", () => {
    const captions = captionTimes([{ startMs: 0 }], 2000, ["Tap the headline."]);
    assert.equal(captionsText({ phone: captions, computer: captions }), "phone film\n1. Tap the headline.\n\ncomputer film\n1. Tap the headline.\n");
  });
});

describe("length and hold", () => {
  test("a short film is held to 40 seconds, a long one is not extended", () => {
    assert.equal(holdFor(36_400), 3600);
    assert.equal(holdFor(41_000), 0);
  });
  test("40 seconds up to the ceiling is the window", () => {
    assert.equal(lengthOk(MIN_SECONDS * 1000 - 1), false);
    assert.equal(lengthOk(MIN_SECONDS * 1000), true);
    assert.equal(lengthOk(MAX_SECONDS * 1000), true);
    assert.equal(lengthOk(MAX_SECONDS * 1000 + 1), false);
    assert.equal(MIN_SECONDS, 40);
  });
});

describe("budgetCheck", () => {
  test("each film's files together must stay under 4 MB", () => {
    assert.equal(BUDGET_BYTES, 4 * 1024 * 1024);
    assert.deepEqual(budgetCheck({ mp4: 900_000, webm: 1_700_000, poster: 70_000 }), { ok: true, total: 2_670_000, limit: BUDGET_BYTES });
    assert.equal(budgetCheck({ mp4: 2_500_000, webm: 1_800_000, poster: 10_000 }).ok, false);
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
