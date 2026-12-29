// What is said of a change once it is made (docs/EDITING.md, "One conversation"): the first line says what really happened, with the new words, and
// every line says how things are now, never what to do. The AI's answers are its own, from a first-time owner's session, with made-up words.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import { accessToken, makeOwnerRig, RIG_SITE, noteHeld, pageOf, tagOf, toolsReply, withHeld, type OwnerRig } from "./edit-mode-rig.ts";
import { idOf, runCalls } from "./steps-test-support.ts";
import { makeTestEditor, seedFiles, seedSite, type TestEditor } from "./test-support.ts";

const prose = (heading: string) => ({ type: "prose", content: { heading, paragraphs: [{ text: `All about ${heading.toLowerCase()}.` }] } });
const homeOf = (...blocks: unknown[]) => JSON.stringify({ path: "/", title: "Example Co", description: "A made-up shop for this test.", status: "live", blocks });
const hero = { type: "hero", content: { title: "Things done well", intro: "A short line." } };
const closing = { type: "closing-cta", content: { heading: "Say hello", action: { label: "Get in touch", href: "/contact" } } };
const faq = { type: "faq", content: { heading: "Questions people ask us", items: [{ question: "Is this made up?", answer: "Yes." }, { question: "All of it?", answer: "Every word." }, { question: "Even this?", answer: "Even this." }] } };
const bread = { type: "steps", content: { heading: "Bread and cakes", steps: [{ lead: "Made", body: "Up." }, { lead: "Of", body: "Nothing." }] } };
const SITE = homeOf(hero, bread, prose("Our tea"), prose("Our sample cakes"), prose("Our jam"), faq, closing);
const rig = (): Promise<OwnerRig> => makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": SITE }, { ai: {}, strictKv: true });
async function ask(r: OwnerRig, words: string, more: Record<string, unknown> = {}): Promise<AskAnswer> {
  r.t.kv.resetRequest();
  r.clock.advance(20_000);
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" };
  const body = { page: "/", block: null, ask: words, ...more };
  return noteHeld(r, (await (await r.handle(new Request(`${RIG_SITE}/owner/edit/ask`, { method: "POST", headers, body: JSON.stringify(withHeld(r, "ask", body)) }))).json()) as AskAnswer);
}
const fieldFor = (body: unknown, words: string): string => {
  const found = new RegExp(`"id":"(f\\d+)"[^{}]*"words":"${words}"`).exec(JSON.stringify(pageOf(body).sections))?.[1];
  assert.ok(found, words);
  return found;
};
const rename = (from: string, text: string) => (body: unknown) => toolsReply([["change_text", { changes: [{ field: fieldFor(body, from), text }] }]]);

test("the questions at the very top: the first line says where they went, and never where they did not", async () => {
  const r = await rig();
  r.queue.push(() => toolsReply([["section", { section: 6, do: "move", to: 1, side: "before", design: "" }]]));
  const done = await ask(r, "put the questions at the very top");
  assert.equal(done.outcome, "done", JSON.stringify(done));
  assert.equal(done.message, "Changed: “Questions people ask us” moved. Nothing can go above the top section, so I moved it to second. Not yet published.");
  assert.deepEqual(done.did, ["“Questions people ask us” moved. Nothing can go above the top section, so I moved it to second."]);
  assert.equal(done.tour?.[0].label, done.did?.[0]);
  assert.doesNotMatch(JSON.stringify(done), /just above/);
});

test("a new part that could not go where it was asked says where it is, and names no place it is not", async () => {
  const design = { design: "prose/default", words: [{ name: "heading", text: "Our soups", target: "" }, { name: "paragraphs/1/text", text: "Soup of the made-up day.", target: "" }] };
  const top = await rig();
  top.queue.push(() => toolsReply([["add_section", { ...design, after: 0 }]]));
  const first = await ask(top, "a part about soups at the very top");
  assert.match(first.message, /^Changed: A new part on Home: “Our soups”\. Nothing can go above the top section, so I put it right under it\. Not yet published\.$/);
  const last = await rig();
  last.queue.push(() => toolsReply([["add_section", { ...design, after: 7 }]]));
  const low = await ask(last, "a part about soups at the very bottom");
  assert.match(low.message, /^Changed: A new part on Home: “Our soups”\. Nothing can go below the closing section, so I put it just above that\. Not yet published\.$/);
});

