// A tool that is not strict comes back in more shapes than one: a key it did not use is left out, a number is written as text, a key nobody
// asked for is added. `inputOf` brings a call to its tool's whole shape in one place, and never fills in a value that would do something.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import { askTools, fits, inputOf, schemaOf, wholeInput, type Offer } from "./edit-mode/ask/tools.ts";
import { accessToken, callOf, makeOwnerRig, noteHeld, pageOf, RIG_SITE, toolsReply, userMessageOf, withHeld, type OwnerRig } from "./edit-mode-rig.ts";
import { seedFiles } from "./test-support.ts";

const all: Offer = { menu: true, style: true, files: true, catalog: true };
const first = askTools(all);
const plan = askTools(all, true);
type Input = Record<string, unknown>;

/** Calls as a model writes them when it leaves out what it does not use, with what each is brought to. */
const SHORT: [string, Input, Input][] = [
  ["set_photo", { photo: "p1", shows: "top" }, { photo: "p1", file: "", description: "", shows: "top" }],
  ["set_photo", { photo: "p1", file: "up000001" }, { photo: "p1", file: "up000001", description: "", shows: "same" }],
  ["add_section", { design: "prose/default", after: 2 }, { design: "prose/default", after: 2, words: [] }],
  ["add_section", { design: "prose/default", after: "2", words: [{ name: "heading", text: "Catering" }] }, { design: "prose/default", after: 2, words: [{ name: "heading", text: "Catering", target: "" }] }],
  ["section", { section: 2, do: "hide" }, { section: 2, do: "hide", to: 0, side: "none", design: "" }],
  ["section", { section: "2", do: "move", to: " 3 ", side: "after" }, { section: 2, do: "move", to: 3, side: "after", design: "" }],
  ["section", { section: 2, do: "design", design: "photo-left" }, { section: 2, do: "design", to: 0, side: "none", design: "photo-left" }],
  ["add_item", { list: "l1", words: [{ name: "question", text: "Do you deliver?" }] }, { list: "l1", words: [{ name: "question", text: "Do you deliver?", target: "" }] }],
  ["item", { list: "l1", item: 3, do: "remove" }, { list: "l1", item: 3, do: "remove", to: 0, side: "none" }],
  ["button", { do: "change", button: "b1", words: "Call us" }, { do: "change", section: 0, button: "b1", words: "Call us", goes_to: "", look: "same" }],
  ["button", { do: "remove", button: "b1" }, { do: "remove", section: 0, button: "b1", words: "", goes_to: "", look: "same" }],
  ["button", { do: "add", section: 1, words: "Call us", goes_to: "/contact" }, { do: "add", section: 1, button: "", words: "Call us", goes_to: "/contact", look: "same" }],
  ["add_doc", { kind: "team", name: "Sam", role: "Baker" }, { kind: "team", name: "Sam", start: "", end: "", place: "", role: "Baker", url: "", description: "", body: "" }],
  ["set_announcement", { do: "take_down" }, { do: "take_down", text: "", last_day: "" }],
  ["set_announcement", { do: "put_up", text: "Open late on Friday.", last_day: null }, { do: "put_up", text: "Open late on Friday.", last_day: "" }],
  ["set_closure", { do: "set", from: "2026-12-25", to: "2026-12-25", closed: true }, { do: "set", from: "2026-12-25", to: "2026-12-25", closed: true, opens: "", closes: "", announce: false }],
  ["set_closure", { do: "set", from: "2026-12-24", to: "2026-12-24", closes: "15:00" }, { do: "set", from: "2026-12-24", to: "2026-12-24", closed: false, opens: "", closes: "15:00", announce: false }],
  ["set_closure", { do: "remove", from: "2026-12-24", to: "2026-12-24" }, { do: "remove", from: "2026-12-24", to: "2026-12-24", closed: false, opens: "", closes: "", announce: false }],
  ["set_hours", { days: ["sunday"], closed: true }, { days: ["sunday"], closed: true, opens: "", closes: "" }],
  ["set_hours", { days: ["friday"], closes: "18:00" }, { days: ["friday"], closed: false, opens: "", closes: "18:00" }],
  ["set_menu", { page: "/about", do: "take_out" }, { page: "/about", do: "take_out", name: "", next_to: "", side: "none" }],
  ["leave_out", { what: "A shop.", kind: "build", why: "It is big." }, { what: "A shop.", kind: "build" }],
  ["ask_owner", { question: "Which day?" }, { question: "Which day?", choices: [] }],
];

