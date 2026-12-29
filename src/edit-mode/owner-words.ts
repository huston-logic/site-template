// The plain words the editor uses for the things on a page (Edit mode build 12, section 5.3): one short list, and the rule that picks
// one for a field or a list. A definition's own `label` is for the AI and the docs; an owner reads only these words. Import-free apart
// from the block schema's types and the price rules, so the Worker, the demo's build and the content check share it.
import { plainText } from "../lib/marks.ts";
import { dayWords } from "../blocks/ends.ts";
import type { Field, Fields } from "../blocks/schema.ts";
import { parsePrice } from "../pristine/price.ts";

export const OWNER_WORDS: readonly string[] = [
  "Headline",
  "Small heading",
  "Paragraph",
  "Words",
  "Button",
  "Photo",
  "Caption",
  "Price",
  "Phone number",
  "Email address",
  "Address",
  "Hours",
  "Hours note",
  "Announcement",
  "Question",
  "Answer",
  "Name",
  "Role",
  "Bio",
  "Review",
  "Date",
  "Place",
  "Title",
  "Summary",
  "Link",
  "Description",
  "Details",
  "About",
  "Post",
  "Step",
  "Service",
  "Job",
  "Item",
  "Pair",
  "Event",
  "Video",
  "Episode",
  "Team member",
  "Section",
  "Page",
  "This part of the page",
];

/** A text this long or longer reads as a paragraph when nothing else names it. */
const PARAGRAPH_MAX = 200;

const BY_NAME: Record<string, string | undefined> = {
  title: "Headline",
  heading: "Headline",
  headline: "Headline",
  eyebrow: "Small heading",
  kicker: "Small heading",
  question: "Question",
  answer: "Answer",
  caption: "Caption",
  name: "Name",
  role: "Role",
  bio: "Bio",
  quote: "Review",
  price: "Price",
  intro: "Paragraph",
  body: "Paragraph",
  text: "Paragraph",
  detail: "Paragraph",
  description: "Paragraph",
  lead: "Paragraph",
};

/** The fields of the documents Edit mode changes, by the kind of item or the settings file, then by the field's name. */
const IN_DOCUMENT: Record<string, Record<string, string | undefined> | undefined> = {
  "settings:business": { phone: "Phone number", email: "Email address", address: "Address", hoursNote: "Hours note", name: "Name" },
  posts: { title: "Title", description: "Summary" },
  team: { name: "Name", role: "Role", bio: "About" },
  testimonials: { quote: "Review", name: "Name", role: "Words", organization: "Words" },
  videos: { title: "Title", caption: "Summary" },
  episodes: { title: "Title", summary: "Summary" },
  events: { name: "Name", place: "Place", description: "Description" },
};

/** One item of a list, by the section's type, or of a collection, by its kind. */
const ITEM_BY_TYPE: Record<string, string | undefined> = {
  faq: "Question",
  steps: "Step",
  gallery: "Photo",
  highlights: "Item",
  "legal-sections": "Section",
  "video-grid": "Video",
  prose: "Paragraph",
  "photo-text": "Paragraph",
  "price-list": "Item",
  hiring: "Job",
  "before-after": "Pair",
  posts: "Post",
  team: "Team member",
  testimonials: "Review",
  videos: "Video",
  episodes: "Episode",
  events: "Event",
};

/** Where one thing has two fields of the same word, the name a change to each goes by, by the section's type or the document, then the field's name. A number stands for its place in a list. */
const CHANGE_AS: Record<string, Record<string, string | undefined> | undefined> = {
  "before-after": { before: "Photo before", after: "Photo after", beforeWord: "Words over the photo before", afterWord: "Words over the photo after" },
  testimonials: { role: "Role", organization: "Business" },
  events: { end: "Ends" },
  offer: { endsOn: "Special offer" },
  "settings:business": { address: "Address, line #" },
};

const own = <T>(table: Record<string, T | undefined>, key: string): T | undefined => (Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined);