test("new words are shown, shortened", async () => {
  const r = await rig();
  r.queue.push(rename("Our sample cakes", "Sample cakes"), rename("All about our jam.", `${"Jam of the made-up day. ".repeat(8)}`.trim()));
  const done = await ask(r, "just say sample cakes");
  assert.equal(done.message, "Changed: Section heading on Home is now “Sample cakes”, not yet published.");
  assert.equal(done.tour?.[0].label, "Section heading is now “Sample cakes”", "the phone shows this over the bar");
  const long = await ask(r, "write more about the jam");
  assert.match(long.message, /^Changed: .+ on Home is now “Jam of the made-up day\. .+…”, not yet published\.$/);
  assert.ok(long.message.length < 150, long.message);
});

test("no, the other one was better, and duplicate the section: both are said, with the heading that stands now", async () => {
  const r = await rig();
  r.queue.push(rename("Our sample cakes", "Sample cakes"), () => toolsReply([["take_back", {}], ["section", { section: 4, do: "duplicate", to: 0, side: "none", design: "" }]]));
  await ask(r, "just say sample cakes");
  const done = await ask(r, "no, the other one was better, and duplicate the section", { block: 3 });
  assert.equal(done.outcome, "done", JSON.stringify(done));
  assert.equal(done.message, "Taken back. Section heading is “Our sample cakes” again. Changed: “Our sample cakes” has a copy right below it, not yet published.");
  assert.deepEqual(done.did, ["Taken back. Section heading is “Our sample cakes” again", "“Our sample cakes” has a copy right below it"]);
  await ask(r, "thanks");
  const told = tagOf(r.requests.at(-1), "conversation") as { did?: string[] }[];
  assert.deepEqual(told[0].did, ["Section heading: “Our sample cakes” → “Sample cakes”"], "the AI still gets the words before and after");
});

test("taking back is said back by what stands again", async () => {
  const r = await rig();
  r.queue.push(rename("Our sample cakes", "Sample cakes"), () => toolsReply([["take_back", {}], ["section", { section: 5, do: "hide" }], ["section", { section: 3, do: "hide" }]]), () => toolsReply([["take_back", {}]]));
  await ask(r, "just say sample cakes");
  const said = await ask(r, "no, and hide the jam and the tea");
  assert.deepEqual(said.lines, ["Take back the last change: section heading is “Our sample cakes” again", "Hide “Our jam”", "Hide “Our tea”"]);
  const alone = await ask(r, "put the old one back");
  assert.equal(alone.message, "Taken back. Section heading is “Our sample cakes” again.");
});