test("a call that leaves out what it does not use, writes a number as text or adds a key of its own is brought to its tool's whole shape", () => {
  for (const [name, given, made] of SHORT) {
    const input = inputOf(first, name, given);
    assert.deepEqual(input, made, `${name} ${JSON.stringify(given)}`);
    assert.equal(fits(schemaOf(first, name), input), true, name);
    // What is whole already stays as it is, and what was given is never written over.
    assert.deepEqual(inputOf(first, name, made), made, name);
  }
  assert.deepEqual(inputOf(plan, "new_page", { name: "Catering", words: [{ name: "title", text: "Catering" }] }), { name: "Catering", title: "", description: "", menu: false, words: [{ name: "title", text: "Catering", target: "" }] });
  assert.deepEqual(inputOf(plan, "button", { do: "remove", button: "b1" }), { do: "remove", page: "", section: 0, button: "b1", words: "", goes_to: "", look: "same" });
});

/** Each is a call with one thing missing that nobody may choose for the owner, or a value that is not one. */
const REFUSED: [string, Input][] = [
  ["change_text", {}],
  ["change_text", { changes: [{ field: "f1" }] }], // no words would empty the line
  ["change_text", { changes: [{ text: "Hello" }] }],
  ["set_photo", { shows: "top" }],
  ["set_photo", { photo: "p1", description: "The oven" }], // a new photo that did not say which
  ["add_section", { after: 1, words: [] }],
  ["add_section", { design: "prose/default", words: [] }],
  ["add_section", { design: "prose/default", after: 1, words: [{ text: "Hello" }] }],
  ["section", { do: "hide" }],
  ["section", { section: 2 }],
  ["section", { section: 2, do: "move", to: 3 }], // above or below is not for us to pick
  ["section", { section: 2, do: "move", side: "after" }],
  ["section", { section: 2, do: "design" }],
  ["section", { section: 2, do: "delete" }],
  ["section", { section: "two", do: "hide" }],
  ["section", { section: 1.5, do: "hide" }],
  ["section", { section: null, do: "hide" }],
  ["add_item", { words: [] }],
  ["item", { item: 1, do: "remove" }],
  ["item", { list: "l1", do: "remove" }],
  ["item", { list: "l1", item: 1 }],
  ["button", { button: "b1", words: "Call us" }],
  ["button", { do: "change", words: "Call us" }],
  ["button", { do: "remove" }],
  ["button", { do: "add", words: "Call us", goes_to: "/contact" }],
  ["button", { do: "add", section: 1, words: "Call us" }],
  ["add_doc", { name: "Sam", role: "Baker" }],
  ["add_doc", { kind: "team", role: "Baker" }],
  ["doc", { do: "take_out" }],
  ["doc", { doc: "d1" }],
  ["set_announcement", { text: "Hello" }],
  ["set_closure", { do: "set", to: "2026-12-25", closed: true }],
  ["set_closure", { do: "set", from: "2026-12-25", closed: true }],
  ["set_closure", { do: "set", from: "2026-12-25", to: "2026-12-25" }], // closed, or other hours?
  ["set_hours", { closed: true }],
  ["set_hours", { days: ["friday"] }],
  ["set_hours", { days: ["friday"], closed: false }],
  ["set_social", { network: "instagram" }], // no address would take the link out
  ["set_social", { address: "https://instagram.com/x" }],
  ["set_menu", { do: "add" }],
  ["set_menu", { page: "/about" }],
  ["set_menu", { page: "/about", do: "rename" }],
  ["set_menu", { page: "/about", do: "move", next_to: "/" }],
  ["set_menu", { page: "/about", do: "move", side: "after" }],
  ["set_style", { what: "main_color" }],
  ["set_style", { value: "#112233" }],
  ["leave_out", { what: "A shop." }],
  ["leave_out", { kind: "build" }],
  ["ask_owner", { choices: ["Yes"] }],
  ["delete_site", {}],
];

