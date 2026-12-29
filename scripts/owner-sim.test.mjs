import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { swipesFor } from "./finger.mjs";
import { cameraRoll, commandServer, describeHit, parseArgs, parseBody, photosFor, pickedValue, setPicker } from "./owner-sim.mjs";

const SCRIPT = fileURLToPath(new URL("./owner-sim.mjs", import.meta.url));
const hit = (over) => ({ tag: "div", role: "", label: "", text: "", alt: "", type: "", inEditor: false, ...over });

test("describeHit says what was under a tap: tag, role, words cut to 60 and whether it was the editor", () => {
  assert.deepEqual(describeHit(hit({ tag: "button", text: "  Change \n the words ", inEditor: true })), { tag: "button", role: "button", text: "Change the words", inEditor: true });
  assert.deepEqual(describeHit(hit({ tag: "a", text: "About us" })), { tag: "a", role: "link", text: "About us", inEditor: false });
  assert.equal(describeHit(hit({ tag: "input", type: "date" })).role, "textbox");
  assert.equal(describeHit(hit({ tag: "input", type: "checkbox" })).role, "checkbox");
  assert.equal(describeHit(hit({ tag: "textarea" })).role, "textbox");
  assert.equal(describeHit(hit({ tag: "h2", text: "x".repeat(200) })).text.length, 60);
  assert.equal(describeHit(hit({ tag: "h2", role: "heading", text: "Our work" })).role, "heading");
});

test("describeHit prefers the accessible name, then the words, then the picture's description", () => {
  assert.equal(describeHit(hit({ tag: "button", label: "Close", text: "x" })).text, "Close");
  assert.equal(describeHit(hit({ tag: "img", alt: "A loaf of bread" })).text, "A loaf of bread");
  assert.equal(describeHit(hit({ tag: "div" })).role, "");
  assert.deepEqual(describeHit(null), { tag: null, role: null, text: "", inEditor: false });
});

test("parseBody reads a JSON object; an empty body is one with nothing in it", () => {
  assert.deepEqual(parseBody('{"id":"a-1","x":10}'), { id: "a-1", x: 10 });
  assert.deepEqual(parseBody(""), {});
  for (const bad of ["{", "[1]", "null", "3", '"words"']) assert.throws(() => parseBody(bad), /JSON object/, bad);
});

test("the options are a port and a folder that starts with out-", () => {
  assert.deepEqual(parseArgs([]), { port: 4830, out: "out-sim" });
  assert.deepEqual(parseArgs(["--port", "4834", "--out", "out-sim-two"]), { port: 4834, out: "out-sim-two" });
  assert.throws(() => parseArgs(["--port", "no"]), /--port/);
  assert.throws(() => parseArgs(["--out", "src"]), /out-/);
  assert.throws(() => parseArgs(["--headed"]), /Unknown option/);
});

test("without a build it says so in one line and exits 1", () => {
  const empty = mkdtempSync(join(tmpdir(), "owner-sim-"));
  const ran = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", SCRIPT], { cwd: empty, encoding: "utf8", timeout: 20_000 });
  assert.equal(ran.status, 1);
  assert.equal(`${ran.stdout}${ran.stderr}`.trim(), "Run npm run build first.");
});

test("a request from a web page, or under another host's name, is refused before anything happens", async (t) => {
  const started = [];
  const server = commandServer({ verbs: [], start: async (body) => (started.push(body), { id: "a-1" }), act: async () => ({}) });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const { port } = server.address();
  const post = (headers) =>
    new Promise((done, failed) => {
      const req = request({ host: "127.0.0.1", port, method: "POST", path: "/start", headers }, (res) => {
        let text = "";
        res.on("data", (part) => (text += part));
        res.on("end", () => done({ status: res.statusCode, body: JSON.parse(text) }));
      });
      req.on("error", failed);
      req.end('{"name":"a"}');
    });
  for (const headers of [{ origin: "https://example.com" }, { origin: "null" }, { host: `evil.example:${port}` }, { host: "127.0.0.1:1" }]) {
    const answer = await post(headers);
    assert.equal(answer.status, 403, JSON.stringify(headers));
    assert.match(answer.body.error, /refused/);
  }
  assert.equal(started.length, 0);
  for (const headers of [{}, { host: `localhost:${port}` }]) assert.equal((await post(headers)).status, 200, JSON.stringify(headers));
  assert.equal(started.length, 2);
});

