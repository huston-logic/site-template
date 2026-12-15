// Tests for the pure parts of scripts/showcase-record.mjs. No browser, no ffmpeg.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import {
  ACTIONS, BANNER_TEXT_FRACTION, BUDGET_BYTES, CARD_MAX_CHARS, CARD_STYLES, FULL_TEXT_FRACTION, MIN_CONTRAST, MIN_TEXT_FRACTION, SCRIPT_FILE, VIDEOS, WARN_SECONDS,
  beatsFor, budgetCheck, cardOverlay, checkOut, concatList, contrast, cutList, frameAlign, holdMs, lengthWarning, parseArgs, quote, schedule, scriptData, scriptText,
  sentences, shotFilter, shotSeconds, sliceFrames, stillSecond, textPx, validateScript,
} from "./showcase-record.mjs";

const shipped = () => JSON.parse(readFileSync(SCRIPT_FILE, "utf8"));
const good = () => ({
  beats: [
    { action: "title", cards: ["Your website."] },
    { action: "headline", cards: ["Want to change the words?", "Tap. Type. Done."], typed: "Fresh bread" },
    { action: "end", cards: ["Try it yourself"] },
  ],
});

describe("parseArgs", () => {
  test("the default is the local try-it run with the shipped script", () => {
    assert.deepEqual(parseArgs([]), { live: false, url: null, out: "out-showcase", script: "src/content/showcase-script.json", only: null });
  });
  test("--live needs --url, and the url must be http or https", () => {
    assert.throws(() => parseArgs(["--live"]), /--live needs --url/);
    assert.throws(() => parseArgs(["--url"]), /--url needs/);
    assert.throws(() => parseArgs(["--url", "not a url"]), /is not an address/);
    assert.throws(() => parseArgs(["--url", "file:///etc/passwd"]), /http:\/\/ or https:\/\//);
    assert.deepEqual(parseArgs(["--live", "--url", "https://example.test/?try-it"]), { live: true, url: "https://example.test/?try-it", out: "out-showcase", script: SCRIPT_FILE, only: null });
  });
  test("--script and --only", () => {
    assert.equal(parseArgs(["--script", "mine.json"]).script, "mine.json");
    assert.equal(parseArgs(["--only", "phone"]).only, "phone");
    assert.throws(() => parseArgs(["--only", "tv"]), /--only needs/);
    assert.throws(() => parseArgs(["--script"]), /--script needs/);
  });
  test("an unknown option is refused", () => {
    assert.throws(() => parseArgs(["--fast"]), /Unknown option --fast/);
  });
});

describe("the script file", () => {
  test("the shipped script is valid, in the story's order, with the owner's words", () => {
    const script = validateScript(shipped());
    assert.deepEqual(script.beats.map((b) => b.action), ["title", "headline", "look", "ask", "plan", "undo", "send", "end"]);
    assert.deepEqual(script.beats[1].cards, ["Want to change the words?", "Tap. Type. Done."]);
    assert.deepEqual(script.beats[3].cards, ["Want something bigger?", "Just ask!"]);
    assert.equal(script.beats[3].typed, "Add an events page");
    assert.deepEqual(beatsFor(script, "phone")[0].cards, ["Your website. Edited from your phone."]);
    assert.deepEqual(beatsFor(script, "computer")[0].cards, ["Your website. Edited from your computer."]);
  });
  test("the same actions in both videos", () => {
    const script = validateScript(shipped());
    assert.deepEqual(beatsFor(script, "phone").map((b) => b.action), beatsFor(script, "computer").map((b) => b.action));
  });
  test("a good small script passes and is returned cleaned", () => {
    assert.deepEqual(validateScript(good()).beats[0], { action: "title", cards: ["Your website."] });
  });
  test("an unknown action, key or video is refused with a plain error", () => {
    const bad = good();
    bad.beats[1].action = "wave";
    assert.throws(() => validateScript(bad), /Beat 2 has the action "wave", which the recorder does not know/);
    const extra = good();
    extra.beats[0].color = "red";
    assert.throws(() => validateScript(extra), /Beat 1 has "color"/);
    assert.throws(() => validateScript({ beats: good().beats, speed: 2 }), /has "speed"/);
    const tv = good();
    tv.beats[0].tv = { cards: ["x"] };
    assert.throws(() => validateScript(tv), /has "tv"/);
  });
  test("missing words are refused", () => {
    const none = good();
    delete none.beats[0].cards;
    assert.throws(() => validateScript(none), /Beat 1 needs "cards"/);
    const empty = good();
    empty.beats[0].cards = ["  "];
    assert.throws(() => validateScript(empty), /card 1 is empty/);
    const typed = good();
    delete typed.beats[1].typed;
    assert.throws(() => validateScript(typed), /needs "typed"/);
    const count = good();
    count.beats[1].cards = ["Only one"];
    assert.throws(() => validateScript(count), /shows 2 cards, but "cards" has 1/);
    const notText = good();
    notText.beats[0].cards = [5];
    assert.throws(() => validateScript(notText), /must be words in quotes/);
  });
  test("a card too long to read at arm's length is refused", () => {
    const long = good();
    long.beats[0].cards = ["x".repeat(CARD_MAX_CHARS + 1)];
    assert.throws(() => validateScript(long), /49 characters; a card holds at most 48/);
    long.beats[0].cards = ["x".repeat(CARD_MAX_CHARS)];
    assert.doesNotThrow(() => validateScript(long));
    const multi = good();
    multi.beats[0].cards = ["one\ntwo"];
    assert.throws(() => validateScript(multi), /line break/);
  });
  test("typed words on a beat that types nothing, or too long, are refused", () => {
    const wrong = good();
    wrong.beats[0].typed = "hello";
    assert.throws(() => validateScript(wrong), /types nothing/);
    const long = good();
    long.beats[1].typed = "y".repeat(49);
    assert.throws(() => validateScript(long), /at most 48/);
  });
  test("the first beat is the title, the last is the end, and an action is used once", () => {
    assert.throws(() => validateScript({ beats: good().beats.slice(1) }), /first beat must be the "title"/);
    assert.throws(() => validateScript({ beats: good().beats.slice(0, 2) }), /last beat must be the "end"/);
    const twice = good();
    twice.beats.splice(1, 0, { action: "title", cards: ["Again"] });
    assert.throws(() => validateScript(twice), /"title" is used twice/);
    assert.throws(() => validateScript({ beats: [] }), /needs "beats"/);
    assert.throws(() => validateScript([]), /must be an object/);
  });
  test("a per-video override is judged the same way and laid over the shared words", () => {
    const data = good();
    data.beats[0].computer = { cards: ["On a computer."] };
    const script = validateScript(data);
    assert.deepEqual(beatsFor(script, "computer")[0].cards, ["On a computer."]);
    assert.deepEqual(beatsFor(script, "phone")[0].cards, ["Your website."]);
    data.beats[0].computer = { cards: ["x".repeat(60)] };
    assert.throws(() => validateScript(data), /Beat 1, "computer", card 1 is 60 characters/);
    data.beats[0].computer = { cards: ["a", "b"] };
    assert.throws(() => validateScript(data), /"computer": the "title" beat shows 1 card/);
    data.beats[0].computer = { nope: 1 };
    assert.throws(() => validateScript(data), /"computer" has "nope"/);
    data.beats[0].computer = "x";
    assert.throws(() => validateScript(data), /must be an object/);
  });
  test("every action in the fixed list has a card count", () => {
    assert.deepEqual(Object.keys(ACTIONS), ["title", "headline", "look", "ask", "plan", "undo", "send", "end"]);
  });
  test("the text version has one numbered line per beat, and says where the videos differ", () => {
    const text = scriptText(validateScript(shipped()));
    const lines = text.trim().split("\n");
    assert.equal(lines.length, 8);
    assert.equal(lines[0], "1. Phone video: Your website. Edited from your phone. Computer video: Your website. Edited from your computer.");
    assert.equal(lines[1], `2. Want to change the words? Tap. Type. Done. (types: ${shipped().beats[1].typed})`);
    assert.equal(lines[7], "8. Try it yourself →");
  });
  test("script.json carries the words per video", () => {
    const data = scriptData(validateScript(shipped()));
    assert.deepEqual(Object.keys(data), ["phone", "computer"]);
    assert.equal(data.phone.length, 8);
    assert.deepEqual(data.computer[0], { beat: 1, action: "title", words: ["Your website. Edited from your computer."] });
  });
});

describe("the two videos", () => {
  test("a vertical 9:16 phone video and a wide 16:9 computer video, no frame, even sizes for H.264", () => {
    assert.deepEqual(Object.keys(VIDEOS), ["phone", "computer"]);
    assert.deepEqual(VIDEOS.phone.out, { width: 720, height: 1280 });
    assert.deepEqual(VIDEOS.computer.out, { width: 1280, height: 720 });
    assert.equal(VIDEOS.phone.touch, true);
    assert.equal(VIDEOS.computer.touch, false);
    for (const video of Object.values(VIDEOS)) {
      assert.equal(video.out.width % 2, 0);
      assert.equal(video.out.height % 2, 0);
      assert.ok(Math.abs(video.viewport.width * video.scale - video.out.width) < 1 || video.viewport.width * video.scale > video.out.width);
    }
    assert.equal(VIDEOS.phone.out.width / VIDEOS.phone.out.height, 9 / 16);
    assert.equal(VIDEOS.computer.out.width / VIDEOS.computer.out.height, 16 / 9);
  });
});

describe("the cards are readable on a phone at arm's length", () => {
  test("every text and background pair is at least 7 to 1", () => {
    assert.ok(Math.abs(contrast("#000000", "#ffffff") - 21) < 0.01);
    for (const [name, s] of Object.entries(CARD_STYLES)) {
      assert.ok(contrast(s.text, s.bg) >= MIN_CONTRAST, `${name} text`);
      assert.ok(contrast(s.accent, s.bg) >= MIN_CONTRAST, `${name} accent`);
      if (s.edge) assert.ok(contrast(s.edge, s.bg) >= MIN_CONTRAST, `${name} edge`);
    }
  });
  test("text is at least 7% of the short side, in both videos, and a full card is larger than a banner", () => {
    assert.ok(BANNER_TEXT_FRACTION >= MIN_TEXT_FRACTION && FULL_TEXT_FRACTION > BANNER_TEXT_FRACTION);
    for (const video of Object.values(VIDEOS)) {
      const short = Math.min(video.out.width, video.out.height);
      assert.ok(textPx(video.out, false) >= short * MIN_TEXT_FRACTION);
      assert.ok(textPx(video.out, true) > textPx(video.out, false));
    }
    assert.equal(textPx({ width: 720, height: 1280 }, false), 54);
  });
  test("a card is held a third of a second a word plus a second, at least 1.6 seconds", () => {
    assert.equal(holdMs("Undo."), 1600);
    assert.equal(holdMs("One tap."), 1700);
    assert.equal(holdMs("Want to change the words?"), 2750);
    assert.equal(holdMs("It tells you the plan. You say go."), 3800);
    assert.equal(holdMs("Tap. Type. Done."), 2050);
  });
  test("sentences split a title onto lines", () => {
    assert.deepEqual(sentences("Your website. Edited from your phone."), ["Your website.", "Edited from your phone."]);
    assert.deepEqual(sentences("Try it yourself →"), ["Try it yourself →"]);
  });
});

describe("the edit", () => {
  test("durations land on whole frames", () => {
    assert.equal(frameAlign(1.01), 1.04);
    assert.equal(frameAlign(2), 2);
    assert.equal(shotSeconds({ rawMs: 1000, holdMs: 2050 }), 2.08);
    assert.equal(shotSeconds({ rawMs: 3000, holdMs: 1700 }), 3);
    assert.equal(shotSeconds({ rawMs: 0, holdMs: 3120 }), 3.12);
  });
  test("a shot lasts as long as its card needs, the beat schedule runs end to end and finds each beat's start", () => {
    const plan = schedule([
      { beat: 0, kind: "title", rawMs: 0, holdMs: 3120 },
      { beat: 1, kind: "footage", rawMs: 1000, holdMs: 2750 },
      { beat: 1, kind: "footage", rawMs: 1500, holdMs: 0, still: true },
      { beat: 2, kind: "end", rawMs: 0, holdMs: 1600 },
    ]);
    assert.deepEqual(plan.shots.map((s) => [s.start, s.end]), [[0, 3.12], [3.12, 5.88], [5.88, 7.4], [7.4, 9]]);
    assert.ok(Math.abs(plan.total - 9) < 1e-9);
    assert.deepEqual(plan.beatStarts, { 0: 0, 1: 3.12, 2: 7.4 });
  });
  test("a beat's still is where the recorder marked it, else just before the shot ends", () => {
    assert.equal(stillSecond({ start: 10, end: 13, seconds: 3, markAt: 1.5 }), 11.5);
    assert.equal(stillSecond({ start: 10, end: 13, seconds: 3, markAt: 9 }), 12.96);
    assert.ok(Math.abs(stillSecond({ start: 10, end: 13, seconds: 3 }) - 12.8) < 1e-9);
  });
  test("the cut list joins moments that touch and drops slivers; the gaps are the dead time that is cut out", () => {
    const cuts = cutList([{ from: 5000, to: 6000 }, { from: 1000, to: 2000 }, { from: 1500, to: 3000 }, { from: 8000, to: 8050 }, { from: 3000, to: 3500 }]);
    assert.deepEqual(cuts, [{ from: 1000, to: 3500 }, { from: 5000, to: 6000 }]);
  });
  test("slicing the recording keeps the frame in effect at the start, cut to begin there", () => {
    const frames = [{ file: "a", t: 100 }, { file: "b", t: 102 }, { file: "c", t: 104 }, { file: "d", t: 106 }];
    assert.deepEqual(sliceFrames(frames, 103, 105), [{ file: "b", t: 103 }, { file: "c", t: 104 }]);
    assert.deepEqual(sliceFrames(frames, 99, 101), [{ file: "a", t: 100 }]);
    assert.deepEqual(sliceFrames(frames, 107, 108), [{ file: "d", t: 107 }]);
    assert.deepEqual(sliceFrames(frames, 5, 5), []);
    assert.deepEqual(sliceFrames([], 1, 2), []);
  });
  test("the punch-in filter eases over a quarter second and keeps the target inside the crop", () => {
    const out = { width: 720, height: 1280 };
    const { graph, last } = shotFilter({ out, zoom: { x: 0.5, y: 0.8, scale: 1.5 }, banner: { width: 662, height: 200, pos: "top" }, padSeconds: 1 });
    assert.match(graph, /scale=w='720\*\(1\+0\.500\*/);
    assert.match(graph, /min\(t\/0\.25,1\)/);
    assert.match(graph, /crop=w=720:h=1280:x='min\(max\(0\.5000\*720\*/);
    assert.match(graph, /\[v\]\[1:v\]overlay=/);
    assert.equal(last, "[o]");
    const plain = shotFilter({ out, zoom: null, banner: null, padSeconds: 0 });
    assert.equal(plain.last, "[v]");
    assert.match(plain.graph, /scale=720:1280/);
  });
  test("a card slides in from its own edge", () => {
    const out = { width: 720, height: 1280 };
    assert.match(cardOverlay({ width: 662, height: 200, pos: "top" }, out), /x=29:y='45\+-1\*pow\(1-min\(t\/0\.2,1\),2\)\*245'/);
    assert.match(cardOverlay({ width: 662, height: 200, pos: "bottom" }, out), /y='1035\+1\*pow/);
  });
  test("a video past 40 seconds is mentioned, nothing fails on length", () => {
    assert.equal(WARN_SECONDS, 40);
    assert.equal(lengthWarning(36.6), false);
    assert.equal(lengthWarning(41), true);
  });
});

describe("budgetCheck", () => {
  test("each video file is under 5 MB on its own", () => {
    assert.equal(BUDGET_BYTES, 5 * 1024 * 1024);
    assert.deepEqual(budgetCheck({ mp4: 1_700_000, webm: 4_900_000 }), { ok: true, over: [], limit: BUDGET_BYTES });
    assert.deepEqual(budgetCheck({ mp4: 1_700_000, webm: 5_300_000 }).over, ["webm"]);
    assert.equal(budgetCheck({ mp4: 5_300_000, webm: 5_300_000 }).ok, false);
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
    assert.equal(checkOut("videos/one"), "videos/one");
    assert.equal(parseArgs(["--out", "mine"]).out, "mine");
  });
  test("refuses absolute, parent, out and inside out", () => {
    for (const bad of ["/tmp/x", "C:\\x", "../x", "a/../b", "out", "out/", "./out", "out/videos", ".", ""]) {
      assert.throws(() => checkOut(bad), /--out/, bad);
    }
    assert.throws(() => parseArgs(["--out", "out"]), /--out/);
  });
  test("a folder that merely starts with out is fine", () => {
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

describe("review round", () => {
  test("--out refuses the site's own folders, whatever the letter case", () => {
    for (const bad of ["OUT", "Out/x", "public", "public/showcase", "src/app", "Worker"]) assert.throws(() => checkOut(bad), /--out cannot be/);
    assert.equal(checkOut("out-showcase"), "out-showcase");
  });
  test("a tab or any other control character in the words is refused", () => {
    const tab = good();
    tab.beats[1].typed = "Fresh\tbread";
    assert.throws(() => validateScript(tab), /control character/);
    const sep = good();
    sep.beats[1].cards[1] = "Tap. Done.";
    assert.throws(() => validateScript(sep), /control character/);
  });
  test("a beat that needs an earlier beat says so", () => {
    assert.throws(() => validateScript({ beats: [{ action: "title", cards: ["A"] }, { action: "undo", cards: ["B", "C"] }, { action: "end", cards: ["D"] }] }), /needs a "headline" or "plan" beat before it/);
    assert.throws(() => validateScript({ beats: [{ action: "title", cards: ["A"] }, { action: "plan", cards: ["B"] }, { action: "end", cards: ["D"] }] }), /needs the "ask" beat before it/);
  });
});
