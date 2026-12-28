// Where an ask's links and buttons may go (build 13; F38 and N14): a web address, a number or an email only when the owner gave it, when it is
// in the words already or when it is the business's own; and every kind of place a tap can choose, by the name <places> gives it.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AskAnswer } from "./edit-mode/ask/contract.ts";
import { PLACE_KINDS, placeKindOf } from "./edit-mode/own-rules.ts";
import { RIG_SITE, accessToken, callOf, makeOwnerRig, noteHeld, tagOf, toolsReply, userMessageOf, withHeld, type OwnerRig } from "./edit-mode-rig.ts";
import { seedFiles } from "./test-support.ts";

const NO = "it went to an address you didn't give. Put the whole address in your ask, like example.com/menu";
const page = JSON.stringify({
  path: "/",
  title: "Example Co",
  description: "A small shop that does things well.",
  status: "live",
  blocks: [
    { type: "hero", content: { title: "Things done well" } },
    { type: "prose", content: { heading: "News", paragraphs: [{ text: "Follow me on Instagram." }, { text: "See [the map](https://maps.example.org/shop)." }] } },
    { type: "faq", content: { heading: "Questions", items: [{ question: "Do you deliver?", answer: "Yes." }, { question: "Do you cater?", answer: "Yes." }] } },
    { type: "closing-cta", content: { heading: "Say hello", action: { label: "Get in touch", href: "https://book.example.org/shop" } } },
  ],
});
const PDF = new TextEncoder().encode("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n");
async function rig(files: Record<string, string> = {}, more: Record<string, unknown> = {}): Promise<OwnerRig> {
  const business = { ...(JSON.parse(seedFiles()["src/content/business.json"]) as Record<string, unknown>), phone: "303-555-0142", email: "hello@example.org" };
  return makeOwnerRig({ ...seedFiles(), "src/content/pages/home.json": page, "src/content/business.json": JSON.stringify(business), ...files }, { ai: {}, strictKv: true, ...more });
}
async function send(r: OwnerRig, path: string, body: unknown): Promise<AskAnswer> {
  r.t.kv.resetRequest();
  const headers = { "Cf-Access-Jwt-Assertion": await accessToken(), origin: RIG_SITE, "content-type": "application/json" };
  return (await (await r.handle(new Request(`${RIG_SITE}/owner/edit/${path}`, { method: "POST", headers, body: JSON.stringify(withHeld(r, path, body)) }))).json().then((answer) => noteHeld(r, answer))) as AskAnswer;
}
const ask = (r: OwnerRig, words: string, block: number | null = null) => (r.clock.advance(20_000), send(r, "ask", { page: "/", block, ask: words }));
/** The owner's draft as it is stored. */
const draft = (r: OwnerRig): string => [...r.t.kv.store.entries()].filter(([key]) => key.startsWith("editdraft:")).map(([, value]) => value.value).join("");
const idOf = (body: unknown, words: string): string => {
  const found = new RegExp(`"id":"(f\\d+)"[^{}]*"words":"${words}`).exec(userMessageOf(body))?.[1];
  assert.ok(found, words);
  return found;
};
const listId = (body: unknown): string => /"list":"(l\d+)","each_item":"[^"]*uestion/.exec(userMessageOf(body))?.[1] ?? assert.fail("no list of questions");
type Calls = (body: unknown) => (readonly [string, unknown])[];
const GUESS = "https://www.instagram.com/some-guess";
const linked = (href: string): string => `Follow me on [our own page](${href}).`;
const word = (name: string, text: string, target = "") => ({ name, text, target });

