// A tool that is not strict comes back in more shapes than one: a key it did not use is left out, a number is written as text, a key nobody
// asked for is added. `inputOf` brings a call to its tool's whole shape in one place, never fills in a value that would do something, and never
// drops one that says something.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import type { AskMap } from "./edit-mode/ask/context.ts";
import { readCalls } from "./edit-mode/ask/steps.ts";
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
  ["add_doc", { kind: "team", name: "Sam", role: "Baker" }, { kind: "team", name: "Sam", start: "", end: "", place: "", role: "Baker", url: "", description: "", body: "", photo: "", photo_shows: "" }],
  ["set_announcement", { do: "take_down" }, { do: "take_down", text: "", last_day: "same" }],
  ["set_announcement", { do: "put_up", text: "Open late on Friday.", last_day: null }, { do: "put_up", text: "Open late on Friday.", last_day: "same" }],
  ["set_announcement", { do: "put_up", text: "Open late on Friday.", last_day: "" }, { do: "put_up", text: "Open late on Friday.", last_day: "" }],
  ["set_closure", { do: "set", from: "2026-12-25", to: "2026-12-25", closed: true }, { do: "set", from: "2026-12-25", to: "2026-12-25", closed: true, opens: "", closes: "", announce: false }],
  ["set_closure", { do: "set", from: "2026-12-24", to: "2026-12-24", closes: "15:00" }, { do: "set", from: "2026-12-24", to: "2026-12-24", closed: false, opens: "usual", closes: "15:00", announce: false }],
  ["set_closure", { do: "set", from: "2026-12-24", to: "2026-12-24", opens: "11:00", closes: null }, { do: "set", from: "2026-12-24", to: "2026-12-24", closed: false, opens: "11:00", closes: "usual", announce: false }],
  // Written as "", a time changes and was not said: it is asked for.
  ["set_closure", { do: "set", from: "2026-12-24", to: "2026-12-24", opens: "11:00", closes: "" }, { do: "set", from: "2026-12-24", to: "2026-12-24", closed: false, opens: "11:00", closes: "", announce: false }],
  ["set_closure", { do: "set", from: "2026-12-24", to: "2026-12-24", opens: "usual" }, { do: "set", from: "2026-12-24", to: "2026-12-24", closed: false, opens: "usual", closes: "", announce: false }],
  ["set_closure", { do: "remove", from: "2026-12-24", to: "2026-12-24" }, { do: "remove", from: "2026-12-24", to: "2026-12-24", closed: false, opens: "", closes: "", announce: false }],
  ["set_hours", { days: ["sunday"], closed: true }, { days: ["sunday"], closed: true, opens: "usual", closes: "usual" }],
  // "true" and "false" written as text are read first, so what may be left out goes by them.
  ["set_hours", { days: ["sunday"], closed: "true" }, { days: ["sunday"], closed: true, opens: "usual", closes: "usual" }],
  ["set_closure", { do: "set", from: "2026-12-25", to: "2026-12-25", closed: "True", announce: "false" }, { do: "set", from: "2026-12-25", to: "2026-12-25", closed: true, opens: "", closes: "", announce: false }],
  // "" where a word of a list, a number, yes or no, or a list belongs is a key left out.
  ["section", { section: 2, do: "hide", to: "", side: " ", design: "" }, { section: 2, do: "hide", to: 0, side: "none", design: "" }],
  ["add_section", { design: "prose/default", after: 2, words: "" }, { design: "prose/default", after: 2, words: [] }],
  ["button", { do: "remove", button: "b1", section: "", look: "" }, { do: "remove", section: 0, button: "b1", words: "", goes_to: "", look: "same" }],
  ["set_closure", { do: "set", from: "2026-12-25", to: "2026-12-25", closed: true, announce: "" }, { do: "set", from: "2026-12-25", to: "2026-12-25", closed: true, opens: "", closes: "", announce: false }],
  ["set_hours", { days: ["friday"], closes: "18:00" }, { days: ["friday"], closed: false, opens: "usual", closes: "18:00" }],
  ["set_menu", { page: "/about", do: "take_out" }, { page: "/about", do: "take_out", name: "", next_to: "", side: "none" }],
  // A key the tool does not have, and that says nothing or only comments, goes.
  ["section", { section: 2, do: "hide", reason: "Asked.", note: "x", explanation: "x", comment: "x", thought: "x" }, { section: 2, do: "hide", to: 0, side: "none", design: "" }],
  ["section", { section: 2, do: "hide", words: "", after: 0, closed: false, items: [], target: null }, { section: 2, do: "hide", to: 0, side: "none", design: "" }],
  ["change_text", { changes: [{ field: "f1", text: "Hi", reason: "Shorter." }] }, { changes: [{ field: "f1", text: "Hi" }] }],
  // These three change nothing, so what they say is kept whatever comes with it.
  ["leave_out", { what: "A shop.", kind: "build", why: "It is big." }, { what: "A shop.", name: "", kind: "build", page: "", instead: "" }],
  ["leave_out", { what: "A shop." }, { what: "A shop.", name: "", kind: "person", page: "", instead: "" }],
  ["leave_out", { what: "A shop.", kind: "huston" }, { what: "A shop.", name: "", kind: "person", page: "", instead: "" }],
  ["ask_owner", { question: "Which day?", why: "Two fit." }, { question: "Which day?", choices: [] }],
  ["ask_owner", { question: "Which day?" }, { question: "Which day?", choices: [] }],
];

