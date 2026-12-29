import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { MAX_BLOCKS } from "../blocks/schema.ts";
import { CANT, MAX_SECTIONS } from "./limits.ts";

const ROOT = new URL("../..", import.meta.url).pathname;
/** The editor's own files an owner's words come from. The ask box's routes and service keep theirs in tests of their own. */
const files = (folder: string): string[] => readdirSync(join(ROOT, folder), { withFileTypes: true }).filter((entry) => entry.isFile() && entry.name.endsWith(".ts") && !/\.test\.ts$|generated/.test(entry.name)).map((entry) => `${folder}/${entry.name}`);
const FILES = ["worker/editor/edit-mode", "worker/editor/edit-mode/layers", "worker/editor/edit-mode/try-it", "worker/editor/edit-mode/try-it/layers", "worker/uploads", "src/edit-mode"].flatMap(files);

/** Words that say only that something failed. Each stood on a screen once. */
const VAGUE = [
  /["`]That (?:could not|couldn't) be (?:saved|changed|added|done|sent|checked|taken back|published|started|played)/,
  /["`]That (?:did not|didn't) work\b/,
  /["`]That (?:list|page|kind of item) can't be (?:changed|added) here/,
  /["`]That wasn't understood/,
  /["`]That wasn't sent the way/,
  /["`]That is not something this page does/,
  /["`]There is nothing at this address/,
  /Something in this change doesn't fit/,
  /Ask your AI app instead/,
];

test("no words that only say something failed are left in the editor", () => {
  const found = FILES.flatMap((file) => readFileSync(join(ROOT, file), "utf8").split("\n").flatMap((line, at) => (VAGUE.some((words) => words.test(line)) ? [`${file}:${at + 1} ${line.trim().slice(0, 100)}`] : [])));
  assert.deepEqual(found, []);
});

test("a refusal with no reason goes through the one helper, never through a fallback of its own", () => {
  const found = FILES.filter((file) => file.startsWith("worker/editor/edit-mode/")).flatMap((file) => readFileSync(join(ROOT, file), "utf8").split("\n").flatMap((line, at) => (/!(?:res|r)\.ok\b.*\.message \|\| "/.test(line) || /\bmessage \|\| "[^"]*(?:not|n't)\b/.test(line) ? [`${file}:${at + 1}`] : [])));
  assert.deepEqual(found, []);
});

test("each says why and what to do, in whole sentences without a dash or a word of ours", () => {
  for (const [name, words] of Object.entries(CANT)) {
    assert.ok(words.split(/[.?!](?: |$)/).filter(Boolean).length >= 2, `${name}: ${words}`);
    assert.doesNotMatch(words, /—|–|proposal|draft|block|pointer|request\b/, name);
  }
});

test("the browser and the content check agree on how many sections a page takes", () => {
  assert.equal(MAX_SECTIONS, MAX_BLOCKS);
});

/** A count an owner meets is said in limits.ts, which names what to do about it: never in a sentence of a screen's own. */
const OWN_LIMIT = [/Take one out before/, /already (?:has|holds) the most/, /needs at least "? ?\+/, /can show at most/, /as many (?:buttons|items|photos) as it/];
test("no screen has a limit's words of its own", () => {
  const found = FILES.filter((file) => !file.endsWith("/limits.ts")).flatMap((file) => readFileSync(join(ROOT, file), "utf8").split("\n").flatMap((line, at) => (OWN_LIMIT.some((words) => words.test(line)) ? [`${file}:${at + 1} ${line.trim().slice(0, 120)}`] : [])));
  assert.deepEqual(found, []);
});
