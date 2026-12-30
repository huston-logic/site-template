// The ask line's free commands (build 11): the matcher that runs in the browser, evaluated here from the same string.
import assert from "node:assert/strict";
import { test } from "node:test";
import { EDIT_SCRIPT } from "./edit-mode/script.ts";
import { FREE_SCRIPT, type FreeCommand } from "./edit-mode/free-commands.ts";

type Match = (text: string, pages: { path: string; name: string }[], parts?: { key: string; hidden: boolean; names: string[] }[]) => FreeCommand | null;
const freeMatch = new Function(`${FREE_SCRIPT}\nreturn freeMatch;`)() as Match;
const PAGES = [
  { path: "/", name: "Home" },
  { path: "/about", name: "About us" },
  { path: "/contact", name: "Contact" },
  { path: "/events", name: "Events (new, not published)" },
];

test("undo and redo, in the ways an owner says them", () => {
  for (const words of ["undo", "Undo.", "  UNDO  ", "undo that", "Undo it!", "please undo", "undo please", "Undo the last change", "undo last change", "actually undo that", "Oh no, can you undo it?", "ok undo that please", "take that back", "undo what you just did"]) {
    assert.deepEqual(freeMatch(words, PAGES), { cmd: "undo" }, words);
  }
  for (const words of ["undo the closing", "undo that and hide the menu", "no"]) assert.equal(freeMatch(words, PAGES), null, words);
  for (const words of ["redo", "Redo that", "redo it please", "Redo the last change"]) assert.deepEqual(freeMatch(words, PAGES), { cmd: "redo" }, words);
});

test("a new conversation, in the ways an owner says it, and never a page to do over", () => {
  for (const words of ["start over", "Start over please", "start again", "Start a new conversation", "new chat", "can we start this conversation over?", "Could we start over?", "let's start again", "clear the chat"]) {
    assert.deepEqual(freeMatch(words, PAGES), { cmd: "start-over" }, words);
  }
  for (const words of ["start the page over", "start this page over", "start over with the headline", "start a conversation with our customers", "add a chat"]) assert.equal(freeMatch(words, PAGES), null, words);
});

test("the page as visitors will see it, when that is the whole message", () => {
  for (const words of ["preview", "Preview it", "preview the page", "Preview my changes", "show me a preview", "show it as visitors will see it", "Show it as visitors will see it.", "see it as visitors will", "show me the page as visitors will see it", "Can you show me what visitors will see?", "show me how a visitor sees it", "let me see it like customers do"]) {
    assert.deepEqual(freeMatch(words, PAGES), { cmd: "visitors" }, words);
  }
  for (const words of ["preview the new headline", "add a preview of our menu", "tell visitors what they will see", "show visitors the menu", "show the menu as a list", "show it to visitors again", "see what people say about us", "make a preview"]) assert.equal(freeMatch(words, PAGES), null, words);
});

test("hide, show again, move up, move down and take out", () => {
  for (const words of ["hide", "hide this", "Hide this section", "hide it", "hide that, please"]) assert.deepEqual(freeMatch(words, PAGES), { cmd: "hide" }, words);
  for (const words of ["show it again", "Show this again", "show again", "show this section again", "unhide this"]) assert.deepEqual(freeMatch(words, PAGES), { cmd: "show" }, words);
  for (const words of ["move up", "Move this up", "move this section up", "move it up!"]) assert.deepEqual(freeMatch(words, PAGES), { cmd: "up" }, words);
  for (const words of ["move down", "move this down", "move this section down"]) assert.deepEqual(freeMatch(words, PAGES), { cmd: "down" }, words);
  for (const words of ["take this out", "Take it out", "take out this", "remove this", "please remove it"]) assert.deepEqual(freeMatch(words, PAGES), { cmd: "remove" }, words);
  for (const words of ["Remove this section", "take this section out", "delete section"]) assert.deepEqual(freeMatch(words, PAGES), { cmd: "remove", section: true }, words);
});

test("a button is taken out by its words, or as the one that was tapped", () => {
  for (const words of ["remove this button", "Take this button out", "take away the button", "please delete that button", "Get rid of this button.", "remove the button"]) assert.deepEqual(freeMatch(words, PAGES), { cmd: "button-out", name: "" }, words);
  for (const words of ["take away the Order a cake button", "Remove the \u201cOrder a cake\u201d button", "remove order a cake button", "delete the Order a cake button, please", "take the Order a cake button out"]) assert.deepEqual(freeMatch(words, PAGES), { cmd: "button-out", name: "order a cake" }, words);
  for (const words of ["remove the button and make the headline shorter", "add a button", "change this button", "take out the button that goes to the shop"]) assert.equal(freeMatch(words, PAGES), null, words);
});

const part = (key: string, heading: string, title: string, hidden = false) => ({ key, hidden, names: [heading, title] });
const PARTS = [part("0", "Fresh bread daily", "Hero"), part("1", "From the blog", "Latest posts"), part("2", "What clients said", "Testimonials"), part("3", "Questions about cakes", "Questions and answers"), part("4", "Questions about bread", "Questions and answers")];
const withHidden = (key: string) => PARTS.map((entry) => ({ ...entry, hidden: entry.key === key }));

test("a part of the page is hidden by its name, when exactly one fits", () => {
  for (const words of ["hide the blog part", "hide From the blog", "Hide the From the blog section", "Hide the part \u201cFrom the blog\u201d for now", "hide the latest posts", "please hide the bit from the blog"]) assert.deepEqual(freeMatch(words, PAGES, PARTS), { cmd: "hide", key: "1" }, words);
  assert.deepEqual(freeMatch("hide the questions about cakes", PAGES, PARTS), { cmd: "hide", key: "3" });
  // Two that fit, none that does, or only some of the words with nothing to say a part is meant: the words go on as before.
  for (const words of ["hide the questions part", "hide the questions and answers", "hide the video part", "hide the blog", "hide bread", "hide the second paragraph", "hide the part", "hide the blog part and make the headline shorter"]) assert.equal(freeMatch(words, PAGES, PARTS), null, words);
  assert.equal(freeMatch("hide the blog part", PAGES), null);
  assert.equal(freeMatch("hide From the blog", PAGES, withHidden("1")), null, "it is hidden already");
  assert.equal(freeMatch("hide the blog part", PAGES, [part("0", "Blog", "Text section", true), part("1", "From the blog", "Latest posts")]), null, "the one of that name is hidden already, so the other is never guessed");
});

test("a hidden part is brought back by its name, and one that shows is never touched", () => {
  for (const words of ["bring the blog back", "show From the blog again", "Bring back the blog part", "unhide from the blog", "show the blog section", "bring the blog section back, please"]) assert.deepEqual(freeMatch(words, PAGES, withHidden("1")), { cmd: "show", key: "1" }, words);
  for (const words of ["bring the blog back", "show From the blog again", "show me something friendlier", "bring back the old headline"]) assert.equal(freeMatch(words, PAGES, PARTS), null, words);
  assert.equal(freeMatch("show me the blog", PAGES, withHidden("1")), null);
  assert.deepEqual(freeMatch("show this again", PAGES, withHidden("1")), { cmd: "show" });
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
  assert.ok(EDIT_SCRIPT.includes("function freeMatch(text, pages, parts)"));
  assert.ok(!FREE_SCRIPT.includes("`") && !FREE_SCRIPT.includes("${"));
});