/** Every way an ask can write an address on the site. */
const WAYS: Record<string, Calls> = {
  "words that are there": (body) => [callOf.words([idOf(body, "Follow me on"), linked(GUESS)])],
  "a new section's words": () => [["add_section", { design: "prose/default", after: 2, words: [word("heading", "Find me"), word("paragraphs/1/text", linked(GUESS))] }]],
  "a new item's words": (body) => [["add_item", { list: listId(body), words: [word("question", "Where are you?"), word("answer", linked(GUESS))] }]],
  "a new button": () => [callOf.button({ section: 2, words: "Follow me", goes_to: GUESS })],
  "a button that is there": (body) => [callOf.button({ do: "change", button: /"button":"(b\d+)"/.exec(userMessageOf(body))?.[1], goes_to: GUESS })],
  "a new section's button": () => [["add_section", { design: "offer/panel", after: 2, words: [word("heading", "Find me"), word("action", "Follow me", GUESS)] }]],
  "a social link": () => [["set_social", { network: "instagram", address: GUESS }]],
  "a number nobody gave": () => [callOf.button({ section: 2, words: "Call", goes_to: "720-555-0199" })],
  "an email nobody gave": () => [callOf.button({ section: 2, words: "Write", goes_to: "someone@example.net" })],
};

test("an address nobody gave is left out and named, whichever way an ask writes it, and the rest lands", async () => {
  for (const [way, calls] of Object.entries(WAYS)) {
    const r = await rig();
    const before = draft(r);
    r.queue.push((body) => toolsReply([...calls(body)]));
    const alone = await ask(r, "make a link to our page");
    assert.equal(alone.outcome, "nothing", `${way}: ${JSON.stringify(alone)}`);
    assert.ok(alone.left?.[0].what.endsWith(`(${NO}).`), `${way}: ${alone.left?.[0].what}`);
    assert.equal(alone.left?.[0].kind, undefined, "the owner gives the address, so no person is offered for it");
    assert.equal(draft(r), before, way);

    r.queue.push((body) => toolsReply([callOf.words([idOf(body, "Things done"), "Done well"]), ...calls(body)]));
    const held = await ask(r, "shorten the headline and make a link");
    const rest = held.outcome === "say-back" ? await send(r, "ask/do", {}) : held;
    assert.equal(rest.outcome, "partial", `${way}: ${JSON.stringify(rest)}`);
    assert.ok(!draft(r).includes("some-guess"), way);
  }
});

test("a plan is held to the same rule: a new page's words, a section on it and a link on another page", async () => {
  const r = await rig();
  r.queue.push(() => toolsReply([callOf.size({ understood: ["You want a page about parking."], pages: ["/"] })]));
  assert.equal((await ask(r, "make a parking page and link to it from the news")).outcome, "say-back");
  r.queue.push((body) => toolsReply([
    ["new_page", { name: "Parking", title: "Parking at the shop", description: "Where to park when you visit the shop, with the closest streets and what each of them costs.", menu: false, words: [word("intro", GUESS)] }],
    callOf.words([idOf(body, "Follow me on"), linked("https://parking.example.com/guess")], [idOf(body, "Things done"), "Done well"]),
  ]));
  r.clock.advance(61_000);
  const built = await send(r, "ask/build", {});
  assert.equal(built.outcome, "partial", JSON.stringify(built));
  assert.equal(built.left?.length, 2);
  for (const part of built.left ?? []) assert.ok(part.what.endsWith(`(${NO}).`), part.what);
  assert.equal(built.changed?.length, 1);
});

test("the owner's own address, one already in the words, the business's number and email, and the place of a button on the page are kept", async () => {
  const given: [string, string, string?][] = [
    ["link the word Instagram to instagram.com/some-guess", GUESS],
    ["put the map in the first line too", "https://maps.example.org/shop"],
    ["let them call me", "tel:3035550142"],
    ["let them write to me", "mailto:hello@example.org"],
    ["link it to (720) 555-0199", "tel:7205550199"],
  ];
  for (const [words, href] of given) {
    const r = await rig();
    r.queue.push((body) => toolsReply([callOf.words([idOf(body, "Follow me on"), linked(href)])]));
    const done = await ask(r, words, 1);
    assert.equal(done.outcome, "done", `${href}: ${JSON.stringify(done)}`);
    assert.ok(draft(r).includes(`(${href})`), href);
  }
  const r = await rig();
  r.queue.push(() => toolsReply([callOf.button({ section: 2, words: "Book a table", goes_to: "book.example.org/shop" })]));
  const same = await ask(r, "add the same button here", 1);
  assert.equal(same.outcome, "done", JSON.stringify(same));
  r.queue.push(() => toolsReply([["set_social", { network: "instagram", address: "https://www.instagram.com/millbakery" }]]));
  const social = await ask(r, "we're on instagram as mill bakery");
  assert.equal(social.outcome, "done", JSON.stringify(social));
});

