// The one list of what an owner can do (src/edit-mode/abilities.ts) against the draft code's own lists: a tap that is on no entry, or an
// entry that says neither how the busy owner proves it nor why it does not, fails here.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ABILITIES, abilitiesFor } from "../../src/edit-mode/abilities.ts";
import { ASK_POSTS, POSTS } from "./edit-mode/routes.ts";
import { LOCATORS, NOT_TAPS, TAP_KEYS, TAP_ROUTES, tapKeyOf } from "./edit-mode/tap-keys.ts";
import { BY_CHAT } from "./busy-owner/recipes.ts";
import { SESSIONS, SESSION_NAMES, recipesAsked } from "./busy-owner/session.ts";

const HOW = "Add it to src/edit-mode/abilities.ts, with a recipe in worker/editor/busy-owner/recipes.ts or the reason it has none.";

test("every tap the draft code takes is on the list of abilities", () => {
  assert.deepEqual(TAP_KEYS.filter((key) => abilitiesFor(key).length === 0), [], HOW);
  assert.deepEqual(ABILITIES.flatMap((ability) => ability.tap.filter((key) => !TAP_KEYS.includes(key))), [], "These taps are not in the draft code any more.");
});

test("every ability has a recipe that exists, or a reason of at least 20 letters", () => {
  for (const ability of ABILITIES) {
    assert.ok(ability.tap.length > 0 && ability.does.length > 0, ability.id);
    if ("none" in ability.busy) assert.ok(ability.busy.none.length >= 20, `${ability.id}: say why the busy owner never does it.`);
  }
  assert.equal(new Set(ABILITIES.map((ability) => ability.id)).size, ABILITIES.length, "two abilities share an id");
  for (const session of SESSION_NAMES) {
    const played = SESSIONS[session].map(([name]) => name);
    assert.deepEqual(recipesAsked(session).filter((name) => !played.includes(name)), [], `the ${session} session has no recipe of this name (recipes.ts, SESSIONS)`);
    assert.deepEqual(played.filter((name) => name !== BY_CHAT && !recipesAsked(session).includes(name)), [], `no ability asks the ${session} session for this recipe`);
  }
});

test("every route that takes a post is a tap, or says why it is not", () => {
  const known = [...TAP_ROUTES, ...Object.keys(NOT_TAPS)];
  assert.deepEqual([...POSTS].filter((route) => !known.includes(route)), [], "A new route: put it in TAP_ROUTES or NOT_TAPS (worker/editor/edit-mode/tap-keys.ts).");
  assert.deepEqual(known.filter((route) => !POSTS.has(route)), []);
  // An ask lands through the same draft methods as the taps.
  assert.ok([...ASK_POSTS].every((route) => route === "ask" || route.startsWith("ask/")));
});

test("a new kind of pointer in the draft code is put on the list", () => {
  const source = readFileSync(new URL("./edit-mode/drafts.ts", import.meta.url), "utf8");
  const found = [...source.matchAll(/^function (locate\w*)\(/gm)].map((match) => match[1]);
  assert.deepEqual(found.sort(), Object.keys(LOCATORS).sort(), "drafts.ts has a new locate function: add its pointers to TAP_KEYS and its name to LOCATORS (worker/editor/edit-mode/tap-keys.ts).");
});

test("a pointer that is not on the list is never given a name", () => {
  assert.equal(tapKeyOf("/", "/blocks/2/content/items/0/title", "text"), "set section text");
  assert.equal(tapKeyOf("/", "/blocks/2/content/items/0/hidden"), "set list-item hidden");
  assert.equal(tapKeyOf("settings:pricing", "/exact/a-ring"), "set pricing /exact/<piece>");
  assert.throws(() => tapKeyOf("settings:business", "/founder"), /not on the list of taps/);
});