const STEPS = { type: "steps", content: { heading: "How it works", steps: [{ lead: "Call", body: "We talk." }, { lead: "Plan", body: "We draw." }, { lead: "Rest", body: "We nap." }], buttons: [{ action: { label: "Call us", href: "/contact" } }, { action: { label: "Our work", href: "/services" } }] } };
const site = (): TestEditor => makeTestEditor({ github: seedSite({ "src/content/pages/home.json": homeOf(hero, STEPS, prose("Our tea"), prose("Our jam"), closing) }) });
type Calls = Parameters<typeof runCalls>[1];
const step = (n: number, does: Record<string, unknown>): Calls => (map) => [["item", { list: idOf(map.lists, (list) => list.word === "Step"), item: n, ...does }]];
const button = (words: string, more: Record<string, unknown>): Calls => (map) => [["button", { button: idOf(map.buttons, (entry) => entry.words === words), ...more }]];
/** Each kind of step: what is asked, how it is said once made, and how it is said once that is taken back. */
const KINDS: [string, Calls, string, string][] = [
  ["move", () => [["section", { section: 4, do: "move", to: 2, side: "before" }]], "“Our jam” is now just above “How it works”", "“Our jam” is back where it was"],
  ["hide", () => [["section", { section: 3, do: "hide" }]], "“Our tea” is hidden now", "“Our tea” shows again"],
  ["remove", () => [["section", { section: 3, do: "remove" }]], "“Our tea” is taken out", "“Our tea” is back"],
  ["duplicate", () => [["section", { section: 3, do: "duplicate" }]], "“Our tea” has a copy right below it", "The copy of “Our tea” is gone"],
  ["item move", step(3, { do: "move", to: 1, side: "before" }), "The step “Rest” is now just above “Call”", "The step “Rest” is back where it was"],
  ["item hide", step(3, { do: "hide" }), "The step “Rest” is hidden now", "The step “Rest” shows again"],
  ["item remove", step(3, { do: "remove" }), "The step “Rest” is taken out", "The step “Rest” is back"],
  ["item duplicate", step(3, { do: "duplicate" }), "The step “Rest” has a copy right below it", "The copy of the step “Rest” is gone"],
  ["button", button("Call us", { do: "change", words: "Ring us", goes_to: "/services" }), "The button “Call us” now says “Ring us” and goes to Services", "The button “Call us” is as it was"],
  ["button move", button("Call us", { do: "move" }), "The button “Call us” is now after “Our work”", "The button “Call us” is back where it was"],
  ["button out", button("Our work", { do: "remove" }), "The button “Our work” is taken out", "The button “Our work” is back"],
  ["announcement", () => [["set_announcement", { do: "put_up", text: "Made-up news", last_day: "" }]], "The announcement at the top is now “Made-up news”", "The announcement at the top is as it was"],
  ["announcement with a day", () => [["set_announcement", { do: "put_up", text: "Made-up news", last_day: "2099-05-01" }]], "The announcement at the top is now “Made-up news”, until Friday, May 1, 2099", "The announcement at the top is as it was"],
  ["button add", () => [["button", { do: "add", section: 3, words: "Order tea", goes_to: "/contact" }]], "A new button under “Our tea”: “Order tea”, going to Contact", "The new button “Order tea” is gone"],
  ["emptied", (map) => [["change_text", { changes: [{ field: idOf(map.fields, (field) => field.now === "A short line."), text: "" }] }]], "Paragraph on Home: “A short line.” is taken out", "Paragraph is “A short line.” again"],
  ["days off", () => [["set_closure", { do: "set", from: "2026-12-25", to: "2026-12-25", closed: true, opens: "", closes: "", announce: false }]], "Closed Friday, December 25", "Your hours for Friday, December 25 are as they were"],
  ["social", () => [["set_social", { network: "instagram", address: "https://www.instagram.com/example" }]], "Your Instagram link is now www.instagram.com/example", "Your Instagram link is as it was"],
  ["menu", () => [["set_menu", { page: "/services", do: "take_out" }]], "“Services” is out of the menu", "The menu is as it was"],
  ["menu name", () => [["set_menu", { page: "/services", do: "rename", name: "What we do" }]], "“Services” is called “What we do” in the menu now", "The menu is as it was"],
  ["color", () => [["set_style", { what: "main_color", value: "#1f4d3a" }]], "The main color of the site: dark green", "The main color of the site is as it was"],
  ["post", () => [["add_doc", { kind: "events", name: "Tasting", start: "2099-05-01T18:00" }]], "A new event: “Tasting”, Friday, May 1, 2099 at 6 pm", "The new event “Tasting” is gone"],
];

test("every kind of step is told as things are after it, and taking it back as they are then", async () => {
  for (const [name, calls, now, again] of KINDS) {
    const t = site();
    const made = await runCalls(t, calls, { said: "https://www.instagram.com/example" });
    assert.equal(made.run.count, 1, `${name}: ${JSON.stringify(made.left)}`);
    assert.equal(made.run.did[0], now, name);
    assert.equal(made.run.tour[0]?.label ?? now, now.replace(" on Home", name === "emptied" ? "" : " on Home"), name);
    assert.ok(made.run.landed[0].line.startsWith(now), `${name}: ${made.run.landed[0].line}`);
    assert.equal(made.run.landed[0].back, again, name);
  }
});

test("a design is said as a person sees it, on every line an owner reads, and the AI is told each design the same way", async () => {
  const oven = { type: "photo-text", variant: "photo-start", content: { image: { src: "/images/team.png", alt: "The made-up oven" }, heading: "Order ahead", paragraphs: [{ text: "Two days before." }] } };
  const r = await makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": homeOf(hero, oven, prose("Our tea"), closing) }, { ai: {}, strictKv: true });
  const other = (more: readonly (readonly [string, unknown])[] = []) => () => toolsReply([["section", { section: 2, do: "design", to: 0, side: "none", design: "photo-end" }], ...more]);
  r.queue.push(other([["section", { section: 3, do: "hide" }]]), other());
  const said = await ask(r, "the photo on the other side, and hide the tea");
  assert.equal(said.lines?.[0], "“Order ahead”: on a computer, the photo on the right");
  const done = await ask(r, "just the photo, on the other side");
  assert.equal(done.message, "Changed: On a computer, “Order ahead” has the photo on the right now. On a phone it stays above the words. Not yet published.");
  assert.equal(done.tour?.[0].label, "On a computer, “Order ahead” has the photo on the right now. On a phone it stays above the words");
  assert.deepEqual((pageOf(r.requests[0]).sections as { designs?: unknown }[])[1].designs, { "photo-start": "the photo on the left", "photo-end": "the photo on the right" });
});