test("the business's own number and email are only ever the owner's: asked for when the ask gives none, and never taken from a page", async () => {
  const cases: [string, string, string, string, string][] = [
    ["303-555-0142", "(303) 555-0177", "put our new phone number on the site", "What phone number should your site show?", "It is 303 555 0177"],
    ["hello@example", "bakery@example.com", "use our bakery email", "What email address should your site show?", "It is bakery@example.com"],
  ];
  for (const [now, next, words, question, answer] of cases) {
    const r = await rig({ "src/content/pages/home.json": page.replace("Follow me on", `Call (303) 555-0177 or bakery@example.com. Follow me on`) });
    const change = (body: unknown) => toolsReply([callOf.words([idOf(body, now), next])]);
    r.queue.push(change, change);
    const asked = await ask(r, words);
    assert.deepEqual([asked.outcome, asked.question], ["question", question], JSON.stringify(asked));
    assert.equal(draft(r).includes(next), false);
    r.clock.advance(20_000);
    const done = await send(r, "ask", { page: "/", block: null, ask: answer, answering: true });
    assert.equal(done.outcome, "done", JSON.stringify(done));
    assert.ok(draft(r).includes(next));
    // Another number than the one that was typed is left as it is, and said.
    const other = await rig();
    other.queue.push(change);
    assert.equal((await ask(other, "our number is 303 555 0188 now, and our email shop@example.com")).outcome, "nothing");
  }
});

test("a phone number or an email said aloud is given; another one than was said is asked for", async () => {
  const PHONE = "What phone number should your site show?";
  const EMAIL = "What email address should your site show?";
  const cases: [string, string, string, string | undefined][] = [
    ["our our new number is um five five five oh one oh oh one nine nine", "303-555-0142", "(555) 010-0199", undefined],
    ["the number is three oh three triple five, zero one double seven thanks", "303-555-0142", "(303) 555-0177", undefined],
    ["it's one 303 five five five um 0177 now", "303-555-0142", "303-555-0177", undefined],
    ["our our new number is um five five five oh one oh oh one nine nine", "303-555-0142", "(555) 010-0198", PHONE],
    ["our number ends in one nine nine now", "303-555-0142", "(555) 010-0199", PHONE],
    ["we moved from five five five oh one oh to oh one nine nine", "303-555-0142", "(555) 010-0199", PHONE],
    ["our email is info at mill bakery dot com now", "hello@example", "info@millbakery.com", undefined],
    ["use mary dot jones at mill dash bakery dot co dot uk.", "hello@example", "mary.jones@mill-bakery.co.uk", undefined],
    ["our email is info at mill bakery dot com now", "hello@example", "info@milbakery.com", EMAIL],
    ["come and see us at the bakery and change our email", "hello@example", "us@thebakery.com", EMAIL],
  ];
  for (const [words, now, next, question] of cases) {
    const r = await rig();
    r.queue.push((body) => toolsReply([callOf.words([idOf(body, now), next])]));
    const got = await ask(r, words);
    assert.equal(got.question, question, `${words}: ${JSON.stringify(got)}`);
    assert.equal(got.outcome, question === undefined ? "done" : "question", words);
    assert.equal(draft(r).includes(next), question === undefined, words);
  }
});

