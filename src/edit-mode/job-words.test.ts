import assert from "node:assert/strict";
import { test } from "node:test";
import { JOB_WORDS, jobIn, jobWordsSource } from "./job-words.ts";
import { JOBS } from "./jobs.ts";

const all = JOBS.map((job) => job.id);

/** One row of the table each, in its order: sentences that must land on that row's job. */
const SAID: readonly (readonly [string, readonly string[]])[] = [
  ["social-links", ["We have a new Instagram page", "our facebook changed", "add our social media"]],
  ["closed-day", ["We're closed Friday", "closed for a staff party", "is the shop closed on the page"]],
  ["hiring", ["We're hiring", "we want to hire a baker"]],
  ["add-review", ["add a review from Google", "a customer said something nice", "new testimonial"]],
  ["search-text", ["how we look on Google"]],
  ["new-page", ["I want a new page about our classes", "can you add a page", "we need another page", "create a catering page"]],
  ["special-offer", ["run a holiday offer", "10% off deal", "a sale on bread"]],
  ["change-price", ["the price of the class went up", "bread costs 8 dollars now", "change what it cost"]],
  ["add-video", ["put a video of the class up", "a link to a video"]],
  ["swap-photo", ["a better photo of the team", "change the picture"]],
  ["logo-colors", ["our logo", "change the color of the menu", "different colours"]],
  ["add-event", ["We have a new class", "an event on Saturday", "bread workshop coming up", "holiday event"]],
  ["write-post", ["share some news", "write a post", "an article about rye"]],
  ["menu-links", ["rename Home in the menu", "a link at the top"]],
  ["team-member", ["we hired Sam", "someone joined the team", "a new baker", "the staff changed"]],
  ["areas-served", ["we now deliver to Riverside", "a new town"]],
  ["closed-day", ["we're off for the holiday", "holidays"]],
  ["regular-hours", ["new hours", "we open at 7 now", "we close at five"]],
];

test("every row of the table is reached by everyday words", () => {
  assert.deepEqual(JOB_WORDS.map(([, id]) => id), SAID.map(([id]) => id));
  SAID.forEach(([id, sentences], row) => {
    for (const said of sentences) assert.equal(jobIn(said, all), id, `row ${row + 1}: ${said}`);
    // Its first sentence is this row's own, whatever stands above it.
    assert.ok(sentences.some((said) => JOB_WORDS[row][0].test(said)), `row ${row + 1} matches none of its own`);
  });
});

test("words that name no job stay unmatched", () => {
  for (const said of ["make the page friendlier", "make the whole page friendlier", "make everything feel like spring", "Example Bakery", ""]) assert.equal(jobIn(said, all), null, said);
});

test("a job this site cannot do is passed over for the next one the words name", () => {
  assert.equal(jobIn("a photo for our news", all), "swap-photo");
  assert.equal(jobIn("a photo for our news", all.filter((id) => id !== "swap-photo")), "write-post");
  assert.equal(jobIn("a photo", []), null);
});

test("every row names a job there is, and the demo's script holds the same table", () => {
  for (const [, id] of JOB_WORDS) assert.ok(all.includes(id), id);
  const table = new Function(`return ${jobWordsSource()};`)() as [RegExp, string][];
  assert.deepEqual(table.map(([words, id]) => [words.source, words.flags, id]), JOB_WORDS.map(([words, id]) => [words.source, words.flags, id]));
});
