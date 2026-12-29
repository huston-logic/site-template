// One name for each thing (Edit mode build 13, part E): no script the owner's editor or the demo is made of, and no module of words the
// owner reads, may still hold a retired name. **Send**, on the one ask box, sends an ask; "Send to a person" reaches Huston Logic; what an ask costs is
// counted in asks; and while the AI is asked the screen says so. A new file in these folders is read without being named here.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const isWords = (name: string): boolean => /\.(?:ts|tsx|json)$/.test(name) && !/\.(?:test|generated)\.ts$/.test(name) && !/-(?:test-)?support\.ts$/.test(name);
/** Every file of words in a folder and in its own folders. */
function wordsIn(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return entry.name !== "fixtures" ? wordsIn(path) : [];
    return isWords(entry.name) ? [path] : [];
  });
}

const EDITOR = wordsIn("worker/editor");
// Of src/content only what the owner is sent or given: the rest is the site's own words.
const FILES = [...EDITOR, ...wordsIn("worker/reports"), ...["src/edit-mode", "src/settings", "src/pristine", "src/nudges", "src/handoff"].flatMap(wordsIn), ...["request-emails.ts", "stopped-change-email.ts", "big-build-emails.ts", "handoff.json"].map((name) => `src/content/${name}`)];

const RETIRED = ["Send this to Huston Logic", "send this to Huston Logic", "Send to Huston Logic", "Ask for a new look", "Ask Huston Logic", "ask Huston Logic", "Ask ${AGENCY_NAME}", "Anything else you want Grant to know", "AI asks", "Working on it", "Ask AI"];

/** A comment's own words are not read by anyone using the editor. */
const code = (path: string): string => readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");

test("no retired name is left in anything an owner can read", () => {
  assert.ok(EDITOR.some((path) => path.includes("/try-it/layers/")) && EDITOR.some((path) => path.includes("/ask/")), "the demo's layers and the ask's own files are read");
  for (const path of FILES) {
    const text = code(path);
    for (const name of RETIRED) assert.equal(text.includes(name), false, `${path} still says "${name}"`);
  }
});

test("one button is called Send: the one on the ask box, which is the same box everywhere", () => {
  const sends = EDITOR.flatMap((path) => [...code(path).matchAll(/\bbutton\("Send"/g)].map(() => path));
  assert.deepEqual(sends, ["worker/editor/edit-mode/script.ts"]);
});

test("what an ask costs is said in asks, never in credits", () => {
  for (const path of FILES) {
    for (const [sentence] of code(path).matchAll(/(["`])(?:(?!\1)[^\\\n]|\\.)*?\bcredits?\b(?:(?!\1)[^\\\n]|\\.)*?\1/gi)) {
      // A sentence has a space in it; an outcome's id, a key or a class name has none. `credits.left` is code.
      assert.equal(/ /.test(sentence.slice(1, -1)) && /(?:your|a|AI|the) credits?\b|credits?(?:[?!]|\.(?!\w))/i.test(sentence), false, `${path} says ${sentence}`);
    }
  }
});