test("a plan with a new phone number nobody gave asks for the number, in words about the number", async () => {
  const r = await rig();
  r.queue.push(() => toolsReply([callOf.size({ understood: ["You want new contact details."], huston_part: "", pages: ["/"] })]));
  assert.equal((await ask(r, "update the headline and our phone number")).outcome, "say-back");
  r.queue.push((body) => toolsReply([callOf.words([idOf(body, "303-555-0142"), "(303) 555-0177"], [idOf(body, "Follow me on"), "Come and say hello."])]));
  r.clock.advance(61_000);
  const done = await send(r, "ask/build", {});
  assert.deepEqual(done.left, [{ what: "What phone number should your site show? Ask again with it." }], JSON.stringify(done));
  assert.ok(draft(r).includes("Come and say hello.") && !draft(r).includes("555-0177"));
});

test("a page named without its address is kept only for a social link, on that network, by the name its address ends in", async () => {
  const social = (network: string, address: string): Calls => () => [["set_social", { network, address }]];
  const video: Calls = () => [callOf.doc({ kind: "videos", name: "Our bakery", url: "https://www.youtube.com/watch?v=dQw4w9millbakery" })];
  const cases: [string, Calls, string][] = [
    ["we're on instagram as mill bakery", social("instagram", "https://www.instagram.com/millbakery/"), "done"],
    ["we're on instagram as mill bakery", social("instagram", "https://millbakery.example.com/millbakery"), "nothing"],
    ["we're on instagram as mill bakery", social("instagram", "https://www.instagram.com/some-guess?as=millbakery"), "nothing"],
    ["add our instagram", social("instagram", "https://www.instagram.com/instagram.com"), "nothing"],
    ["add the mill bakery video", video, "nothing"],
  ];
  for (const [words, calls, outcome] of cases) {
    const r = await rig();
    r.queue.push((body) => toolsReply([...calls(body)]));
    const got = await ask(r, words);
    assert.equal(got.outcome, outcome, `${words}: ${JSON.stringify(got)}`);
  }
});

test("each of the eight kinds of place is one an ask can send a button and a link to, by the name <places> gives it", async () => {
  const reached = { button: new Set<string>(), link: new Set<string>() };
  for (const wanted of PLACE_KINDS) {
    for (const how of ["button", "link"] as const) {
      const r = await rig({}, { site: { tryIt: true } });
      const kept = await r.t.store.add(PDF, "Price list.pdf");
      assert.ok(kept.ok, JSON.stringify(kept));
      r.queue.push((body) => {
        const places = tagOf(body, "places") as { to: string; is: string }[];
        const to =
          wanted === "page" ? "/contact"
          : wanted === "spot" ? places.find((entry) => entry.is.includes("Questions"))?.to
          : wanted === "file" ? places.find((entry) => entry.is.includes("Price list"))?.to ?? /"id":"([a-z0-9]{8})","name":"Price list/.exec(userMessageOf(body))?.[1]
          : wanted === "phone" ? "tel:3035550142"
          : wanted === "email" ? "mailto:hello@example.org"
          : wanted === "website" ? "https://example.net/menu"
          : wanted;
        assert.ok(to, `${wanted}: ${JSON.stringify(places)}`);
        return toolsReply([how === "button" ? callOf.button({ section: 2, words: "Take a look", goes_to: to }) : callOf.words([idOf(body, "Follow me on"), linked(to)])]);
      });
      const done = await ask(r, "send them there, or to example.net/menu", 1);
      assert.equal(done.outcome, "done", `${how} to ${wanted}: ${JSON.stringify(done)}`);
      const held = draft(r);
      const href = how === "link" ? /Follow me on \[our own page\]\(([^)]+)\)/.exec(held)?.[1] : /"label":"Take a look","href":"([^"]+)"/.exec(held)?.[1];
      assert.ok(href && !href.includes("--"), `${how} to ${wanted}: ${href} ${held.slice(0, 900)}`);
      reached[how].add(placeKindOf(href));
    }
  }
  assert.deepEqual([...reached.button].sort(), [...PLACE_KINDS].sort());
  assert.deepEqual([...reached.link].sort(), [...PLACE_KINDS].sort());
});

