// The one list of what an owner can do (src/edit-mode/abilities.ts) against the draft code's own lists: a tap that is on no entry, or an
// entry that says neither how the busy owner proves it nor why it does not, fails here.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ABILITIES, abilitiesFor } from "../../src/edit-mode/abilities.ts";
import { NEW_SPOT } from "../../src/edit-mode/spots.ts";
import { STEP_TOOLS, askTools } from "./edit-mode/ask/tools.ts";
import { POINTER_FAMILIES } from "./edit-mode/drafts.ts";
import { FREE_SCRIPT } from "./edit-mode/free-commands.ts";
import { ASK_POSTS } from "./edit-mode/ask/routes.ts";
import { POSTS } from "./edit-mode/routes.ts";
import { PLACE_KINDS } from "./edit-mode/own-rules.ts";
import { DRAFT_BODY, FAMILY_TAPS, NOT_TAPS, TAP_KEYS, TAP_ROUTES, carriedBy, tapKeyOf } from "./edit-mode/tap-keys.ts";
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

test("whatever an owner can tap, they can ask for: a tool that exists, words that need no AI, or a reason of at least 20 letters", () => {
  const offered = [...askTools({ menu: true, style: true, files: true, catalog: true }), ...askTools({ menu: true, style: true, files: true, catalog: true }, true)] as { name: string; input_schema: { properties: { do?: { enum: string[] } } } }[];
  const freeMatch = new Function(`${FREE_SCRIPT}\nreturn freeMatch;`)() as (words: string, pages: unknown[]) => unknown;
  for (const { id, ask } of ABILITIES) {
    if ("never" in ask) assert.ok(ask.never.length >= 20, `${id}: say why the AI never does it.`);
    else if ("free" in ask) assert.ok(freeMatch(ask.free, []), `${id}: "${ask.free}" is not a plain command (free-commands.ts)`);
    else {
      const found = offered.find((entry) => entry.name === ask.tool);
      assert.ok(found, `${id}: no tool is called ${ask.tool} (ask/tools.ts)`);
      const does = found.input_schema.properties.do?.enum;
      assert.equal(ask.does !== undefined, does !== undefined, `${id}: say which of ${ask.tool}'s own words it is`);
      if (ask.does !== undefined) assert.ok(does?.includes(ask.does), `${id}: ${ask.tool} has no "${ask.does}"`);
    }
  }
  // And every tool that changes something is on the list, so a tool with no tap behind it is seen.
  const used = ABILITIES.flatMap(({ ask }) => ("tool" in ask ? [ask.tool] : []));
  assert.deepEqual(STEP_TOOLS.filter((name) => !used.includes(name)), []);
});

test("every route that takes a post is a tap, or says why it is not", () => {
  const known = [...TAP_ROUTES, ...Object.keys(NOT_TAPS)];
  assert.deepEqual([...POSTS].filter((route) => !known.includes(route)), [], "A new route: put it in TAP_ROUTES or NOT_TAPS (worker/editor/edit-mode/tap-keys.ts).");
  assert.deepEqual(known.filter((route) => !POSTS.has(route)), []);
  // An ask lands through the same draft methods as the taps.
  assert.ok([...ASK_POSTS].every((route) => route === "ask" || route.startsWith("ask/")));
});

const sourceOf = (file: string): string => readFileSync(new URL(`./edit-mode/${file}`, import.meta.url), "utf8");

