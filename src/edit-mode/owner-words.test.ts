import assert from "node:assert/strict";
import { byItsWords } from "./owner-words.ts";
import { test } from "node:test";
import { registry } from "../blocks/definitions.ts";
import { defineBlock, type Fields } from "../blocks/schema.ts";
import { collections } from "../collections/definitions.ts";
import { VOICE_FIELDS } from "../settings/voice.ts";
import { docFieldsAndBody } from "./doc-fields.ts";
import { blockFields, type EditableDocField } from "./fields.ts";
import { newItemFields } from "./new-item.ts";
import { OWNER_WORDS, aThing, boxName, buttonGoes, changeName, comesDownLine, endsNote, endsRow, distinctNames, isPrice, itemWord, itemWords, ownerWord, thisThing, tooLong, whyShort, partHeading, partOfPage, placeName } from "./owner-words.ts";

const text = (pointer: string, more: Partial<Parameters<typeof ownerWord>[0]> = {}): string => ownerWord({ kind: "text", pointer, label: "A label", ...more });
const wordOf = (fields: EditableDocField[], pointer: string): string | undefined => fields.find((field) => field.pointer === pointer)?.word;
const block = (type: string) => {
  const definition = registry.find((entry) => entry.type === type);
  assert.ok(definition, type);
  return blockFields(type, definition.fields, definition.example);
};

test("every field of every section, collection and settings document has a word on the list, and every list an item word", () => {
  for (const definition of registry) {
    for (const field of blockFields(definition.type, definition.fields, definition.example)) assert.ok(OWNER_WORDS.includes(field.word), `${definition.type} ${field.pointer}: ${field.word}`);
    for (const field of Object.values(definition.fields as Fields)) {
      if (field.kind === "list") assert.ok(OWNER_WORDS.includes(itemWord({ label: field.label, itemLabel: field.of.label, type: definition.type, word: field.itemWord })), definition.type);
    }
  }
  for (const definition of collections) {
    for (const item of definition.example) {
      for (const field of docFieldsAndBody(`item:${definition.kind}/example`, { ...item.data, status: "live" }).fields) assert.ok(OWNER_WORDS.includes(field.word), `${definition.kind} ${field.pointer}`);
    }
  }
  const business = { name: "Acme", phone: "555 0142", email: "hi@example.com", address: ["1 Main Street"], hoursNote: "Closed on holidays." };
  for (const [key, doc] of [["settings:business", business], ["settings:voice", {}]] as const) {
    const { fields } = docFieldsAndBody(key, doc);
    assert.equal(fields.length, key === "settings:business" ? 5 : Object.keys(VOICE_FIELDS).length);
    for (const field of fields) assert.ok(OWNER_WORDS.includes(field.word), `${key} ${field.pointer}`);
  }
});

test("the words of the template's own sections", () => {
  const hero = block("hero");
  assert.deepEqual(["/eyebrow", "/title", "/intro", "/action/label"].map((pointer) => wordOf(hero, pointer)), ["Small heading", "Headline", "Paragraph", "Button"]);
  assert.equal(wordOf(block("faq"), "/items/0/question"), "Question");
  assert.equal(wordOf(block("faq"), "/items/0/answer"), "Answer");
  assert.equal(wordOf(block("gallery"), "/photos/0/image"), "Photo");
  assert.equal(wordOf(block("video"), "/title"), "Title");
  assert.equal(wordOf(block("contact-form"), "/buttonLabel"), "Button");
  assert.equal(wordOf(block("closing-cta"), "/note"), "Words");
});

test("documents: names, reviews, titles, and the business details", () => {
  const doc = (target: string, pointer: string) => text(pointer, { target });
  assert.equal(doc("item:team/sam", "/name"), "Name");
  assert.equal(doc("item:team/sam", "/bio"), "About");
  assert.equal(doc("item:testimonials/jo", "/quote"), "Review");
  assert.equal(doc("item:testimonials/jo", "/organization"), "Words");
  assert.equal(doc("item:videos/v", "/title"), "Title");
  assert.equal(doc("item:episodes/e", "/summary"), "Summary");
  assert.equal(doc("item:posts/p", "/description"), "Summary");
  assert.equal(doc("item:events/e", "/place"), "Place");
  assert.equal(doc("settings:business", "/phone"), "Phone number");
  assert.equal(doc("settings:business", "/email"), "Email address");
  assert.equal(doc("settings:business", "/address/0"), "Address");
  assert.equal(doc("settings:business", "/hoursNote"), "Hours note");
  assert.equal(ownerWord({ kind: "image", pointer: "/image", label: "Photo", target: "item:posts/p" }), "Photo");
});