test("typing at a date or a time box sets the whole value, wherever the tap landed", () => {
  for (const [text, value] of [["12252026", "2026-12-25"], ["12/25/2026", "2026-12-25"], ["2026-12-25", "2026-12-25"], ["12/25", "2026-12-25"], ["1/5/2027", "2027-01-05"], ["02302026", null], ["Friday", null], ["", ""]]) {
    assert.equal(pickedValue("date", text, 2026), value, `date ${text}`);
  }
  for (const [text, value] of [["0400PM", "16:00"], ["4:00 PM", "16:00"], ["4 pm", "16:00"], ["12:30 am", "00:30"], ["12pm", "12:00"], ["16:00", "16:00"], ["1600", "16:00"], ["900", "09:00"], ["2575", null], ["noon", null]]) {
    assert.equal(pickedValue("time", text, 2026), value, `time ${text}`);
  }
});

test("the box is set as a pick on a phone sets it: the value, then input and change", (t) => {
  const said = [];
  const box = { type: "time", tagName: "INPUT", value: "17:00", dispatchEvent: (event) => said.push([event.type, box.value]) };
  const before = globalThis.document;
  globalThis.document = { activeElement: { shadowRoot: { activeElement: box } } };
  t.after(() => { globalThis.document = before; });
  assert.equal(setPicker(null), "time");
  assert.deepEqual(said, []);
  assert.equal(setPicker("16:00"), "time");
  assert.deepEqual(said, [["input", "16:00"], ["change", "16:00"]]);
  box.type = "text";
  assert.equal(setPicker("x"), null);
  assert.equal(box.value, "16:00");
});

test("a chooser for one photo gets one; a chooser for several gets several different ones", () => {
  const roll = ["a.jpg", "b.jpg", "c.jpg", "d.jpg", "e.jpg"];
  assert.deepEqual(photosFor(false, roll), ["a.jpg"]);
  assert.deepEqual(photosFor(true, roll), ["a.jpg", "b.jpg", "c.jpg", "d.jpg"]);
  assert.deepEqual(photosFor(true, ["only.jpg"]), ["only.jpg"]);
});

test("each chooser for one photo gets the next of the roll, so a before and an after differ", () => {
  const roll = ["a.jpg", "b.jpg", "c.jpg"];
  assert.deepEqual([0, 1, 2, 3].map((given) => photosFor(false, roll, given)), [["a.jpg"], ["b.jpg"], ["c.jpg"], ["a.jpg"]]);
  const next = cameraRoll(roll);
  assert.deepEqual([next(false), next(true), next(false), next(false), next(false)], [["a.jpg"], ["a.jpg", "b.jpg", "c.jpg"], ["b.jpg"], ["c.jpg"], ["a.jpg"]]);
  // Each session has a roll of its own.
  assert.deepEqual(cameraRoll(roll)(false), ["a.jpg"]);
});

test("a scroll is a finger's swipe that stays on the screen: a long one is several, and one with no room is refused", () => {
  // The first few points of a swipe are the finger finding out it is one, so they are added.
  assert.deepEqual(swipesFor(660, 150, 844), [{ from: 660, to: 495 }]);
  assert.deepEqual(swipesFor(660, -100, 844), [{ from: 660, to: 775 }]);
  const long = swipesFor(422, 1000, 844);
  assert.equal(long.length, 3);
  assert.equal(long.reduce((sum, { from, to }) => sum + from - to - 15, 0), 1000);
  for (const { from, to } of [...long, ...swipesFor(660, -900, 844)]) assert.ok(from >= 8 && from <= 836 && to >= 8 && to <= 836, `${from} to ${to}`);
  assert.deepEqual(swipesFor(422, 0, 844), []);
  assert.equal(swipesFor(20, 100, 844), null);
  assert.equal(swipesFor(830, -100, 844), null);
});