/** What may stand around the amount of a text that is only a price: at most two words before it and three after, and no sentence. */
const PRICE_BEFORE_RE = /^(?:[^\s\d.,;:!?]+ ){0,2}[$\u00a3\u20ac]? ?$/;
const PRICE_AFTER_RE = /^ ?[$\u00a3\u20ac]?(?:(?: ?\/ ?| )[^\s\d.,;:!?]+){0,3}$/;

/** Whether a text is one price and nothing more: one amount with its currency sign and at most a few words around it ("$45", "from $750", "45 \u20ac"). */
export function isPrice(value: unknown): boolean {
  if (typeof value !== "string" || value.length > 60) return false;
  const parts = parsePrice(value.trim());
  return parts !== null && /[$\u00a3\u20ac]/.test(parts.before + parts.after) && PRICE_BEFORE_RE.test(parts.before) && PRICE_AFTER_RE.test(parts.after);
}

/** The field's own name: the last part of its pointer that is not a place in a list. */
const nameOf = (pointer: string): string => pointer.split("/").filter((part) => part !== "" && !/^(?:\d+|@\d+)$/.test(part)).pop() ?? "";

/**
 * What the boxes of one item of a list are called, by the section's type, then the field's name (build 12): the owner's own words for
 * a service, a job, a pair. A field that is not here goes by its own word when that says what it is (a price, a caption), else the
 * item's first line is its Name and any other its Description.
 */
const LIST_BOXES: Record<string, Record<string, string | undefined> | undefined> = {
  faq: { question: "Question", answer: "Answer" },
  hiring: { title: "Job", detail: "Details" },
  "before-after": { before: "Before", after: "After" },
  "legal-sections": { heading: "Headline", body: "Paragraph" },
  prose: { text: "Paragraph" },
  "photo-text": { text: "Paragraph" },
};
/** Words that say how a line looks, not what it is. */
const LOOKS_ONLY: readonly string[] = ["Headline", "Small heading", "Paragraph", "Words"];

/** The name of one box of a list item. `type` is the section's type, `item` the item's fields, `word` what the field would go by alone. */
export function boxName(type: string, item: Fields, name: string, word: string): string {
  const named = own(own(LIST_BOXES, type) ?? {}, name);
  if (named !== undefined) return named;
  if (!LOOKS_ONLY.includes(word)) return word;
  return Object.entries(item).find(([, field]) => field.kind === "text")?.[0] === name ? "Name" : "Description";
}