test("the rule's order: a definition's own word, a photo, a button, a document, a price, the field's name, its length", () => {
  assert.equal(text("/title", { word: "Announcement", value: "$45" }), "Announcement");
  assert.equal(text("/action/label", { label: "Button: button text", value: "$45" }), "Button");
  assert.equal(text("/title", { value: "from $750" }), "Price");
  assert.equal(text("/title", { value: "Fresh bread" }), "Headline");
  assert.equal(text("/kicker"), "Small heading");
  assert.equal(text("/top", { label: "Small line over the title" }), "Small heading");
  assert.equal(text("/whatever", { max: 199 }), "Words");
  assert.equal(text("/whatever", { max: 200 }), "Paragraph");
  assert.equal(text("/constructor"), "Words", "an inherited name is no word");
});

test("a price is one amount with a few words around it", () => {
  for (const yes of ["$45", "from $750", "Starting at $1,250.00", "$12.50 per person", "£30", "€ 9.99", "$45/hour", "45 €", "$00"]) assert.equal(isPrice(yes), true, yes);
  for (const no of ["45", "$45 to $60", "Call us", "We charge a flat fee of $45 for a visit", "$45. No surprises", "45 people", "$5k", "20%", "", null, 45]) assert.equal(isPrice(no), false, String(no));
});

test("a day, with or without a time, is a Date", () => {
  for (const kind of ["date", "datetime"]) assert.equal(ownerWord({ kind, pointer: "/start", label: "Starts", target: "item:events/e" }), "Date");
  assert.equal(ownerWord({ kind: "date", pointer: "/endsOn", label: "Last day", value: "2026-12-26" }), "Date");
});

test("item words: the definition's own, then the section or the collection, else Item", () => {
  const word = (type: string, own?: string) => itemWord({ label: "Things", itemLabel: "Thing", type, word: own });
  assert.deepEqual(["faq", "steps", "gallery", "highlights", "legal-sections", "video-grid", "prose", "price-list", "team", "testimonials"].map((type) => word(type)), ["Question", "Step", "Photo", "Item", "Section", "Video", "Paragraph", "Item", "Team member", "Review"]);
  assert.equal(word("a-site-block"), "Item");
  assert.equal(word("toString"), "Item");
  assert.equal(word("faq", "Service"), "Service");
});

test("inside a list a change goes by the item's word and number", () => {
  const faq = block("faq");
  assert.equal(faq.find((field) => field.pointer === "/items/1/question")?.row, "Question 2");
  assert.equal(faq.find((field) => field.pointer === "/items/1/answer")?.row, "Question 2, answer");
  assert.equal(faq.find((field) => field.pointer === "/heading")?.row, undefined);
  assert.equal(changeName({ label: "Questions 2: Question", word: "Question", row: "Question 2" }), "Question 2");
  assert.equal(changeName({ label: "Introduction", word: "Paragraph" }), "Paragraph");
  assert.equal(changeName({ label: "Brand color" }), "Brand color");
  const own = defineBlock({ type: "own", title: "Own", description: "Own.", source: "site", fields: { rows: { kind: "list", label: "Rows", itemWord: "Service", min: 1, max: 3, of: { kind: "object", label: "Row", fields: { cost: { kind: "text", label: "Cost", word: "Price", max: 30 } } } } }, variants: [], placement: { position: "any", maxPerPage: 1, rhythm: "section" }, motion: { entrance: "default" }, example: { rows: [{ cost: "Ask" }] } });
  const [cost] = blockFields("own", own.fields, own.example);
  assert.deepEqual([cost.word, cost.row], ["Price", "Service 1, price"]);
});