test("a call without a thing it cannot go without stays refused, whatever else it holds", () => {
  for (const [name, given] of REFUSED) assert.equal(inputOf(first, name, given), undefined, `${name} ${JSON.stringify(given)}`);
  for (const given of [null, [], "x", 3, undefined]) assert.equal(inputOf(first, "section", given), undefined, JSON.stringify(given));
  assert.equal(inputOf(plan, "section", { section: 2, do: "hide" }), undefined, "in a plan a section is on a page");
  assert.equal(inputOf(plan, "button", { do: "add", section: 1, words: "Call us", goes_to: "/contact" }), undefined, "and so is a new button");
  assert.equal(inputOf(plan, "new_page", { title: "Catering" }), undefined);
});

test("every tool says what its call may leave out, and with nothing in it none is a call", () => {
  for (const tool of [...first, ...plan] as { name: string }[]) {
    assert.notEqual(wholeInput([tool], tool.name, {}), undefined, `${tool.name} is in the list`);
    assert.equal(inputOf([tool], tool.name, {}), undefined, `${tool.name} with nothing in it`);
  }
});

const home = JSON.stringify({
  path: "/",
  title: "Example Co",
  description: "A small shop that does things well.",
  status: "live",
  blocks: [
    { type: "hero", content: { title: "Things done well", intro: "A short line about the shop." } },
    { type: "prose", content: { heading: "Who we are", paragraphs: [{ text: "We have been here a while." }] } },
    { type: "closing-cta", content: { heading: "Say hello", action: { label: "Get in touch", href: "/contact" } } },
  ],
});
const rig = () => makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": home }, { ai: {}, strictKv: true });
async function send(r: OwnerRig, path: string, body: unknown): Promise<AskAnswer> {
  r.t.kv.resetRequest();
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" };
  const response = await r.handle(new Request(`${RIG_SITE}/owner/edit/${path}`, { method: "POST", headers, body: JSON.stringify(withHeld(r, path, body)) }));
  return noteHeld(r, (await response.json()) as AskAnswer);
}
const ask = (r: OwnerRig, words: string): Promise<AskAnswer> => (r.clock.advance(20_000), send(r, "ask", { page: "/", block: null, ask: words }));
const headline = (body: unknown): string => String(/"id":"(f\d+)"[^{}]*"words":"Things done well/.exec(userMessageOf(body))?.[1]);

test("one call that does not fit is named, and the others in the same reply are still done", async () => {
  const r = await rig();
  r.queue.push((body) =>
    toolsReply([
      ["section", { section: "2", do: "hide", reason: "The owner asked." }],
      ["section", { section: 3, do: "move", to: 1 }],
      ["button", { do: "change", button: (pageOf(body).sections[2].buttons as { button: string }[])[0].button, words: "Call us" }],
      ["change_text", { changes: [{ field: headline(body), text: "Done well" }] }],
    ]),
  );
  const said = await ask(r, "hide who we are, move the end, shorten the headline and rename the button");
  assert.equal(said.outcome, "say-back", JSON.stringify(said));
  assert.deepEqual(said.lines, ["Hide “Who we are”", "The button “Get in touch”: says “Call us”", "Headline on Home: “Done well”"]);
  assert.deepEqual(said.left?.map((part) => part.what), ["A change I did not understand."]);
  const done = await send(r, "ask/do", {});
  assert.equal(done.outcome, "partial", JSON.stringify(done));
  assert.equal(done.count, 3);
});

test("a question without its choices, and a big job without what it does not use, are read as they were meant", async () => {
  const r = await rig();
  r.queue.push(() => toolsReply([["ask_owner", { question: "Which day do you mean?" }]]));
  const asked = await ask(r, "close for the holiday");
  assert.deepEqual([asked.outcome, asked.question, asked.choices], ["question", "Which day do you mean?", []]);
  r.queue.push(() => toolsReply([["size_up", { size: "medium", understood: ["You want it friendlier."], pages: ["/"], reason: "Many lines." }]]));
  assert.equal((await ask(r, "make it all friendlier")).outcome, "say-back");
  // Without a size, or without what it understood, it says nothing: that is no answer.
  for (const short of [{ understood: ["You want it friendlier."] }, { size: "medium" }]) {
    r.queue.push(() => toolsReply([["size_up", short]]));
    assert.equal((await ask(r, "make it all friendlier")).outcome, "unusable");
  }
  r.queue.push(() => toolsReply([callOf.section({ section: 2 }), ["ask_owner", {}]]));
  assert.equal((await ask(r, "hide who we are")).outcome, "unusable", "a question that cannot be read stops the rest: something was missing");
});