/** The plain word for one thing the owner can change. `word` is the definition's own choice; `target` names a document; `value` is the words there now; `max` is how many letters it holds. */
export function ownerWord(input: { kind: string; pointer: string; label: string; target?: string; value?: unknown; word?: string; max?: number }): string {
  if (input.word !== undefined) return input.word;
  if (input.kind === "image") return "Photo";
  if (input.kind === "date" || input.kind === "datetime") return "Date";
  if (input.kind === "action" || (/\/label$/.test(input.pointer) && input.label.endsWith(": button text"))) return "Button";
  const name = nameOf(input.pointer);
  const target = input.target ?? "";
  const document = own(IN_DOCUMENT, /^item:([a-z]+)\//.exec(target)?.[1] ?? target);
  const inDocument = document === undefined ? undefined : own(document, name);
  if (inDocument !== undefined) return inDocument;
  if (isPrice(input.value)) return "Price";
  if (/small (?:line|heading)/i.test(input.label)) return "Small heading";
  return own(BY_NAME, name) ?? ((input.max ?? 0) >= PARAGRAPH_MAX ? "Paragraph" : "Words");
}

/** The plain word for one item of a list. `type` is the section's type, or a collection's kind. */
export function itemWord(input: { label: string; itemLabel: string; type: string; word?: string }): string {
  return input.word ?? own(ITEM_BY_TYPE, input.type) ?? "Item";
}

/** Several of them, in the middle of a sentence: "questions", "team members". */
export const itemWords = (word: string): string => `${word.toLowerCase()}s`;

/** One of them, in the middle of a sentence: "a question", "an item". */
export const aThing = (word: string): string => `${/^[aeiou]/i.test(word) ? "an" : "a"} ${word.toLowerCase()}`;

/** The thing at the start of a sentence: "This headline", "These words". */
export const thisThing = (word: string): string => (word === "About" ? "These words" : `${["Words", "Hours", "Details"].includes(word) ? "These" : "This"} ${word.toLowerCase()}`);

/** How a section is named to its owner: never by the design's own title ("Hero", "Highlights"), but by the words at its top. */
export const PART = "This part of the page";
/** The business detail that lists where the business works: its box, its screen, its change row and a refusal all say this. */
export const AREAS = "Towns and areas you serve";
const PART_LETTERS = 40;

/** A section's own heading as an owner reads it: no bold marks, on one line, cut at 40 letters; "" for a section with none. */
export function partHeading(content: unknown): string {
  if (typeof content !== "object" || content === null) return "";
  const { title, heading } = content as Record<string, unknown>;
  const words = [heading, title].find((value): value is string => typeof value === "string" && value.trim() !== "");
  const line = plainText(words ?? "").replace(/\s+/g, " ").trim();
  return line.length > PART_LETTERS ? `${line.slice(0, PART_LETTERS).trimEnd()}\u2026` : line;
}

/** A section in the middle of a sentence: 'this part of the page: \u201cWhat the bakery makes\u201d'. `which`: its whole name, where another one has the same heading. */
export const partOfPage = (heading: string, which?: string): string => (heading === "" ? PART.charAt(0).toLowerCase() + PART.slice(1) : `${PART.charAt(0).toLowerCase()}${PART.slice(1)}: ${which ?? `\u201c${heading}\u201d`}`);

/** What names a place that is not in the page list: an upload's name, and the words at the top of a page's section. */
export type PlaceMore = { upload?: (src: string) => string | undefined; spot?: (path: string, anchor: string) => string | undefined };

/** Where a button goes, as its owner would say it: a page by its name (and the section of it), "Calls 555 0142", "Emails hello@example.com", the booking link, a file, the demo, another site without its https://; the bare address only when no page has it. */
export function placeName(href: string, pages: readonly { path: string; name: string }[], more: PlaceMore = {}): string {
  const [, scheme = "", rest = ""] = /^(tel|mailto):([^?]*)/i.exec(href) ?? [];
  if (scheme !== "") return `${scheme.toLowerCase() === "tel" ? "Calls" : "Emails"} ${rest.replace(/%20/g, " ")}`;
  if (href === "@booking") return "Your booking link";
  if (href.startsWith("/files/")) return `The file ${href.slice("/files/".length)}`;
  if (href.startsWith("upload:")) return `The file ${more.upload?.(href) ?? "you added"}`;
  const path = href.replace(/[?#].*$/, "").replace(/(.)\/$/, "$1");
  const page = pages.find((entry) => entry.path === path);
  if (!page) return href.replace(/^https?:\/\/(?:www\.)?/i, "").replace(/(.)\/$/, "$1") || href;
  if (/\?try[-]it(=|$)/.test(href)) return `The demo of ${page.name}`;
  const hash = href.indexOf("#");
  const heading = hash === -1 ? undefined : more.spot?.(path, href.slice(hash + 1));
  return heading === undefined ? page.name : `${page.name}, at \u201c${heading}\u201d`;
}

/** A button sent somewhere else, in the change list: "Button “Order a cake” goes to Services", "… calls 555 0142". */
export function buttonGoes(says: string, href: string, pages: readonly { path: string; name: string }[], more: PlaceMore = {}): string {
  const label = says.replace(/\s*[\u2192\u2198\u2193]$/, "").trim();
  const place = placeName(href, pages, more);
  const own1 = `${place.charAt(0).toLowerCase()}${place.slice(1)}`;
  const known = /^@booking$|^\/files\/|^upload:|\?try[-]it(=|$)/.test(href);
  return `Button${label === "" ? "" : ` \u201c${label}\u201d`} ${/^(tel|mailto):/i.test(href) ? own1 : `goes to ${known ? own1 : place}`}`;
}

/** Why a spot is short, in one line. */
export function whyShort(word: string, max: number): string {
  if (word === "Headline" || word === "Small heading" || word === "Title") return "Headlines stay short so they fit on a phone.";
  if (word === "Button") return "Buttons stay short so they fit on one line.";
  return `This spot holds ${max} letters, so the page keeps its shape.`;
}

/** What a save says when the words are longer than the spot, or null when they fit. */
export function tooLong(word: string, length: number, max: number): string | null {
  if (length <= max) return null;
  return thisThing(word).startsWith("These") ? `${thisThing(word)} are ${length} letters. They fit ${max}.` : `${thisThing(word)} is ${length} letters. It fits ${max}.`;
}

/** What happens to a thing after its last day, in one line. `day` is the day in words; `timed` is whether the site rebuilds itself that night. */
export const comesDownLine = (day: string, timed: boolean): string =>
  timed ? `It shows through ${day}, then comes down by itself.` : `It shows through ${day}. After that it comes down the next time you publish a change.`;
export const PAST_DAY = "That day has passed. It comes down as soon as you publish.";

/** The things that end, by the name a change to their last day goes by. */
const ENDING: readonly string[] = ["Special offer"];
export const isEnding = (label: string): boolean => ENDING.includes(label);
/** "Special offer: ends December 27", and "Special offer: no last day" once it is taken out. `today` leaves this year out. */
export const endsRow = (label: string, day: string | null, today: string): string => `${label}: ${day === null ? "no last day" : `ends ${dayWords(day, today)}`}`;
/** The line under a last day (YYYY-MM-DD): that it has passed, or what happens after it. */
export const endsNote = (day: string, today: string, timed: boolean): string => (day < today ? PAST_DAY : comesDownLine(dayWords(day, today), timed));

export const EMPTY_LINE = "This line can't be empty.";
/** The same for the words of a button that can be taken away whole. */
export const EMPTY_BUTTON = "This line can't be empty. To take the button away, press Remove this button.";
/** A section's own button that its design cannot do without, and what can be done instead (hiding the part only where it can be hidden). */
export const neededButton = (canHide: boolean): string => `This part's design always has a button. You can change its words or where it goes${canHide ? ", or hide the whole part" : ""}.`;
/** A section's own button cannot come back beside a row that has taken its place. */
export const OWN_BUTTON_FULL = "This part has two buttons already. Take one of them out, then take this one back.";
/** What the owner reads when a check refuses a change in words meant for the people who build the site. */
export const UNFIT = "Your site's own rules didn't take that change, so nothing was changed. Try it another way, or send to a person.";

/** The field a pointer names in a definition: through objects, the items of lists, and an action's own parts. */
function fieldAt(fields: Fields, pointer: string): Field | undefined {
  let inside: Fields | undefined = fields;
  let found: Field | undefined;
  for (const part of pointer.split("/").slice(1)) {
    if (found?.kind === "list") found = found.of;
    else if (found?.kind === "action") return found;
    else {
      found = inside && Object.prototype.hasOwnProperty.call(inside, part) ? inside[part] : undefined;
      if (found === undefined) return undefined;
    }
    inside = found.kind === "object" ? found.fields : undefined;
  }
  return found;
}

/** The words in a definition that are not on the list, each as one sentence that names the field. */
export function wordProblems(fields: Fields, owner: string, path = ""): string[] {
  const out: string[] = [];
  const check = (field: Field, here: string): void => {
    const named = { word: field.word, ...(field.kind === "list" ? { itemWord: field.itemWord } : {}) };
    for (const [key, word] of Object.entries(named)) {
      if (word !== undefined && !OWNER_WORDS.includes(word)) out.push(`${owner}: the field "${here}" has the ${key} "${word}", which is not one of the plain words an owner reads. Pick one from src/edit-mode/owner-words.ts: ${OWNER_WORDS.join(", ")}.`);
    }
    if (field.kind === "object") out.push(...wordProblems(field.fields, owner, here));
    if (field.kind === "list") check(field.of, here);
  };
  for (const [name, field] of Object.entries(fields)) check(field, path === "" ? name : `${path}.${name}`);
  return out;
}

/** What a field entry carries for the owner: its word, and for a thing inside a list the name a change goes by ("Question 2", "Question 2, answer"). */
export type OwnerNames = { word: string; row?: string };

/** The owner's names for one editable field. `type` is the section's type (none for a document, whose key is `target`); `place` is its item's place when the pointer does not count it. */
export function ownerNames(field: { kind: string; pointer: string; label: string; max?: number }, fields: Fields, where: { type?: string; target?: string }, value: unknown, place?: number): OwnerNames {
  const chosen = fieldAt(fields, field.pointer)?.word;
  const alone = ownerWord({ kind: field.kind, pointer: field.pointer, label: field.label, max: field.max, value, target: where.target, word: chosen });
  const [, listName, at] = field.pointer.split("/");
  const list = listName !== undefined && Object.prototype.hasOwnProperty.call(fields, listName) ? fields[listName] : undefined;
  const word = where.type !== undefined && chosen === undefined && field.kind === "text" && at !== undefined && list?.kind === "list" && list.of.kind === "object" ? boxName(where.type, list.of.fields, nameOf(field.pointer), alone) : alone;
  const known = own(CHANGE_AS, where.type ?? /^item:([a-z]+)\//.exec(where.target ?? "")?.[1] ?? where.target ?? "");
  const named = known === undefined ? undefined : own(known, nameOf(field.pointer))?.replace("#", String(Number(at) + 1));
  if (where.type === undefined || list?.kind !== "list" || at === undefined) return named === undefined ? { word } : { word, row: named };
  const item = itemWord({ label: list.label, itemLabel: list.of.label, type: where.type, word: list.itemWord });
  const numbered = `${item} ${place ?? Number(at) + 1}`;
  return { word, row: named === undefined && word === item ? numbered : `${numbered}, ${(named ?? word).toLowerCase()}` };
}

/** No two fields of one thing go by the same change name: where a design still gives two (a site's own section, say), each gets its number. */
export function distinctNames<T extends { label: string } & OwnerNames>(fields: readonly T[]): T[] {
  const places = new Map<string, T[]>();
  for (const field of fields) places.set(changeName(field), [...(places.get(changeName(field)) ?? []), field]);
  return fields.map((field) => {
    const same = places.get(changeName(field)) ?? [];
    return same.length < 2 ? field : { ...field, row: `${changeName(field)} ${same.indexOf(field) + 1}` };
  });
}

/** Words cut back to a whole word, with one ellipsis and no stray stop before it. */
export function cutAtWord(text: string, letters: number): string {
  const line = plainText(text).replace(/\s+/g, " ").trim();
  if (line.length <= letters) return line;
  const head = line.slice(0, letters - 1);
  const at = head.lastIndexOf(" ");
  return `${(at > letters / 2 ? head.slice(0, at) : head).replace(/[\s.,;:!?-]+$/, "")}\u2026`;
}

/** The same change named by the item it is in, by that item's own first words: "Item 1, price" in "Sourdough loaf" is "Sourdough loaf, price". An item with no words, and a thing in no item, keep the name they have. */
export function byItsWords(name: string, words: string): string {
  // A caption that is a sentence ("Lemon tart.") is a name here.
  const own1 = cutAtWord(words, PART_LETTERS).replace(/\.$/, "");
  const found = /^(.+?) \d+(?:, (.+))?$/.exec(name);
  if (own1 === "" || !found) return name;
  const part = found[2] ?? found[1].toLowerCase();
  return /[?!]$/.test(own1) ? `${own1} ${part.charAt(0).toUpperCase()}${part.slice(1)}` : `${own1}, ${part}`;
}

/** The name a change to a field goes by in the change list, Undo and Redo. A field the code names itself (the brand, the search title) has no word, and goes by that name. */
export const changeName = (field: { label: string; word?: string; row?: string }): string => field.row ?? field.word ?? field.label;