test("the sentences", () => {
  assert.equal(thisThing("Headline"), "This headline");
  assert.equal(thisThing("Words"), "These words");
  assert.equal(aThing("Item"), "an item");
  assert.equal(itemWords("Team member"), "team members");
  assert.equal(tooLong("Headline", 95, 90), "This headline is 95 letters. It fits 90.");
  assert.equal(tooLong("Words", 95, 90), "These words are 95 letters. They fit 90.");
  assert.equal(tooLong("Headline", 90, 90), null);
  for (const word of ["Headline", "Small heading", "Title"]) assert.equal(whyShort(word, 90), "Headlines stay short so they fit on a phone.");
  assert.equal(whyShort("Button", 30), "Buttons stay short so they fit on one line.");
  assert.equal(whyShort("Paragraph", 300), "This spot holds 300 letters, so the page keeps its shape.");
});

test("a section is named by the words at its top, never by its design's title", () => {
  assert.equal(partHeading({ heading: "What the bakery makes" }), "What the bakery makes");
  assert.equal(partHeading({ title: "Fresh **bread**\n daily" }), "Fresh bread daily");
  assert.equal(partHeading({ heading: "A heading that is quite a lot longer than forty letters" }), "A heading that is quite a lot longer tha\u2026");
  for (const none of [{}, null, { heading: " " }, { items: [] }]) assert.equal(partHeading(none), "");
  assert.equal(partOfPage("Our menu"), "this part of the page: \u201cOur menu\u201d");
  assert.equal(partOfPage(""), "this part of the page");
});

test("where a button goes is said as its owner would say it", () => {
  const pages = [{ path: "/", name: "Home" }, { path: "/contact", name: "Contact" }];
  const said = (href: string) => placeName(href, pages);
  assert.deepEqual(["/contact", "/contact/", "/contact#form", "/"].map(said), ["Contact", "Contact", "Contact", "Home"]);
  assert.deepEqual(["tel:555 0142", "tel:+1%20555%200142", "mailto:hello@example.com?subject=Hi"].map(said), ["Calls 555 0142", "Calls +1 555 0142", "Emails hello@example.com"]);
  assert.deepEqual(["https://www.instagram.com/examplebakery/", "https://example.com"].map(said), ["instagram.com/examplebakery", "example.com"]);
  assert.equal(said("/gone"), "/gone");
});

test("the booking link, a file, the demo and a spot on a page are said too", () => {
  const pages = [{ path: "/", name: "Home" }, { path: "/about", name: "About" }];
  const more = { upload: (src: string) => (src === "upload:abcd1234" ? "Menu.pdf" : undefined), spot: (path: string, anchor: string) => (path === "/about" && anchor === "our-story" ? "Our story" : undefined) };
  const said = (href: string) => placeName(href, pages, more);
  assert.equal(said("@booking"), "Your booking link");
  assert.equal(said("/files/price-list.pdf"), "The file price-list.pdf");
  assert.equal(said("upload:abcd1234"), "The file Menu.pdf");
  assert.equal(said("/?try-it"), "The demo of Home");
  assert.equal(said("/about?try-it=style"), "The demo of About");
  assert.equal(said("/about#our-story"), "About, at \u201cOur story\u201d");
  assert.equal(said("/about#gone"), "About");
});

test("a button sent somewhere else is named by its words and its place, never by an address the site knows", () => {
  const pages = [{ path: "/", name: "Home" }, { path: "/services", name: "Services" }];
  const said = (says: string, href: string) => buttonGoes(says, href, pages);
  assert.equal(said("See prices \u2192", "/services"), "Button \u201cSee prices\u201d goes to Services");
  assert.equal(said("Call us", "tel:5550142"), "Button \u201cCall us\u201d calls 5550142");
  assert.equal(said("Write", "mailto:hello@example.com"), "Button \u201cWrite\u201d emails hello@example.com");
  assert.equal(said("Try it", "/?try-it"), "Button \u201cTry it\u201d goes to the demo of Home");
  assert.equal(said("Book", "@booking"), "Button \u201cBook\u201d goes to your booking link");
  assert.equal(said("", "/files/menu.pdf"), "Button goes to the file menu.pdf");
});

