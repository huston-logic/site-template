// The ask line's free commands (build 11): the matcher that runs in the browser, evaluated here from the same string.
import assert from "node:assert/strict";
import { test } from "node:test";
import { EDIT_SCRIPT } from "./edit-mode/script.ts";
import { FREE_SCRIPT, type FreeCommand } from "./edit-mode/free-commands.ts";

type Match = (text: string, pages: { path: string; name: string }[]) => FreeCommand | null;
const freeMatch = new Function(`${FREE_SCRIPT}\nreturn freeMatch;`)() as Match;
const PAGES = [
  { path: "/", name: "Home" },
  { path: "/about", name: "About us" },
  { path: "/contact", name: "Contact" },
  { path: "/events", name: "Events (new, not published)" },
];

test("undo and redo, in the ways an owner says them", () => {
  for (const words of ["undo", "Undo.", "  UNDO  ", "undo that", "Undo it!", "please undo", "undo please", "Undo the last change", "undo last change"]) {
    assert.deepEqual(freeMatch(words, PAGES), { cmd: "undo" }, words);
  }
  for (const words of ["redo", "Redo that", "redo it please", "Redo the last change"]) assert.deepEqual(freeMatch(words, PAGES), { cmd: "redo" }, words);
});

test("hide, show again, move up, move down and take out", () => {
  for (const words of ["hide", "hide this", "Hide this section", "hide it", "hide that, please"]) assert.deepEqual(freeMatch(words, PAGES), { cmd: "hide" }, words);
  for (const words of ["show it again", "Show this again", "show again", "show this section again", "unhide this"]) assert.deepEqual(freeMatch(words, PAGES), { cmd: "show" }, words);
  for (const words of ["move up", "Move this up", "move this section up", "move it up!"]) assert.deepEqual(freeMatch(words, PAGES), { cmd: "up" }, words);
  for (const words of ["move down", "move this down", "move this section down"]) assert.deepEqual(freeMatch(words, PAGES), { cmd: "down" }, words);
  for (const words of ["take this out", "Take it out", "take out this", "remove this", "Remove this section", "take this section out", "please remove it"]) assert.deepEqual(freeMatch(words, PAGES), { cmd: "remove" }, words);
});

test("a page is switched to only by a name the site has; punctuation, case and 'the ... page' do not matter", () => {
  assert.deepEqual(freeMatch("switch to About us", PAGES), { cmd: "page", path: "/about" });
  assert.deepEqual(freeMatch("Go to the contact page", PAGES), { cmd: "page", path: "/contact" });
  assert.deepEqual(freeMatch("go to the Contact page, please!", PAGES), { cmd: "page", path: "/contact" });
  assert.deepEqual(freeMatch("switch to home", PAGES), { cmd: "page", path: "/" });
  assert.deepEqual(freeMatch("switch to events", PAGES), { cmd: "page", path: "/events" });
  assert.equal(freeMatch("switch to pricing", PAGES), null, "a name the site does not have goes to the AI");
  assert.equal(freeMatch("go to the about page", []), null);
  assert.equal(freeMatch("switch to home", undefined as unknown as []), null);
});

test("anything else goes to the AI", () => {
  for (const words of [
    "make the headline shorter",
    "add an events page",
    "show me something friendlier",
    "undo the headline change and make it punchier",
    "hide the second paragraph",
    "move the button up a little",
    "remove the phone number",
    "take a look at the footer",
    "",
    "   ",
    "?!",
    "show",
  ]) {
    assert.equal(freeMatch(words, PAGES), null, JSON.stringify(words));
  }
});

test("the matcher ships inside the editor's script, and the script is still free of backticks and dollar-brace", () => {
  assert.ok(EDIT_SCRIPT.includes("function freeMatch(text, pages)"));
  assert.ok(!FREE_SCRIPT.includes("`") && !FREE_SCRIPT.includes("${"));
});