test("the draft takes a pointer only through the table the taps are read from", () => {
  assert.deepEqual(Object.keys(FAMILY_TAPS).sort(), Object.keys(POINTER_FAMILIES).sort(), "name the taps of the new kind of pointer in FAMILY_TAPS (worker/editor/edit-mode/tap-keys.ts)");
  for (const [family, taps] of Object.entries(FAMILY_TAPS)) assert.ok(taps.length > 0, family);
  const drafts = sourceOf("drafts.ts");
  const locate = /^function locate\([\s\S]*?^}/m.exec(drafts)?.[0] ?? "";
  assert.ok(locate.includes("POINTER_FAMILIES"));
  assert.deepEqual(locate.match(/\bif\b/g), ["if"], "`locate` only goes through POINTER_FAMILIES: a new kind of pointer is an entry there, never a branch here");
  const table = /^export const POINTER_FAMILIES = [\s\S]*?^} satisfies/m.exec(drafts)?.[0] ?? "";
  for (const [, name] of drafts.matchAll(/^(?:async )?(?:function|const) (locate[A-Z]\w*)/gm)) {
    const inside = ["locateBody", "locateLogo"].includes(name);
    assert.ok(inside || table.includes(name), `${name} answers for a pointer but is not in POINTER_FAMILIES (drafts.ts)`);
  }
});

test("every option of the draft route is named, with the tap it is", () => {
  const route = /case "draft":[\s\S]*?case "closure":/.exec(sourceOf("routes.ts"))?.[0] ?? "";
  const read = [...new Set([...route.matchAll(/\bbody\.(\w+)|"(\w+)" in body/g)].map((match) => match[1] ?? match[2]))];
  assert.deepEqual(read.sort(), Object.keys(DRAFT_BODY).sort(), "name it in DRAFT_BODY (worker/editor/edit-mode/tap-keys.ts), with its tap or null");
});

test("a pointer that is not on the list is never given a name", () => {
  assert.equal(tapKeyOf("/", "/blocks/2/content/items/0/title", "text"), "set section text");
  assert.equal(tapKeyOf("/", "/blocks/2/content/items/0/hidden"), "set listed hidden");
  assert.equal(tapKeyOf("settings:pricing", "/exact/a-ring"), "set pricing /exact/<piece>");
  assert.throws(() => tapKeyOf("settings:business", "/founder"), /not on the list of taps/);
});

test("every kind of place is a row of the Where it goes screen, and every row is a kind of place", () => {
  const screen = /function whereView\(opts\) \{[\s\S]*?\n {2}\}\n/.exec(sourceOf("layers/buttons.ts"))?.[0] ?? "";
  const rows = [...screen.matchAll(/(?:choice\(host, "[^"]+", |^ {4}reach\()"(\w+)"/gm)].map((match) => match[1]);
  const kinds: Record<string, string> = { spot: "spot", demo: "demo", call: "phone", email: "email", file: "file", booking: "booking" };
  // The pages are a group of their own, and a website is the box for an address. The number's and the email's rows are drawn by one function (`reach`).
  assert.deepEqual([...rows.map((row) => kinds[row] ?? row), "page", "website"].sort(), [...PLACE_KINDS].sort());
});

test("what a value carries: where a button goes, and the marks in words", () => {
  for (const [href, tap] of [["/about", "page"], ["/about#hours", "spot"], ["/?try-it", "demo"], ["tel:+13035550142", "phone"], ["mailto:a@b.co", "email"], ["upload:abcd1234", "file"], ["/files/a-b.pdf", "file"], ["https://example.com", "website"], ["@booking", "booking"]]) assert.deepEqual(carriedBy("/blocks/1/content/action/href", href), [`goes to ${tap}`]);
  assert.deepEqual(carriedBy("/blocks/1/content/action/href", null, true), ["goes to spot"]);
  assert.deepEqual(carriedBy("/x", "**a** *b* ==c==\n- [d](/e) [f](https://g.co)").sort(), ["mark accent", "mark bold", "mark italic", "mark link to page", "mark link to website", "mark list"]);
  assert.deepEqual(carriedBy("/x", "a\nb"), ["mark newline"]);
  // A link in words says each kind of place, a new spot and an owner's own file among them.
  for (const [href, tap] of [["/about", "page"], [`/about#${NEW_SPOT}`, "spot"], ["/?try-it", "demo"], ["tel:+13035550142", "phone"], ["mailto:a@b.co", "email"], ["upload:abcd1234", "file"], ["https://example.com", "website"], ["@booking", "booking"]]) assert.deepEqual(carriedBy("/x", `[d](${href})`), [`mark link to ${tap}`]);
});