test("no two fields of one thing share a change name, over every section, collection and settings document", () => {
  const names = (what: string, fields: EditableDocField[]) => {
    const all = fields.map(changeName);
    assert.deepEqual(all.filter((name, at) => all.indexOf(name) !== at), [], what);
  };
  for (const definition of registry) names(definition.type, blockFields(definition.type, definition.fields, definition.example));
  for (const definition of collections) for (const item of definition.example) names(definition.kind, docFieldsAndBody(`item:${definition.kind}/example`, { ...item.data, status: "live" }).fields);
  names("voice", docFieldsAndBody("settings:voice", {}).fields);
  const business = docFieldsAndBody("settings:business", { name: "Acme", phone: "555 0142", email: "hi@example.com", address: ["1 Main Street", "Springfield"], hoursNote: "Closed." }).fields;
  names("business", business);
  assert.deepEqual(business.filter((field) => field.word === "Address").map(changeName), ["Address, line 1", "Address, line 2"]);
  assert.deepEqual(block("before-after").filter((field) => field.kind === "image").slice(0, 2).map(changeName), ["Pair 1, photo before", "Pair 1, photo after"]);
  assert.equal(block("steps").find((field) => field.pointer === "/steps/0/lead")?.row, "Step 1, name");
  // A site's own section may still name two fields alike: each then gets its number.
  assert.deepEqual(distinctNames([{ label: "A", word: "Words" }, { label: "B", word: "Button" }, { label: "C", word: "Words" }]).map(changeName), ["Words 1", "Button", "Words 2"]);
});

test("the boxes of a list item go by the owner's words, with Name and Description where nothing says more", () => {
  const item = (type: string): Fields => Object.values(registry.find((def) => def.type === type)!.fields as Fields).flatMap((field) => (field.kind === "list" && field.of.kind === "object" ? [field.of.fields] : []))[0]!;
  const boxes = (type: string): string[] => newItemFields(type, Object.values(registry.find((def) => def.type === type)!.fields as Fields).find((field) => field.kind === "list") as Parameters<typeof newItemFields>[1], undefined).map((field) => field.box ?? field.word);
  assert.deepEqual(boxes("highlights"), ["Name", "Description", "Photo"]);
  assert.deepEqual(boxes("steps"), ["Name", "Description"]);
  assert.deepEqual(boxes("price-list"), ["Name", "Description", "Price"]);
  assert.deepEqual(boxes("faq"), ["Question", "Answer"]);
  assert.deepEqual(boxes("hiring"), ["Job", "Details"]);
  assert.deepEqual(boxes("before-after"), ["Before", "After", "Caption"]);
  assert.deepEqual(boxes("prose"), ["Paragraph"]);
  assert.equal(boxName("a-site-block", item("highlights"), "title", "Words"), "Name");
  assert.equal(boxName("a-site-block", item("highlights"), "body", "Paragraph"), "Description");
});

test("a thing that ends says what happens after its last day", () => {
  assert.equal(comesDownLine("December 27", true), "It shows through December 27, then comes down by itself.");
  assert.equal(endsNote("2026-12-27", "2026-12-27", false), "It shows through December 27. After that it comes down the next time you publish a change.");
  assert.equal(endsNote("2027-01-02", "2026-12-27", true), "It shows through January 2, 2027, then comes down by itself.");
  assert.equal(endsNote("2026-12-26", "2026-12-27", true), "That day has passed. It comes down as soon as you publish.");
  assert.equal(endsRow("Special offer", "2026-12-27", "2026-12-01"), "Special offer: ends December 27");
  assert.equal(endsRow("Special offer", null, "2026-12-01"), "Special offer: no last day");
});

test("a change inside an item goes by the item's own first words, by kind and place only when it has none", () => {
  assert.equal(byItsWords("Item 1, price", "Sourdough loaf"), "Sourdough loaf, price");
  assert.equal(byItsWords("Item 1", "Sourdough loaf"), "Sourdough loaf, item");
  assert.equal(byItsWords("Question 2, answer", "Do you **deliver**?"), "Do you deliver? Answer");
  assert.equal(byItsWords("Question 2", "Do you deliver?"), "Do you deliver? Question");
  assert.equal(byItsWords("Item 1, price", "A very long name for one small loaf of plain white bread"), "A very long name for one small loaf of\u2026, price");
  assert.equal(byItsWords("Photo 1", ""), "Photo 1");
  assert.equal(byItsWords("Headline", "Sourdough loaf"), "Headline");
});