test("a spot with no address yet gets one from a new section's words and a new question's answer too", async () => {
  const r = await rig();
  const spot = (body: unknown): string => (tagOf(body, "places") as { to: string; is: string }[]).find((entry) => entry.is.includes("Say hello"))?.to ?? assert.fail("no spot");
  r.queue.push((body) => toolsReply([
    ["add_section", { design: "prose/default", after: 2, words: [word("heading", "Find me"), word("paragraphs/1/text", linked(spot(body)))] }],
    ["add_item", { list: listId(body), words: [word("question", "Where are you?"), word("answer", linked(spot(body)))] }],
  ]));
  assert.equal((await ask(r, "add a part about finding me and a question about it")).outcome, "say-back");
  const done = await send(r, "ask/do", {});
  assert.equal(done.outcome, "done", JSON.stringify(done));
  assert.equal(draft(r).match(/Follow me on \[our own page\]\(\/#say-hello\)/g)?.length, 2);
});

test("a held ask counts as nothing until Do it, and is said without marks", async () => {
  const r = await rig();
  r.queue.push((body) => toolsReply([callOf.words([idOf(body, "Things done"), "**Done** well"]), callOf.section({ section: 3, do: "hide" })]));
  const said = await ask(r, "shorten the headline and hide the questions");
  assert.equal(said.outcome, "say-back");
  assert.deepEqual(said.lines, ["Headline on Home: “Done well”", "Hide “Questions”"], "words are said without their marks");
  assert.doesNotMatch(draft(r), /well|hidden/);
});

test("a full menu costs only the menu: the new page is made without it, and the menu's own words say so", async () => {
  const listed = (name: string, inMenu = true) => JSON.stringify({ path: `/${name}`, title: `The ${name} page`, description: `The ${name} page says a fair amount about itself, so this description is long enough.`, status: "live", ...(inMenu ? { menu: { label: `Page ${name}`, order: 5, places: ["header"] } } : {}), blocks: [{ type: "hero", content: { title: `Page ${name}` } }] });
  const r = await rig(Object.fromEntries(["one", "two", "three", "other"].map((name) => [`src/content/pages/${name}.json`, listed(name, name !== "other")])));
  r.queue.push(() => toolsReply([callOf.size({ understood: ["You want a catering page in the menu."], pages: ["/"] })]));
  await ask(r, "make a catering page and put it in the menu");
  r.queue.push(() => toolsReply([["new_page", { name: "Catering", title: "Catering at the shop", description: "Pastries and bread for an office or a party, ready to pick up in the morning from the shop.", menu: true, words: [] }]]));
  r.clock.advance(61_000);
  const built = await send(r, "ask/build", {});
  assert.equal(built.outcome, "partial", JSON.stringify(built));
  assert.match(built.left?.[0].what ?? "", /in the menu \(The top of the site has room for 6 pages\. Take one out of the menu first\)/);
  assert.match(draft(r), /"\/catering":\{"name":"Catering"[^}]*"menu":false/);
  // The same room for a page that is there: the one count of the menu's own save.
  r.queue.push(() => toolsReply([["set_menu", { page: "/other", do: "add", name: "Other", next_to: "", side: "none" }]]));
  const full = await ask(r, "put the other page in the menu");
  assert.match(JSON.stringify(full), /room for 6 pages/);
});

test("a review taken out in an earlier publish, and the shipped example, are not things an ask can put back", async () => {
  const review = (status: string) => JSON.stringify({ quote: "They fixed it the same day.", name: "Dana Example", status });
  const file = "src/content/collections/testimonials/dana-example.json";
  for (const status of ["live", "archived"]) {
    const r = await rig({ [file]: review(status) });
    r.queue.push(() => toolsReply([callOf.left("nothing")]));
    await ask(r, "put Dana's review back");
    assert.equal(userMessageOf(r.requests[0]).includes("Dana Example"), status === "live", status);
    assert.ok(!userMessageOf(r.requests[0]).includes("same day"), "a review's words are never sent");
  }
});