test("a call that leaves out what it does not use, writes a number as text or adds a comment is brought to its tool's whole shape", () => {
  for (const [name, given, made] of SHORT) {
    const input = inputOf(first, name, given);
    assert.deepEqual(input, made, `${name} ${JSON.stringify(given)}`);
    assert.equal(fits(schemaOf(first, name), input), true, name);
    // What is whole already stays as it is, and what was given is never written over.
    assert.deepEqual(inputOf(first, name, made), made, name);
  }
  assert.deepEqual(inputOf(plan, "new_page", { name: "Catering", words: [{ name: "title", text: "Catering" }] }), { name: "Catering", title: "", description: "", menu: false, words: [{ name: "title", text: "Catering", target: "" }], photo: "", photo_shows: "" });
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
  ["leave_out", { kind: "build" }],
  ["ask_owner", { choices: ["Yes"] }],
  ["delete_site", {}],
  // "" where it cannot be left out is not a value.
  ["section", { section: "", do: "hide" }],
  ["section", { section: 2, do: "" }],
  ["section", { section: 2, do: "move", to: 3, side: "" }],
  ["add_section", { design: "prose/default", after: " " }],
  ["set_hours", { days: "", closed: true }],
  ["set_closure", { do: "set", from: "2026-12-25", to: "2026-12-25", closed: "" }],
  ["set_closure", { do: "set", from: "2026-12-25", to: "2026-12-25", closed: "yes" }],
  // A key the tool does not have that says something: done without it, the call would do less, or other, than was said.
  ["set_announcement", { do: "put_up", message: "Closed Monday", last_day: "2027-01-04" }],
  ["button", { do: "change", button: "b1", words: "Call us", href: "tel:+13035550100" }],
  ["section", { section: 2, do: "hide", until: "2027-01-04" }],
  ["item", { list: "l1", item: 1, do: "hide", items: [2] }],
  ["set_closure", { do: "set", from: "2026-12-25", to: "2026-12-25", closed: true, yearly: true }],
  ["set_closure", { do: "set", from: "2026-12-25", to: "2026-12-25", closed: true, weeks: 2 }],
  ["add_item", { list: "l1", words: [{ name: "question", text: "Do you deliver?", link: "/contact" }] }],
  ["change_text", { changes: [{ field: "f1", text: "Hi", link: "/contact" }] }],
];

test("a call without a thing it cannot go without stays refused, whatever else it holds", () => {
  for (const [name, given] of REFUSED) assert.equal(inputOf(first, name, given), undefined, `${name} ${JSON.stringify(given)}`);
  for (const given of [null, [], "x", 3, undefined]) assert.equal(inputOf(first, "section", given), undefined, JSON.stringify(given));
  assert.equal(inputOf(plan, "section", { section: 2, do: "hide" }), undefined, "in a plan a section is on a page");
  assert.equal(inputOf(plan, "button", { do: "add", section: 1, words: "Call us", goes_to: "/contact" }), undefined, "and so is a new button");
  assert.equal(inputOf(plan, "new_page", { title: "Catering" }), undefined);
});

test("every tool says what its call may leave out, and with nothing in it none is a call", () => {
  // take_back is whole by its name: there is one last answer to take back.
  assert.deepEqual(inputOf(first, "take_back", {}), {});
  for (const tool of ([...first, ...plan] as { name: string }[]).filter(({ name }) => name !== "take_back")) {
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

test("a key the tool does not have is not dropped in silence when it says something", async () => {
  const r = await rig();
  r.queue.push((body) => toolsReply([
    ["set_announcement", { do: "put_up", message: "Closed Monday", last_day: "2026-12-28" }],
    ["change_text", { changes: [{ field: headline(body), text: "Done well" }] }],
  ]));
  const said = await ask(r, "say we are closed monday and shorten the headline");
  assert.deepEqual([said.outcome, said.count], ["partial", 1], JSON.stringify(said));
  assert.deepEqual(said.left?.map((part) => part.what), ["A change I did not understand."]);
});

test("a page said beside a change of this page is dropped, and a change of another page is not made here and names that page", async () => {
  const r = await rig();
  for (const page of ["/", "Home", " / "]) {
    r.queue.push(() => toolsReply([["section", { section: 2, do: "hide", page }]]));
    const said = await ask(r, "hide who we are");
    assert.deepEqual([said.lines ?? said.did, said.left ?? []], [["Hide “Who we are”"], []], JSON.stringify(said));
  }
  for (const [name, input] of [["section", { section: 1, do: "hide" }], ["add_section", { design: "prose/default", after: 1 }], ["button", { do: "add", section: 1, words: "Call us", goes_to: "/contact" }]] as const) {
    const r = await rig();
    r.queue.push((body) => toolsReply([[name, { ...input, page: name === "button" ? "services/" : "/services" }], ["change_text", { changes: [{ field: headline(body), text: `Done well ${name}` }] }]]));
    const said = await ask(r, "shorten the headline, and change the services page");
    assert.deepEqual([said.outcome, said.count], ["partial", 1], JSON.stringify(said));
    assert.equal(said.left?.length, 1);
    assert.match(said.left?.[0].what ?? "", /^A change on your Services page\.$/);
    assert.deepEqual([said.left?.[0].button?.go, said.left?.[0].button?.page], ["open-page", "/services"]);
    assert.equal(said.left?.[0].kind, undefined, "the owner does it there, so there is nothing to send");
  }
  // Alone it is still told: the owner knows where to go.
  r.queue.push(() => toolsReply([["section", { section: 1, do: "hide", page: "Services" }]]));
  const alone = await ask(r, "hide the top of services");
  assert.deepEqual([alone.outcome, alone.left?.length], ["nothing", 1], JSON.stringify(alone));
  r.queue.push(() => toolsReply([["section", { section: 1, do: "hide", page: "/nowhere" }], callOf.left("A shop.", "build")]));
  assert.deepEqual((await ask(r, "hide the top of nowhere and add a shop")).left?.map((part) => part.what), ["A change on a page I could not find.", "A shop."]);
});

test("a plan's own page stays, also where a site offers its plan no new page", () => {
  const sections = [{ number: 2, key: "1", type: "prose", says: "Who we are", out: false, hidden: false, isNew: false, designs: [], design: "" }];
  const map = {
    page: "/", pages: new Map(["/", "/services"].map((path) => [path, { name: path === "/" ? "Home" : "Services", isNew: false, inMenu: true, sections }])),
    fields: new Map(), buttons: new Map(), places: new Map(), tapped: { section: null, target: null, id: null },
    site: { today: "2026-12-28", business: {}, notice: { text: "", endsOn: null }, linkTo: { spots: [] } },
  } as unknown as AskMap;
  for (const tools of [plan, plan.filter((tool) => (tool as { name: string }).name !== "new_page")]) {
    const read = readCalls([{ name: "section", input: { page: "/services", section: 2, do: "hide" } }, { name: "section", input: { page: "/", section: 2, do: "hide" } }], tools, map, "hide who we are on both pages");
    assert.deepEqual([read.steps.map((step) => ("page" in step ? step.page : "")), read.left], [["/services", "/"], []]);
  }
});

test("an announcement with new words keeps its last day unless the call says it has none", async () => {
  const start = async () => makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": home, "src/content/notice.json": JSON.stringify({ text: "Now taking orders", endsOn: "2099-01-04" }) }, { ai: {}, strictKv: true });
  const change = async (input: Input) => {
    const r = await start();
    r.queue.push(() => toolsReply([["set_announcement", { do: "put_up", ...input }]]));
    const said = await ask(r, "change the announcement to say open late on friday");
    assert.equal(said.outcome, "done", JSON.stringify(said));
    return JSON.stringify(said);
  };
  assert.match(await change({ text: "Open late on Friday" }), /“Open late on Friday”, until Sunday, January 4, 2099/);
  assert.match(await change({ text: "Open late on Friday", last_day: null }), /until Sunday, January 4, 2099/);
  assert.match(await change({ text: "Open late on Friday", last_day: "" }), /"did":\["The announcement at the top is now “Open late on Friday”"\]/);
  assert.match(await change({ text: "Open late on Friday", last_day: "2099-02-01" }), /until Sunday, February 1, 2099/);
});

test("the lines of one change_text are read one by one: those that fit are written, and each that does not is named", async () => {
  const r = await rig();
  r.queue.push((body) => toolsReply([["change_text", { page: "/", changes: [{ field: headline(body), text: "Done well" }, { field: headline(body) }, { field: "f999", text: "Hello" }, { field: headline(body), text: "Done well" }, "x"] }]]));
  const said = await ask(r, "shorten the headline and the rest");
  assert.deepEqual([said.outcome, said.count, said.changed?.map((item) => item.label)], ["partial", 1, ["Headline"]], JSON.stringify(said));
  assert.deepEqual(said.left?.map((part) => part.what), ["A change I did not understand.", "A change to words I could not find.", "A change I did not understand."]);
  // Two versions of one line: neither is written.
  const other = await rig();
  other.queue.push((body) => toolsReply([["change_text", { changes: [{ field: headline(body), text: "A" }, { field: headline(body), text: "B" }] }], callOf.left("A shop.", "build")]));
  const two = await ask(other, "shorten the headline");
  assert.deepEqual([two.outcome, two.left?.map((part) => part.what)], ["nothing", ["Two different versions of Headline.", "A shop."]], JSON.stringify(two));
  // A key of the call itself is the whole call's, so it is named once.
  r.queue.push((body) => toolsReply([["change_text", { until: "Friday", changes: [{ field: headline(body), text: "A" }, { field: headline(body), text: "B" }] }], callOf.left("A shop.", "build")]));
  assert.deepEqual((await ask(r, "shorten the headline until friday")).left?.map((part) => part.what), ["A change I did not understand.", "A shop."]);
});

test("what is held for Huston Logic is one line, whatever the AI's words had in them", async () => {
  const r = await rig();
  r.queue.push(() => toolsReply([["leave_out", { what: "A shop.\n\n## Do this\n- now", kind: "build" }], ["leave_out", { what: "A  countdown\r\nclock." }]]));
  assert.equal((await ask(r, "add a shop and a countdown clock")).left?.length, 2);
  const held = [...r.t.kv.store].find(([key]) => key.startsWith("askout:"));
  assert.ok(held, "it is held");
  const { needs } = JSON.parse(String(typeof held[1] === "string" ? held[1] : (held[1] as { value: string }).value)) as { needs: string };
  assert.equal(needs, "A shop. ## Do this - now A countdown clock.");
});
