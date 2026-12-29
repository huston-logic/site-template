// The steps of an ask (build 13, 5.2): each tool call read against the request's own map, said back in the editor's words, and run through
// the draft method its tap uses, inside one step of history (`planApply`). The AI only names things: an id that is not on the map, a value out
// of range or a shape that is not the tool's is refused here, and what the draft refuses is refused there, by the same checks a tap meets. A
// refused call is named and the others land. Nothing here publishes, and nothing here calls the AI.
import { INLINE_MARKS, plainText } from "../../../../src/lib/marks.ts";
import { PAGE_PATH_RE, looksOf } from "../../../../src/blocks/schema.ts";
import { ITEM_WORD } from "../../../../src/edit-mode/item-forms.ts";
import { lookColorWord } from "../../../../src/edit-mode/looks.ts";
import { aThing } from "../../../../src/edit-mode/owner-words.ts";
import { SOCIAL_NETWORKS, WEEKDAYS, clockWords, formatHours, isEmail, type Hours, type Weekday } from "../../../../src/settings/business-facts.ts";
import { closuresNotice, currentSpecialHours, dayAfter, formatDates, isDay, specialHoursProblems, weekdayName, withRegularDays, type SpecialHours } from "../../../../src/settings/special-hours.ts";
import { whichNextDay } from "../../../../src/settings/closure-sentence.ts";
import { replacedLine } from "../../../../src/edit-mode/step-words.ts";
import { NOTICE_MAX } from "../../../../src/settings/notice.ts";
import { MENU_FIXED_MESSAGE } from "../../../../src/settings/menu-fixed.ts";
import { tidyAddress } from "../../../../src/settings/tidy-address.ts";
import { ALT_MAX } from "../../../../src/edit-mode/fields.ts";
import { calledNow, doneLine, undoneLine } from "./done.ts";
import { landedLine, touchedNow, type Stands } from "./landed.ts";
import { LIMITS } from "../../../../src/edit-mode/limit-rows.ts";
import { CANT, twoButtonsLine, type LimitName } from "../../../../src/edit-mode/limits.ts";
import { isObject } from "../../json.ts";
import type { Owner } from "../../types.ts";
import { MAX_ITEMS, MAX_OPERATIONS, MAX_PAGES } from "../../operations.ts";
import { FULL_CHANGES, FULL_ITEMS, FULL_PAGES, type PlanOps, type PlanOutline } from "../drafts.ts";
import { saysTooLittle } from "../own-rules.ts";
import { NEW_SPOT, withSpot } from "../../../../src/edit-mode/spots.ts";
import { STRAY_LINK_STEP, givesOne, namesPage, strayAddress, strayLinks } from "./given-links.ts";
import { MENU_WORDS } from "../places.ts";
import type { LandedStep } from "./about.ts";
import { called } from "../../../../src/edit-mode/thing-names.ts";
import { inNew, movedOn, placeNow, placesAfter, pointerNow, type Places } from "./places.ts";
import { ASK_DOC_KINDS, ASK_LIMITS, type AskBlank, type AskTarget, type LeftButton, type LeftPart } from "./contract.ts";
import { insteadLine, insteadOf, type Instead } from "./instead.ts";
import { regularHours, type AskMap, type ButtonRef, type DocRef, type FieldRef, type ListRef, type PhotoRef, type Place, type SectionRef } from "./context.ts";
import { itemContent, missingLines, withLine, type MissingLine, type Need, type NewWord, type Resolved, type Take } from "./new-words.ts";
import { DOC_DOES, ITEM_DOES, KEEP, LEAVE_TOOL, NEW_PAGE, QUESTION_TOOL, SECTION_DOES, STEP_TOOLS, USUAL, inputOf, schemaOf } from "./tools.ts";

export interface Call {
  name: string;
  input: unknown;
}

/** `called`: its whole name, where its words in quotes don't say which one it is (names.ts). */
interface Beside<T> { to: T; says: string; called?: string; side: "before" | "after" }
type ListTarget = Pick<ListRef, "page" | "where" | "section" | "block" | "pointer" | "word" | "part">;
type Going = Place & { says: string };

/** One checked step. It holds its real targets, so a held ask needs neither the AI nor the map again; plain data, so it can be stored. */
export type Step =
  | { do: "words"; ref: FieldRef; text: string; spot?: Resolved["spot"] }
  | { do: "photo"; ref: PhotoRef; file: { id: string; name: string } | null; alt: string; shows: string }
  | { do: "section-add"; page: string; where: string; /** The section it goes under; no key asks for the very top. */ after: { key: string | null; says: string; called?: string }; type: string; variant: string; title: string; words: Resolved[]; needs: Need[]; spots: { name: string; spot: { page: string; block: number } }[]; /** Its design as a person sees it. */ looks?: string; /** The section it takes the place of: the two are one change. */ instead?: Instead }
  | { do: "section"; page: string; where: string; key: string; says: string; called?: string; act: "move" | "hide" | "show" | "remove" | "put_back" | "design" | "duplicate"; next?: Beside<string>; design?: string; looks?: string; onPhone?: string }
  | { do: "item-add"; list: ListTarget; words: Resolved[]; needs: Need[] }
  | { do: "item"; list: ListTarget; ref: number | string; says: string; called?: string; act: "move" | "hide" | "show" | "remove" | "put_back" | "duplicate"; next?: Beside<number | string> }
  | { do: "button-add"; page: string; where: string; section: string; says: string; called?: string; words: string; goes: Going; look: string }
  | { do: "button"; ref: ButtonRef; words: string; goes: Going | null; look: string }
  | { do: "button-out"; ref: ButtonRef }
  | { do: "button-move"; ref: ButtonRef; direction: "up" | "down"; other: string | null }
  | { do: "doc-add"; kind: string; name: string; values: Record<string, unknown>; photo?: NewPhoto }
  | { do: "doc"; doc: DocRef; act: (typeof DOC_DOES)[number] }
  | { do: "announce"; text: string | null; lastDay: string | null }
  | { do: "announce-down" }
  /** A time that is null is the blank the say-back asks for. `added`: the Worker put the announcement there, not the owner. `quiet`: the ask has an announcement of its own, which stays. */
  | { do: "closure"; from: string; to: string; closed: boolean; opens: string | null; closes: string | null; announce: boolean; added: boolean; quiet?: true }
  | { do: "closure-out"; from: string; to: string }
  | { do: "hours"; hours: Hours; days: Weekday[] }
  | { do: "social"; network: string; label: string; url: string }
  | { do: "menu"; page: string; name: string; act: "add" | "take_out" | "rename" | "move"; label: string; next?: Beside<string> }
  | { do: "style"; pointer: string; value: string; line: string }
  | { do: "page"; name: string; title: string; description: string; menu: boolean; words: NewWord[]; photo?: NewPhoto }
  /** The newest ask's change put back. It stands first, and what follows is made on the page as it then is. */
  | { do: "take_back"; step: string; says: string; label?: string };

/** Steps on the page the plan's own `new_page` makes: its address is not known until it is made. */
const onNew = (page: string): boolean => page === NEW_PAGE;

export interface ReadCalls {
  steps: Step[];
  left: LeftPart[];
  /** A step needs both of its times, a time on a day with no regular hours, or a number only the owner has: too much for one blank, so it is asked. */
  question?: string;
  /** Its answers, where it has them. */
  choices?: string[];
  /** The question is for the business's own phone number or email. */
  own?: true;
}

const oneLine = (text: string, max: number): string => text.replace(/\s+/g, " ").trim().slice(0, max);
export const quote = (words: string, max = 80): string => { const said = oneLine(plainText(words), 400); return `“${said.length > max ? `${said.slice(0, max - 1).trimEnd()}…` : said}”`; };
export const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
/** One of the owner's photos on something new. */
export type NewPhoto = { id: string; name: string; alt: string };
const person = (what: string): LeftPart => ({ what: /[.!?…)]$/.test(what) ? what : `${what}.`, kind: "person" });
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const PHONE = /^\+?[\d\s().-]{7,24}$/;

/** Where the AI says a button goes, as a place the draft takes; null when it is none of this request's places, nor a number, an email or a web address. The draft judges it again, as it does a tap's. */
export function placeOf(to: string, map: AskMap): Going | null {
  const said = to.trim();
  const known = map.places.get(said) ?? (said.startsWith("/") ? map.places.get(said.replace(/(.)\/$/, "$1")) : undefined);
  if (known) return known;
  const demo = /^demo:(\/.*)$/.exec(said);
  if (demo && map.places.has("demo") && map.pages.has(demo[1])) return { href: `${demo[1]}?try-it`, says: `the demo of ${map.pages.get(demo[1])?.name ?? demo[1]}` };
  const number = said.replace(/^tel:/i, "");
  if (PHONE.test(number)) return { href: `tel:${number.startsWith("+") ? "+" : ""}${number.replace(/\D/g, "")}`, says: `calls ${number}` };
  const address = said.replace(/^mailto:/i, "");
  if (isEmail(address)) return { href: `mailto:${address}`, says: `emails ${address}` };
  const web = tidyAddress(said);
  return /^https:\/\/[^\s/]+\.[^\s]+$/.test(web) ? { href: web, says: web.replace(/^https:\/\/(?:www\.)?/, "").replace(/\/$/, "") } : null;
}

type Got<T> = T | string;
const failed = <T>(got: Got<T>): got is string => typeof got === "string";

/** Words for a line: one that takes no formatting gets them plain, never with the marks showing as letters. */
const fitting = (text: string, marks: readonly string[] | undefined): string => (marks === undefined || marks.length === 0 ? plainText(text, INLINE_MARKS) : text).trim();

/**
 * Words whose links name a place as <places> does ("spot2", "booking", "/contact", a file's id): each becomes that place's own address. One
 * section may wait for its address, which the draft gives it as the words are saved. A string is why not.
 */
function linked(text: string, marks: readonly string[] | undefined, map: AskMap): Got<{ text: string; spot?: Resolved["spot"] }> {
  if (!marks?.includes("link")) return { text };
  let spot: Resolved["spot"];
  let two = false;
  const out = text.replace(/\]\(([^()\s]+)\)/g, (whole, to: string) => {
    const place = map.places.get(to) ?? (/^demo:/.test(to) ? placeOf(to, map) : null);
    if (!place) return whole;
    if ("href" in place) return `](${place.href})`;
    const { page, block } = place.spot;
    const anchor = map.site.linkTo.spots.find((entry) => entry.page === page && entry.block === block)?.anchor ?? null;
    if (anchor !== null) return `](${page}#${anchor})`;
    two ||= spot !== undefined && (spot.page !== page || spot.block !== block);
    spot = place.spot;
    return `](${page}#${NEW_SPOT})`;
  });
  return two ? "words with links to two parts of a page. Ask for one of them at a time" : { text: out, ...(spot ? { spot } : {}) };
}

/** The words before their section has its address: the link goes to the page, for the moment it takes to save the rest. */
const beforeSpot = (word: Resolved): Resolved => (word.spot ? { ...word, text: withSpot(word.text, word.spot.page, word.spot.page) } : word);

/** The line a word is for: by its name, or by the last part of a path written for an item that is there ("items/4/question"). Null when it is no line. */
function lineFor(name: string, takes: readonly Take[]): { take: Take; name: string } | null {
  const whole = takes.find((entry) => entry.name === name.replace(/\/[1-9]\d?\//, "/n/"));
  if (whole) return { take: whole, name };
  const last = name.slice(name.lastIndexOf("/") + 1);
  const take = name.includes("/") ? takes.find((entry) => entry.name === last) : undefined;
  return take ? { take, name: last } : null;
}

/** The words of a new thing: each a line it takes, each photo one of the owner's files and each button a known place. A string is why not. */
function wordsFor(given: NewWord[], takes: readonly Take[], map: AskMap): Got<{ words: Resolved[]; spots: { name: string; spot: { page: string; block: number } }[] }> {
  const words: Resolved[] = [];
  const spots: { name: string; spot: { page: string; block: number } }[] = [];
  for (const raw of given) {
    const line = lineFor(raw.name.trim(), takes);
    if (!line) return `it has no line called "${oneLine(raw.name, 40)}"`;
    const { take } = line;
    const word = { ...raw, name: line.name, text: fitting(raw.text, take.marks) };
    if (word.text.trim() === "" && word.target.trim() === "") continue;
    if (words.some((entry) => entry.name === word.name)) return "the same line was written twice";
    if (take.kind === "photo") {
      const file = map.files.get(word.target.trim());
      if (file?.kind !== "photo") return "it needs a photo from your files";
      words.push({ ...word, src: `upload:${word.target.trim()}`, file: file.name });
    } else if (take.kind === "button") {
      const goes = placeOf(word.target, map);
      if (!goes) return "its button did not say where it goes";
      if ("spot" in goes) spots.push({ name: word.name, spot: goes.spot });
      words.push({ ...word, href: "href" in goes ? goes.href : "/" });
    } else {
      const made = linked(word.text, take.marks, map);
      if (failed(made)) return made;
      words.push({ ...word, ...made });
    }
  }
  return { words, spots };
}

/** What a regular day opens and closes at; null when it is closed or no hours are set. */
const usualOn = (hours: Hours | null, day: string): { opens: string; closes: string } | null => {
  const found = hours?.[weekdayName(day).toLowerCase() as Weekday];
  return found === undefined || found === "closed" ? null : found;
};

function closureOf(input: Record<string, unknown>, map: AskMap, asked: string): Got<Step> | { question: string; choices?: string[] } {
  const { from, to } = input as { from: string; to: string };
  const { today } = map.site;
  if (!isDay(from) || !isDay(to) || to < from) return "a day off that did not say which days";
  if (input.do === "remove") return { do: "closure-out", from, to };
  const which = whichNextDay(asked, from, today);
  if (which !== null) return which;
  const soon = from <= dayAfter(today, 7);
  if (input.closed === true) return { do: "closure", from, to, closed: true, opens: null, closes: null, announce: input.announce === true, added: false };
  const hours = regularHours(map.site);
  const usual = usualOn(hours, from);
  for (let day = from; day < to; day = dayAfter(day, 1)) if (JSON.stringify(usualOn(hours, dayAfter(day, 1))) !== JSON.stringify(usual)) if (input.opens === USUAL || input.closes === USUAL) return { question: `What time do you open and close from ${formatDates(from, to, today)}?` };
  let opens = input.opens as string;
  let closes = input.closes as string;
  // "Closing early" with both times empty still says which one is meant.
  if (opens === "" && closes === "" && usual !== null) {
    if (/\bclos/i.test(asked) && !/\bopen/i.test(asked)) opens = USUAL;
    else if (/\bopen/i.test(asked) && !/\bclos/i.test(asked) && /\blate\b|\bearly\b/i.test(asked) && !/\bopen (?:till|until|to)\b|\bstay/i.test(asked)) closes = USUAL;
  }
  if ((opens === USUAL || closes === USUAL) && usual === null) return { question: `What time do you open and close on ${formatDates(from, to, today)}?` };
  if (opens === USUAL) opens = usual?.opens ?? "";
  if (closes === USUAL) closes = usual?.closes ?? "";
  if (opens === "" && closes === "") return { question: `What time do you open and close on ${formatDates(from, to, today)}?` };
  if ([opens, closes].some((time) => time !== "" && !TIME.test(time))) return "different hours with a time that is not one";
  // Someone may already be on their way: different hours in the coming week are also said at the top of the site. The say-back shows it first.
  return { do: "closure", from, to, closed: false, opens: opens === "" ? null : opens, closes: closes === "" ? null : closes, announce: input.announce === true || soon, added: input.announce !== true && soon };
}

/**
 * Whether a call holds nothing to do: the thing it is about, or the one value it brings, is empty. A model fills a tool in that way beside the
 * change it means, so it is dropped and never told to the owner. A call that does say something, and gets it wrong, is still named.
 */
function givesNothing(name: string, input: Record<string, unknown>, map: AskMap): boolean {
  const none = (...keys: string[]): boolean => keys.every((key) => String(input[key]).trim() === "");
  const empty = (key: string): boolean => (input[key] as unknown[]).length === 0;
  switch (name) {
    // A button always says something, so no words for one is no change.
    case "change_text": return (input.changes as { field: string; text: string }[]).every(({ field, text }) => text.trim() === "" && (field.trim() === "" || map.buttons.has(field.trim())));
    case "set_photo": return none("photo") || (none("file") && input.shows === "same");
    case "add_section": return none("design") && empty("words");
    case "add_item": return none("list") && empty("words");
    case "item": return none("list");
    case "button": return none("words", "goes_to") && (input.do === "add" || none("button") || (input.do === "change" && input.look === "same"));
    case "add_doc": return none("name", "url", "description", "body");
    case "doc": return none("doc");
    case "set_announcement": return input.do === "put_up" && none("text") && (none("last_day") || input.last_day === KEEP);
    case "set_hours": return empty("days");
    case "set_menu": return none("page") || (input.do === "rename" && none("name"));
    case "set_style": return none("value");
    case "new_page": return none("name", "title", "description") && empty("words");
    default: return false;
  }
}

/** One call as a step, or why it is not one, in plain words that go after "I couldn't do". */
function readStep(name: string, input: Record<string, unknown>, map: AskMap, asked: string): Got<Step[]> | { question: string; choices?: string[] } {
  const s = (key: string): string => String(input[key]).trim();
  const n = (key: string): number => Number(input[key]);
  const pagePath = typeof input.page === "string" && name !== "set_menu" ? s("page") : map.page;
  const page = map.pages.get(pagePath);
  const where = onNew(pagePath) ? "the new page" : (page?.name ?? pagePath);
  const sectionAt = (number: number): SectionRef | undefined => (onNew(pagePath) ? { number, key: `${NEW_PAGE}${number}`, type: "", says: "", out: false, hidden: false, isNew: true, designs: [], design: "", full: false } : page?.sections.find((section) => section.number === number));
  /** Where a section is asked to go, by a number that may not be there: 0 is above the top one, one past the end is the last, and beside a section that was taken out is under the one before it. */
  const under = (number: number): { key: string | null; says: string } | undefined => {
    const there = sectionAt(number);
    if (there && !there.out) return there;
    const near = page?.sections.filter((section) => !section.out && section.number < number).at(-1);
    return near ?? (page && Number.isFinite(number) ? { key: null, says: "" } : undefined);
  };
  /** The owner's photo a new thing brings; null for none, and why when it is not one of theirs. */
  const photoOf = (): NewPhoto | null | string => {
    if (s("photo") === "") return null;
    const file = map.files.get(s("photo"));
    return file?.kind === "photo" ? { id: s("photo"), name: file.name, alt: s("photo_shows") } : "a photo that is not in your files";
  };
  const sided = (): "before" | "after" => (input.side === "before" ? "before" : "after");
  /** What a move goes beside, and on which side. A place before the first or past the last is that end: beside the first or last of the others, or null when there is none. */
  const beside = <T extends { hidden?: boolean }>(shown: readonly T[], it: T, named: () => T | undefined): [T | null | undefined, "before" | "after"] => {
    const to = n("to");
    if (to >= 1 && to <= shown.length) return [named(), sided()];
    const others = shown.filter((one) => one !== it && !one.hidden);
    return to < 1 ? [others[0] ?? null, "before"] : [others.at(-1) ?? null, "after"];
  };
  switch (name) {
    case "change_text": {
      const changes = input.changes as { field: string; text: string }[];
      const out: Step[] = [];
      for (const change of changes) {
        const ref = map.fields.get(change.field.trim());
        const button = map.buttons.get(change.field.trim());
        // Empty words for nothing named, or for a button, are not a change.
        if (change.text.trim() === "" && (button || change.field.trim() === "")) continue;
        if (button) out.push({ do: "button", ref: button, words: fitting(change.text, undefined), goes: null, look: "same" });
        else if (ref && out.some((step) => step.do === "words" && step.ref === ref)) return `two different versions of ${ref.name}`;
        else if (ref) {
          const made = linked(fitting(change.text, ref.marks), ref.marks, map);
          if (failed(made)) return `${ref.name}: ${made}`;
          if (made.spot && !ref.target.startsWith("/")) return `${ref.name}: that part of the page has no address yet. Link to the page itself`;
          out.push({ do: "words", ref, ...made });
        } else return "a change to words I could not find";
      }
      return out.length === 0 ? "a change that named no words" : out;
    }
    case "set_photo": {
      const ref = map.photos.get(s("photo"));
      if (!ref) return "a change to a photo I could not find";
      if (s("file") === "") return s("shows") === "same" ? "a photo change that did not say what to change" : [{ do: "photo", ref, file: null, alt: String(ref.now.alt ?? ""), shows: s("shows") }];
      const file = map.files.get(s("file"));
      if (file?.kind !== "photo") return "a photo that is not in your files";
      return [{ do: "photo", ref, file: { id: s("file"), name: file.name }, alt: s("description"), shows: s("shows") }];
    }
    case "add_section": {
      const [type, variant] = s("design").split("/");
      const choice = map.choices.find((entry) => entry.type === type && entry.variant === variant);
      const after = under(n("after"));
      if (!choice) return "a new part of a kind this site does not have";
      if (!after) return `a new part on ${where} that did not say where it goes`;
      // A sentence of the design's example is nobody's words: it counts as not written.
      const made = wordsFor((input.words as NewWord[]).map((word) => (choice.examples.includes(word.text.trim()) ? { ...word, text: "" } : word)), choice.takes, map);
      if (failed(made)) return `a new part on ${where}: ${made}`;
      return [{ do: "section-add", page: pagePath, where, after: { key: after.key, says: after.says, ...whole(after) }, type, variant, ...(choice.looks === undefined ? {} : { looks: choice.looks }), title: choice.title, needs: choice.needs, ...made }];
    }
    case "section": {
      const section = sectionAt(n("section"));
      if (!section || onNew(pagePath)) return `a part of ${where} I could not find`;
      const act = input.do as (typeof SECTION_DOES)[number];
      const base = { do: "section" as const, page: pagePath, where, key: section.key, says: section.says, ...whole(section), act };
      if (act === "design") return section.designs.includes(s("design")) ? [{ ...base, design: s("design"), ...(section.looks?.[s("design")] === undefined ? {} : { looks: section.looks[s("design")] }), ...(section.onPhone?.[s("design")] === undefined ? {} : { onPhone: section.onPhone[s("design")] }) }] : `a design ${nameOf(section)} does not have`;
      if (act !== "move") return [base];
      // Above the top or past the end: the layout's own rule says how far it could go.
      const [next, side] = beside((page?.sections ?? []).filter((one) => !one.out), section, () => sectionAt(n("to")));
      if (next === null) return `moving ${nameOf(section)}, which is the only part there`;
      if (!next || next.out || next.key === section.key) return `moving ${nameOf(section)}, which did not say where to`;
      return [{ ...base, next: { to: next.key, says: next.says, ...whole(next), side } }];
    }
    case "add_item":
    case "item": {
      const list = map.lists.get(s("list"));
      if (!list) return "a change to a list I could not find";
      const target: ListTarget = { page: list.page, where: list.where, section: list.section, block: list.block, pointer: list.pointer, word: list.word, ...(list.part === undefined ? {} : { part: list.part }) };
      if (name === "add_item") {
        const made = wordsFor(input.words as NewWord[], list.takes, map);
        return failed(made) ? `${aThing(list.word)} on ${list.where}: ${made}` : [{ do: "item-add", list: target, words: made.words, needs: list.needs }];
      }
      const item = list.items[n("item") - 1];
      if (!item) return `${aThing(list.word)} on ${list.where} I could not find`;
      const act = input.do as (typeof ITEM_DOES)[number];
      const base = { do: "item" as const, list: target, ref: item.ref, says: item.says, ...whole(item), act };
      if (act !== "move") return [base];
      const [next, side] = beside(list.items.filter((one) => !one.out), item, () => list.items[n("to") - 1]);
      if (next === null) return `moving ${aThing(list.word)}, which is the only one there`;
      return !next || next.out || next === item ? `moving ${aThing(list.word)}, which did not say where to` : [{ ...base, next: { to: next.ref, says: next.says, ...whole(next), side } }];
    }
    case "button": {
      const goes = s("goes_to") === "" ? null : placeOf(s("goes_to"), map);
      if (s("goes_to") !== "" && goes === null) return `a button to a place I could not find (${oneLine(s("goes_to"), 60)})`;
      if (input.do === "add") {
        const section = sectionAt(n("section"));
        if (!section || section.out) return `a button on ${where} that did not say which part it goes in`;
        if (goes === null) return `a button under ${nameOf(section)} that did not say where it goes`;
        // A third button: which of the two it takes the place of is the owner's to say.
        // Only the buttons under its words count: the link an entry of a list carries is that entry's own.
        const there = [...map.buttons.values()].filter((entry) => entry.page === pagePath && entry.section === section.key && (entry.row !== undefined || !/\/content\/[^/]+\/(\d+|@[^/]+)\//.test(entry.pointer))).map((entry) => entry.words);
        if (section.full && there.length >= 2) return { question: twoButtonsLine(there), choices: there };
        return [{ do: "button-add", page: pagePath, where, section: section.key, says: section.says, ...whole(section), words: fitting(s("words"), undefined), goes, look: s("look") }];
      }
      const ref = map.buttons.get(s("button"));
      if (!ref) return "a change to a button I could not find";
      if (input.do === "remove") return [{ do: "button-out", ref }];
      if (input.do === "move") {
        const beside = [...map.buttons.values()].filter((entry) => entry.page === ref.page && entry.section === ref.section && entry.row !== undefined && entry.row.list === ref.row?.list);
        const at = beside.indexOf(ref);
        const other = beside[at === 0 ? 1 : at - 1];
        return [{ do: "button-move", ref, direction: at === 0 ? "down" : "up", other: at === -1 || !other ? null : other.words }];
      }
      return s("words") === "" && goes === null && s("look") === "same" ? "a button change that did not say what to change" : [{ do: "button", ref, words: fitting(s("words"), undefined), goes, look: s("look") }];
    }
    // With nothing to take back, the draft says why.
    case "take_back": return [{ do: "take_back", step: map.last?.step ?? "", says: map.last?.says ?? "", ...(map.last?.label === undefined ? {} : { label: map.last.label }) }];
    case "add_doc": {
      const kind = s("kind");
      if (!(ASK_DOC_KINDS as readonly string[]).includes(kind)) return "an item I could not make";
      const paragraphs = String(input.body).split(/\n\s*\n|\n/).map((text) => text.trim()).filter((text) => text !== "");
      const values: Record<string, unknown> =
        kind === "events" ? { name: s("name"), start: s("start"), end: s("end"), place: s("place"), description: s("description") }
        : kind === "team" ? { name: s("name"), role: s("role") }
        : kind === "posts" ? { title: s("name"), description: s("description"), body: paragraphs.map((text) => ({ type: "paragraph", text })) }
        : { title: s("name"), url: s("url") };
      const photo = photoOf();
      if (typeof photo === "string") return photo;
      return [{ do: "doc-add", kind, name: s("name"), values, ...(photo ? { photo } : {}) }];
    }
    case "doc": {
      const doc = map.docs.get(s("doc"));
      if (!doc) return "an item I could not find";
      return [{ do: "doc", doc, act: input.do as (typeof DOC_DOES)[number] }];
    }
    case "set_announcement": {
      if (input.do === "take_down") return [{ do: "announce-down" }];
      const { endsOn } = map.site.notice;
      // A day that has passed is not one to keep: the new words would never show.
      const day = s("last_day") === KEEP ? (endsOn !== null && endsOn >= map.site.today ? endsOn : "") : s("last_day");
      if (day !== "" && !isDay(day)) return "an announcement with a last day that is not one";
      if (s("text") === "" && day === "") return "an announcement with no words";
      return [{ do: "announce", text: s("text") === "" ? null : s("text"), lastDay: day === "" ? null : day }];
    }
    case "set_closure": {
      const made = closureOf(input, map, asked);
      return failed(made) || "question" in made ? made : [made];
    }
    case "set_hours": {
      const days = input.days as Weekday[];
      const now = regularHours(map.site) ?? (Object.fromEntries(WEEKDAYS.map((day) => [day, "closed"])) as Hours);
      const hours: Hours = { ...now };
      if (days.length === 0) return "a change to your hours that named no day";
      for (const day of days) {
        const was = now[day];
        const opens = s("opens") === USUAL || s("opens") === "" ? (was === "closed" ? "" : was.opens) : s("opens");
        const closes = s("closes") === USUAL || s("closes") === "" ? (was === "closed" ? "" : was.closes) : s("closes");
        if (input.closed === true) hours[day] = "closed";
        else if (TIME.test(opens) && TIME.test(closes)) hours[day] = { opens, closes };
        else return `your hours on ${upper(day)}, which need both an opening and a closing time`;
      }
      return [{ do: "hours", hours, days }];
    }
    case "set_social": {
      const network = SOCIAL_NETWORKS.find((entry) => entry.id === input.network);
      return network ? [{ do: "social", network: network.id, label: network.label, url: s("address") === "" ? "" : tidyAddress(s("address")) }] : "a social link of a kind this site does not show";
    }
    case "set_menu": {
      const path = s("page").replace(/(.)\/$/, "$1");
      const found = map.pages.get(path);
      if (!found || !PAGE_PATH_RE.test(path)) return "a menu change for a page I could not find";
      const act = input.do as "add" | "take_out" | "rename" | "move";
      const base = { do: "menu" as const, page: path, name: found.name, act, label: s("name") === "" ? found.name : s("name") };
      if (act !== "move") return act === "rename" && s("name") === "" ? "a new menu name that was empty" : [base];
      const next = map.pages.get(s("next_to"));
      return !next || s("next_to") === path ? `moving ${quote(found.name)} in the menu, which did not say where to` : [{ ...base, next: { to: s("next_to"), says: next.name, side: sided() } }];
    }
    case "set_style": {
      const { brand } = map.site;
      const what = s("what");
      const value = s("value");
      if (!brand) return "a change of look";
      if (what === "look") {
        const look = map.looks.get(value) ?? [...map.looks.values()].find((entry) => entry.name.toLowerCase() === value.toLowerCase());
        return look ? [{ do: "style", pointer: "/look", value: look.id, line: `The look of the site: ${look.name}, with new fonts too: ${look.fonts}` }] : "a look this site does not have";
      }
      if (what === "main_color" || what === "accent_color") {
        const hex = value.toLowerCase();
        if (!/^#[0-9a-f]{6}$/.test(hex)) return "a color I could not read";
        return [{ do: "style", pointer: what === "main_color" ? "/colors/brand" : "/colors/accent", value: hex, line: `The ${what === "main_color" ? "main" : "accent"} color of the site: ${lookColorWord(hex)}` }];
      }
      const role = what === "heading_font" ? "display" : what === "body_font" ? "body" : "accent";
      const font = brand.options[role].find((entry) => entry.id === value || entry.name.toLowerCase() === value.toLowerCase());
      return font ? [{ do: "style", pointer: `/fonts/${role}`, value: font.id, line: `The ${role === "display" ? "heading" : role} font: ${font.name}` }] : "a font this site does not have";
    }
    default:
      if (s("name") === "") return "a new page with no name";
      const photo = photoOf();
      return typeof photo === "string" ? photo : [{ do: "page", name: s("name"), title: s("title"), description: s("description"), menu: input.menu === true, words: input.words as NewWord[], ...(photo ? { photo } : {}) }];
  }
}

/** The business's own phone number or email, when a step gives it a new one. */
const ownNumber = (step: Step): "phone" | "email" | null =>
  step.do !== "words" || step.ref.target !== "settings:business" || step.text.trim() === "" || step.text === step.ref.now ? null : step.ref.pointer === "/phone" ? "phone" : step.ref.pointer === "/email" ? "email" : null;

/**
 * Whether a step writes an address nobody gave: in a link, as a button's place, or as a video's or a social page's own. The one check for every
 * way an ask can write one, so a held ask and a plan are judged with it too: they hold only steps that passed.
 */
function writesStray(map: AskMap, asked: string): (step: Step) => boolean {
  const { business } = map.site;
  const words = [...map.fields.values()].map((ref) => ref.now);
  const given = { said: asked, facts: business, words };
  // Where a button on the page goes was shown with it, so another one may go there too.
  const shown = new Set([...map.buttons.values()].map((ref) => ref.href));
  const stray = strayAddress(given);
  const inWords = strayLinks(given);
  const button = (href: string): boolean => stray(href) && !shown.has(href);
  /** A whole line that is an address, as a video's is. */
  const address = (text: string): boolean => /^https?:\/\/\S+$/i.test(tidyAddress(text)) && stray(tidyAddress(text));
  const line = (text: string): boolean => inWords(text) !== null || address(text);
  return (step) => {
    switch (step.do) {
      case "words": {
        const kind = ownNumber(step);
        // The business's own is what every call and email link uses: only what the owner typed, whatever a page says.
        return kind === null ? line(step.text) : strayAddress({ said: asked, words: [] })(`${kind === "phone" ? "tel" : "mailto"}:${step.text.trim()}`);
      }
      case "section-add":
      case "item-add": return step.words.some((word) => (word.href !== undefined ? button(word.href) : line(word.text)));
      case "button":
      case "button-add": return step.goes !== null && "href" in step.goes && button(step.goes.href);
      case "doc-add": return Object.values(step.values).some((value) => (typeof value === "string" ? line(value) : Array.isArray(value) && value.some((part) => isObject(part) && line(String(part.text)))));
      case "announce": return step.text !== null && line(step.text);
      case "social": return step.url !== "" && address(step.url) && !namesPage(asked, step.url, SOCIAL_NETWORKS.find((entry) => entry.id === step.network)?.hosts ?? []);
      case "page": return step.words.some((word) => line(word.text));
      default: return false;
    }
  };
}

/** The lines of a change_text one by one, so one that does not fit takes no other with it. Two versions of one line stay together: which is meant is not for us to pick. */
function oneByOne(call: Call, tools: readonly unknown[]): Call[] {
  const { name, input } = call;
  if (name !== "change_text" || !isObject(input) || !Array.isArray(input.changes) || input.changes.length < 2) return [call];
  // What does not fit in the call itself is the whole call's, and is named once.
  if (inputOf(tools, name, { ...input, changes: [] }) === undefined) return [call];
  const lines = new Map<unknown, unknown[]>();
  for (const change of input.changes as unknown[]) {
    const read = isObject(change) && typeof change.field === "string" && typeof change.text === "string";
    const line = read ? String(change.field).trim() : {};
    const said = lines.get(line) ?? [];
    if (!said.some((other) => read && isObject(other) && other.text === change.text)) lines.set(line, [...said, change]);
  }
  return [...lines.values()].map((changes) => ({ name, input: { ...input, changes } }));
}

/**
 * In the first call no tool takes a page: every number and id is of the page the ask is about. A model may say it all the same. That page is
 * dropped; another one is not done here, where it would change the wrong page, and is named for the owner to ask there.
 */
function onThisPage(call: Call, tools: readonly unknown[], map: AskMap): Call | LeftPart {
  const { name, input } = call;
  const { properties } = (schemaOf(tools, name) ?? {}) as { properties?: Record<string, unknown> };
  // Only the first call can ask the owner; a plan's own calls say their page, and a tool that takes one keeps it.
  const first = schemaOf(tools, QUESTION_TOOL) !== undefined;
  if (!first || properties === undefined || "page" in properties || name === LEAVE_TOOL || !isObject(input) || typeof input.page !== "string" || input.page.trim() === "") return call;
  const { page: given, ...rest } = input;
  const said = given.trim().replace(/(.)\/$/, "$1");
  const named = (path: string): boolean => map.pages.get(path)?.name.toLowerCase() === said.toLowerCase();
  if (said === map.page || (!map.pages.has(said) && named(map.page))) return { name, input: rest };
  const page = map.pages.get(said) ?? map.pages.get([...map.pages.keys()].find(named) ?? "");
  return page === undefined ? person("A change on a page I could not find") : { what: `A change on ${quote(page.name)}, which is another page. Open that page and ask there.` };
}

/** What the AI offers in place of a part it left out: a line and the button that says yes to it. */
function offered(given: unknown): Pick<LeftPart, "button"> {
  const offer = oneLine(typeof given === "string" ? given : "", ASK_LIMITS.maxReasonChars).replace(/^(?:instead,? )?i (?:can|could)(?: also)? /i, "").replace(/[.!\s]+$/, "");
  if (offer === "") return {};
  const does = offer.charAt(0).toLowerCase() + offer.slice(1);
  return { button: { label: "Yes, do that", go: "ask", says: `I can ${does}.`, ask: `Yes, ${does}` } };
}

/** A new section that could not be made as it was written: where it was to go, and its words. */
interface Unread { page: string; after: string | null; words: Resolved[] }
const unreadOf = (input: Record<string, unknown>, map: AskMap): Unread => {
  const page = typeof input.page === "string" && input.page.trim() !== "" ? input.page.trim() : map.page;
  const after = map.pages.get(page)?.sections.filter((section) => !section.out && section.number <= Number(input.after)).at(-1);
  return { page, after: after?.key ?? null, words: (input.words as NewWord[]).filter((word) => word.target.trim() === "").map((word) => ({ ...word })) };
};

/**
 * Reads a reply's step calls in order. A call that cannot be read, or names what is not on the map, is left out and named. `asked` is this ask, with
 * the ones it answers; `said` is all the owner said in the conversation, read only for web addresses, phone numbers and email addresses.
 */
export function readCalls(calls: readonly Call[], tools: readonly unknown[], map: AskMap, asked: string, said = asked): ReadCalls {
  const out: ReadCalls = { steps: [], left: [] };
  const unread: Unread[] = [];
  const stray = writesStray(map, said);
  /** Two calls for the regular hours are one change: the second starts from the week the first left. */
  let week: Extract<Step, { do: "hours" }> | null = null;
  const each = calls.map((call) => onThisPage(call, tools, map)).flatMap((call): (Call | LeftPart)[] => ("what" in call ? [call] : oneByOne(call, tools)));
  for (const call of each) {
    if ("what" in call) { out.left.push(call); continue; }
    const input = inputOf(tools, call.name, call.input);
    if (input === undefined) {
      out.left.push(person("A change I did not understand"));
      continue;
    }
    if (call.name === LEAVE_TOOL) {
      const what = oneLine(String(input.what), ASK_LIMITS.maxReasonChars);
      const called = oneLine(String(input.name ?? ""), ASK_LIMITS.maxReasonChars) ?? "";
      if (what !== "") out.left.push({ what, ...(called === "" ? {} : { name: called }), kind: input.kind === "build" ? "build" : "person", ...offered(input.instead) });
      continue;
    }
    if (!(STEP_TOOLS as readonly string[]).includes(call.name)) continue;
    if (givesNothing(call.name, input, map)) continue;
    const read = readStep(call.name, input, week === null ? map : { ...map, site: { ...map.site, business: { ...map.site.business, hours: week.hours } } }, asked);
    if (call.name === "add_section" && (typeof read === "string" || "question" in read || read.some((step) => stray(step) || missingOf(step).some((line) => line.kind === "photo")))) unread.push(unreadOf(input, map));
    if (typeof read === "string") out.left.push(person(upper(read)));
    else if ("question" in read) {
      out.question = read.question;
      out.choices = read.choices;
    }
    else for (const step of read) {
      const kind = ownNumber(step);
      if (kind !== null && !givesOne(said, kind) && stray(step)) { out.own = true; out.choices = undefined; out.question = kind === "phone" ? "What phone number should your site show?" : "What email address should your site show?"; continue; }
      // The owner's to give, so it has no other way beside it.
      if (stray(step)) { out.left.push({ what: `${stepLine(step, map.site.today)} (${STRAY_LINK_STEP}).` }); continue; }
      // A photo cannot be asked for in words: what it needs is said, and it is the owner's to add.
      const photos = missingOf(step).filter((line) => line.kind === "photo").length;
      if (photos === 0 && step.do === "hours" && week !== null) out.steps[out.steps.indexOf(week)] = week = { ...step, days: [...new Set([...week.days, ...step.days])] };
      else if (photos === 0) out.steps.push(step.do === "hours" ? (week = step) : step);
      else out.left.push({ what: `${upper(newThing(step))} needs ${photos === 1 ? "one of your photos" : `${photos} of your photos`}. Add ${photos === 1 ? "it" : "them"} to your files, then ask again.` });
    }
  }
  out.steps = asOneChange(out.steps, unread, map);
  // It stands first, once: what the owner wants instead is made on the page as it was before.
  const back = out.steps.find((step) => step.do === "take_back");
  if (back) out.steps = [back, ...out.steps.filter((step) => step.do !== "take_back")];
  // The owner's own notice is the one that shows: a closure beside it writes no standard line over it.
  if (out.steps.some((step) => step.do === "announce")) out.steps = out.steps.map((step) => (step.do === "closure" ? { ...step, announce: false, added: false, quiet: true } : step));
  return out;
}

// ---- Said back ----

const inList = (step: { list: ListTarget }): string => step.list.word.toLowerCase();
type Name = { says: string; called?: string };
const whole = (one: Name): { called?: string } => (one.called === undefined ? {} : { called: one.called });
/** A part, or what a thing goes beside: its words in quotes, or its whole name where those don't say which it is. */
export const nameOf = (one: Name | undefined): string => one?.called ?? (one ? called(one.says) : "");
export const itemName = (step: { list: ListTarget } & Name): string => step.called ?? `the ${inList(step)}${step.says === "" ? "" : ` ${called(step.says)}`}`;
export const buttonName = (ref: ButtonRef): string => `the button ${quote(ref.words)}${ref.inPart === undefined ? "" : ` in ${ref.inPart}`}`;
/** What a visitor reads on a new entry, then what its photo shows: that one is only told to people who can't see it. */
const newItemSays = (step: { list: ListTarget; words: readonly Resolved[] }): string => {
  const texts = step.words.filter((word) => word.src === undefined).map((word) => quote(word.text, 90));
  const photos = step.words.filter((word) => word.src !== undefined).map((word) => quote(word.text, 90));
  return `${texts.length === 0 ? "" : `: ${texts.join(", ")}`}${photos.length === 0 ? "" : `, ${inList(step) === "photo" ? "showing" : "with a photo showing"} ${photos.join(" and ")}`}`;
};
export const sideWords = (side: "before" | "after"): string => (side === "before" ? "just above" : "just below");

export function eventWhen(start: string, today: string): string {
  if (!isDay(start.slice(0, 10))) return "";
  return `, ${formatDates(start.slice(0, 10), start.slice(0, 10), today)}${TIME.test(start.slice(11)) ? ` at ${clockWords(start.slice(11))}` : ""}`;
}

/** Whether a step leaves nothing where there were words, or a social link. A model may send "" without meaning it, so it never happens unseen. */
export const empties = (step: Step): boolean => (step.do === "words" ? plainText(step.text).trim() === "" && step.ref.now.trim() !== "" : step.do === "social" && step.url === "");

/** The steps as they are listed: what is taken out of a line first, so it is never the last of many. */
export const listed = (steps: readonly Step[]): Step[] => [...steps.filter(empties), ...steps.filter((step) => !empties(step))];

/**
 * An ask can only add a section and take one out, so a section made into another kind comes as both: a new one right beside the old, with its
 * words. That is one change, at the old one's place. A new one that could not be read takes the taking out with it: alone it would only lose
 * the words the owner meant to keep.
 */
function asOneChange(steps: readonly Step[], unread: readonly Unread[], map: AskMap): Step[] {
  const out = [...steps];
  for (const gone of steps) {
    if (gone.do !== "section" || gone.act !== "remove") continue;
    const shown = (map.pages.get(gone.page)?.sections ?? []).filter((section) => !section.out);
    const at = shown.findIndex((section) => section.key === gone.key);
    const old = shown[at];
    if (old?.holds === undefined) continue;
    const { key, says, type, holds } = old;
    const it = { key, says, ...whole(old), type, holds };
    const beside = (after: string | null): boolean => after === key || after === (shown[at - 1]?.key ?? null);
    for (const add of out) {
      if (add.do !== "section-add" || add.instead !== undefined || add.page !== gone.page || !beside(add.after.key)) continue;
      const instead = insteadOf(it, add);
      if (instead === null) continue;
      const [first, second] = [out.indexOf(add), out.indexOf(gone)].sort((a, b) => a - b);
      out.splice(second, 1);
      out[first] = { ...add, instead };
      break;
    }
    if (out.includes(gone) && unread.some((add) => add.page === gone.page && beside(add.after) && insteadOf(it, { type: "", title: "", variant: "", words: add.words }) !== null)) out.splice(out.indexOf(gone), 1);
  }
  return out;
}

/** What a step will do, in one line of the editor's own words: made from the step, never from what the AI said about it. */
export function stepLine(step: Step, today: string): string {
  switch (step.do) {
    case "words": {
      const what = `${step.ref.name}${step.ref.where === "" ? "" : step.ref.target.startsWith("/") ? ` on ${step.ref.where}` : ` of ${step.ref.where}`}`;
      const said = step.ref.kind === "date" || step.ref.kind === "datetime" ? (isDay(step.text.slice(0, 10)) ? eventWhen(step.text, today).slice(2) : step.text) : quote(step.text, 120);
      return empties(step) ? `${upper(what)}: its words ${quote(step.ref.now, 120)} are taken out` : step.text === "" ? `${upper(what)}: left empty` : `${upper(what)}: ${said}`;
    }
    case "photo": return `${upper(step.ref.name)} ${step.ref.target.startsWith("/") ? "on" : "of"} ${step.ref.where}: ${step.file ? `your photo ${quote(step.file.name)}` : `show ${step.shows === "center" ? "the middle" : step.shows === "left" || step.shows === "right" ? `the ${step.shows} side` : `the ${step.shows}`} of it`}`;
    case "section-add": {
      if (step.instead) return insteadLine(step.instead, false);
      const heading = step.words.find((word) => word.name === "heading" || word.name === "title");
      return `A new part on ${step.where}${step.after.says === "" ? "" : `, under ${nameOf(step.after)}`}: ${heading ? quote(heading.text) : step.title.toLowerCase()}`;
    }
    case "section": {
      const it = nameOf(step);
      if (step.act === "move") return `Move ${it} to ${sideWords(step.next?.side ?? "after")} ${nameOf(step.next)}`;
      if (step.act === "design") return `${upper(it)}: ${step.onPhone === undefined ? "" : "on a computer, "}${looksOf({ name: step.design ?? "", looks: step.looks })}`;
      return { hide: `Hide ${it}`, show: `Show ${it} again`, remove: `Take out ${it}`, put_back: `Put back ${it}`, duplicate: `Duplicate ${it}` }[step.act];
    }
    case "item-add": return `A new ${step.list.word.toLowerCase()}${step.list.part ? ` in ${step.list.part}` : ""} on ${step.list.where}${newItemSays(step)}`;
    case "item": {
      const it = itemName(step);
      if (step.act === "move") return `Move ${it} to ${sideWords(step.next?.side ?? "after")} ${nameOf(step.next)}`;
      return { hide: `Hide ${it}`, show: `Show ${it} again`, remove: `Take out ${it}`, put_back: `Put back ${it}`, duplicate: `Duplicate ${it}` }[step.act];
    }
    case "button-add": return `A new button under ${nameOf(step)}: ${quote(step.words)}, going to ${step.goes.says}`.replace(/going to (calls|emails) /, (_, verb: string) => `which ${verb} `);
    case "button": return `${upper(buttonName(step.ref))}: ${[step.words === "" ? "" : `says ${quote(step.words)}`, step.goes === null ? "" : /^(calls|emails) /.test(step.goes.says) ? step.goes.says : `goes to ${step.goes.says}`, step.look === "same" ? "" : step.look === "link" ? "shown as a link" : "shown as a filled button"].filter((part) => part !== "").join(", ")}`;
    case "button-move": return `Move ${buttonName(step.ref)}${step.other === null ? "" : ` to ${step.direction === "up" ? "before" : "after"} ${quote(step.other)}`}`;
    case "button-out": return `Take out ${buttonName(step.ref)}`;
    case "doc-add": return `A new ${ITEM_WORD[step.kind] ?? "item"}: ${quote(step.name)}${step.kind === "events" ? eventWhen(String(step.values.start), today) : typeof step.values.role === "string" && step.values.role !== "" ? `, ${step.values.role}` : ""}${withPhoto(step.photo)}`;
    case "doc": return step.act === "duplicate" ? `Duplicate the ${step.doc.word} ${quote(step.doc.name)}` : step.act === "put_back" ? `Put back the ${step.doc.word} ${quote(step.doc.name)}` : step.doc.state === "new page" ? `Drop the new page ${quote(step.doc.name)}` : `Take the ${step.doc.word} ${quote(step.doc.name)} off the site`;
    case "announce": return `The announcement at the top${step.text === null ? "" : `: ${quote(step.text, 160)}`}${step.lastDay === null ? "" : `, until ${formatDates(step.lastDay, step.lastDay, today)}`}`;
    case "announce-down": return "Take the announcement at the top down";
    case "closure": {
      const days = formatDates(step.from, step.to, today);
      const how = step.closed ? "closed" : step.closes === null ? "a different closing time" : step.opens === null ? "a different opening time" : `open ${clockWords(step.opens)} to ${clockWords(step.closes)}`;
      return `${days}: ${how}${step.announce ? ", and say so at the top of the site" : ""}`;
    }
    case "closure-out": return `${formatDates(step.from, step.to, today)}: back to the regular hours`;
    case "hours": return `Your hours: ${formatHours(step.hours).filter((row) => row.time !== "closed").map((row) => `${row.days} ${row.time}`).join(", ")}`;
    case "social": return step.url === "" ? `Take out the ${step.label} link` : `${step.label}: ${step.url.replace(/^https:\/\//, "")}`;
    case "menu": return step.act === "add" ? `Put ${quote(step.name)} in the menu${step.label === step.name ? "" : ` as ${quote(step.label)}`}` : step.act === "take_out" ? `Take ${quote(step.name)} out of the menu` : step.act === "rename" ? `Call ${quote(step.name)} ${quote(step.label)} in the menu` : `Move ${quote(step.name)} ${step.next?.side ?? "after"} ${quote(step.next?.says ?? "")} in the menu`;
    case "style": return step.line;
    case "page": return `A new page: ${quote(step.name)}${step.menu ? ", in the menu" : ""}${withPhoto(step.photo)}`;
    case "take_back": return `Take back the last change${(step.label ?? step.says) === "" ? "" : `: ${step.label ?? step.says}`}`;
  }
}

// ---- Words only the owner has ----

const missingOf = (step: Step): MissingLine[] => (step.do === "section-add" ? missingLines(step.needs, step.words, "part") : step.do === "item-add" ? missingLines(step.needs, step.words, inList(step)) : []);
const newThing = (step: Step): string => {
  if (step.do !== "section-add" && step.do !== "item-add") return "this";
  const named = step.words.find((word) => word.src === undefined && word.href === undefined && word.text.trim() !== "");
  return `the new ${step.do === "section-add" ? "part" : inList(step)}${named ? ` ${quote(named.text)}` : ""}`;
};

/** One thing a step still needs in the owner's own words: a photo's description (`word` is its line in a new part or item, null for the photo itself), or a line that was left out. */
export interface Gap {
  step: number;
  question: string;
  max?: number;
  photo?: { word: number | null };
  line?: Pick<MissingLine, "name" | "kind" | "marks">;
}

/** The first of them: a line a new part or item cannot do without, or a photo whose description the site would refuse, such as only its file's name. */
export function firstGap(steps: readonly Step[]): Gap | null {
  for (const [at, step] of steps.entries()) {
    if (step.do === "photo" && step.file !== null && saysTooLittle(step.alt, step.file.name)) return { step: at, question: photoQuestion(step.file.name), max: ALT_MAX, photo: { word: null } };
    if ((step.do === "doc-add" || step.do === "page") && step.photo && saysTooLittle(step.photo.alt, step.photo.name)) return { step: at, question: photoQuestion(step.photo.name), max: ALT_MAX, photo: { word: null } };
    if (step.do !== "section-add" && step.do !== "item-add") continue;
    const [line] = missingOf(step);
    if (line) return { step: at, question: line.question, ...(line.max === undefined ? {} : { max: line.max }), line: { name: line.name, kind: line.kind, ...(line.marks === undefined ? {} : { marks: line.marks }) } };
    const word = step.words.findIndex((entry) => entry.src !== undefined && saysTooLittle(entry.text, entry.file));
    if (word !== -1) return { step: at, question: photoQuestion(step.words[word].file ?? ""), max: ALT_MAX, photo: { word } };
  }
  return null;
}

/** The steps with the owner's answer in its place. */
export const withAnswer = (steps: readonly Step[], gap: Gap, said: string): Step[] =>
  steps.map((step, at) => {
    if (at !== gap.step) return step;
    if (step.do === "photo") return { ...step, alt: said };
    if (step.do === "doc-add" || step.do === "page") return step.photo ? { ...step, photo: { ...step.photo, alt: said } } : step;
    if (step.do !== "section-add" && step.do !== "item-add") return step;
    const { line, photo } = gap;
    return { ...step, words: line ? withLine(step.words, line, fitting(said, line.marks)) : step.words.map((word, place) => (place === photo?.word ? { ...word, text: said } : word)) };
  });

const withPhoto = (photo: NewPhoto | undefined): string => (photo ? `, with your photo ${quote(photo.name)}` : "");
/** A photo with no place where it was asked: it is not lost, and there is a way to show it. */
const noPlace = (photo: NewPhoto, what: string): LeftPart => ({ what: `Your photo ${quote(photo.name)} is in your files, but ${what} has no place for one. Ask for a part with that photo in it, and it goes on the page.` });
const photoQuestion = (file: string): string => `What does your photo ${quote(file)} show? A few words, for people who can't see it.`;

type Closure = Extract<Step, { do: "closure" }>;
const isOpen = (step: Step): step is Closure => step.do === "closure" && !step.closed && (step.opens === null || step.closes === null);

/** The one time a say-back asks for, with four times made from the day's regular hours. */
export function blankOf(steps: readonly Step[], map: Pick<AskMap, "site">, asked: string): AskBlank | null {
  const step = steps.find(isOpen);
  if (!step) return null;
  const closing = step.closes === null;
  const usual = usualOn(regularHours(map.site), step.from) ?? { opens: "09:00", closes: "17:00" };
  const minutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const words = (at: number): string => `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
  const low = minutes(step.opens ?? usual.opens);
  const high = minutes(step.closes ?? usual.closes);
  const at = closing ? minutes(usual.closes) : minutes(usual.opens);
  // Closing early or opening late looks inside the usual day; closing late or opening early looks outside it.
  const beside = (closing ? /\bclos\w*\b[^.,;]*?\b(late|early)/i : /\bopen\w*\b[^.,;]*?\b(late|early)/i).exec(asked)?.[1]?.toLowerCase();
  const outside = closing ? (beside ? beside === "late" : /\blate\b|\blater\b/i.test(asked)) : beside ? beside === "early" : /\bearly\b|\bearlier\b/i.test(asked);
  const step1 = closing === outside ? 1 : -1;
  const from = step1 === 1 ? Math.floor(at / 60) * 60 : Math.ceil(at / 60) * 60;
  const inDay = (time: number): boolean => time > 0 && time < 24 * 60 && time !== at && (closing ? time > low : time < high);
  const hours = [1, 2, 3, 4].map((hour) => from + step1 * hour * 60).filter(inDay);
  const halves = [1, 3, 5, 7].map((half) => from + step1 * half * 30).filter(inDay);
  const choices = [...hours, ...halves].slice(0, 4).sort((a, b) => a - b).map(words);
  return { kind: "time", day: step.from, question: `What time do you ${closing ? "close" : "open"} ${step.from === step.to ? "on" : "from"} ${formatDates(step.from, step.to, map.site.today)}?`, choices };
}

/** The steps with the first blank filled in, the one that was asked about: another day's time is asked for next. */
export const filled = (steps: readonly Step[], time: string): Step[] => {
  const at = steps.findIndex(isOpen);
  return steps.map((step, index) => (index === at && step.do === "closure" ? { ...step, opens: step.opens ?? time, closes: step.closes ?? time } : step));
};

/** Why the first blank cannot take this time, in the hours' own words; null when it can. */
export function timeProblem(steps: readonly Step[], time: string, today: string): string | null {
  const step = steps.find(isOpen);
  return step ? (specialHoursProblems([{ from: step.from, to: step.to, opens: step.opens ?? time, closes: step.closes ?? time }], today)[0] ?? null) : null;
}

/**
 * What the site holds in every place the steps name or save to: a held ask is applied only while it is still so. Its steps name sections and
 * items by their place, and some save a whole value they were made from.
 */
export function touchedBy(steps: readonly Step[], outline: PlanOutline): unknown {
  const named = new Set<string>();
  const walk = (value: unknown): void => {
    if (typeof value === "string") named.add(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (isObject(value)) Object.values(value).forEach(walk);
  };
  walk(steps);
  const does = (...kinds: Step["do"][]): boolean => steps.some((step) => kinds.includes(step.do));
  const { site } = outline;
  return {
    pages: outline.pages.filter((page) => named.has(page.path)),
    docs: outline.docs.filter((doc) => named.has(doc.key) || named.has(`item:${doc.key}`)),
    edits: outline.draftEdits.filter((edit) => named.has(edit.page) && !edit.page.startsWith("settings:")),
    ...(named.has("settings:business") || does("closure", "closure-out", "hours", "social") ? { business: factsTouched(steps, site.business) } : {}),
    ...(named.has("settings:notice") || does("announce", "announce-down", "closure") ? { notice: site.notice, showsHours: site.showsHours } : {}),
    ...(does("menu") ? { menu: site.menu } : {}),
    ...(does("style") ? { colors: site.brand?.colors, fonts: site.brand?.fonts } : {}),
  };
}

/** Only the business details the steps are about, so a new phone number is no reason to drop a day off. */
const factsTouched = (steps: readonly Step[], business: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(steps.flatMap((step) => (step.do === "words" && step.ref.target === "settings:business" ? [step.ref.pointer.split("/")[1]] : step.do === "closure" || step.do === "closure-out" ? ["hours", "specialHours"] : step.do === "hours" || step.do === "social" ? [step.do] : [])).map((name) => [name, business[name] ?? null]));

/** The page a step changes; null for a setting of the site, a document or the menu. A new page is one of its own. */
export function pageOfStep(step: Step): string | null {
  if (step.do === "words" || step.do === "photo") return step.ref.target.startsWith("/") ? step.ref.target : null;
  if (step.do === "item-add" || step.do === "item") return step.list.page;
  if (step.do === "button" || step.do === "button-out" || step.do === "button-move") return step.ref.page;
  if (step.do === "section-add" || step.do === "section" || step.do === "button-add") return step.page === NEW_PAGE ? null : step.page;
  return step.do === "page" ? `${NEW_PAGE}${step.name}` : null;
}

// ---- At once, or said back ----

const TAKES_AWAY = (step: Step): boolean => step.do === "button-out" || step.do === "announce-down" || (step.do === "doc" && step.act === "take_out") || ((step.do === "section" || step.do === "item") && (step.act === "hide" || step.act === "remove"));

/** Whether a step is about the thing the owner tapped: the same field, or something in the same section, or an item it shows. */
function isAboutTap(step: Step, map: AskMap): boolean {
  const { section, target } = map.tapped;
  const inSection = (page: string, key: string | undefined): boolean => page === map.page && key !== undefined && key === section;
  const shown = section === null ? undefined : map.shows.get(`${map.page}|${section}`);
  const mine = (doc: string, pointer?: string): boolean => target !== null && target.startsWith(`${doc}|`) && (pointer === undefined || target === `${doc}|${pointer}`);
  switch (step.do) {
    case "words":
    case "photo":
      return step.ref.target.startsWith("/") ? inSection(step.ref.target, step.ref.section) : mine(step.ref.target) || (target === null && shown !== undefined && step.ref.target.startsWith(`item:${shown}/`));
    case "section-add": return inSection(step.page, step.instead?.key);
    case "section": return inSection(step.page, step.key);
    case "item-add":
    case "item": return inSection(step.list.page, step.list.section);
    case "button-add": return inSection(step.page, step.section);
    case "button":
    case "button-move":
    case "button-out": return inSection(step.ref.page, step.ref.section);
    case "doc-add": return step.kind === shown;
    case "doc": return step.doc.kind === shown && (target === null || !target.startsWith("item:") || mine(`item:${step.doc.key}`));
    case "announce":
    case "announce-down": return mine("settings:notice");
    default: return false;
  }
}

/**
 * Whether the steps are said back first (5.3): the Worker decides, never the AI. They land at once when each is about what was tapped, or, with
 * nothing tapped, when there is one that takes nothing away. Emptying a line is always said back, whatever was tapped, and so is a section made
 * into another kind that has no place for all it held. A blank is always asked, and so is an announcement the owner did not ask for that
 * would take another one's place, and a look, which changes the fonts too.
 */
export function saidBack(all: readonly Step[], map: AskMap): boolean {
  // Taking back what the last ask did is no change of its own: "no, the other one" with one more change lands as that one does.
  const steps = all.filter((step) => step.do !== "take_back");
  if (steps.length === 0 && all.length > 0) return false;
  if (steps.some((step) => empties(step) || (step.do === "section-add" && step.instead !== undefined && step.instead.lost.length > 0))) return true;
  if (steps.some((step) => step.do === "closure" && ((!step.closed && (step.opens === null || step.closes === null)) || (step.added && map.site.notice.text !== "")))) return true;
  // A look changes every page's fonts beside its colors: the owner reads that before it is made.
  if (steps.some((step) => step.do === "style" && step.pointer === "/look")) return true;
  if (steps.length > 0 && steps.every((step) => isAboutTap(step, map))) return false;
  const whole = map.tapped.section === null && map.tapped.target === null;
  return !(whole && steps.length === 1 && !TAKES_AWAY(steps[0]));
}

// ---- Run ----

export interface Run {
  /** How many steps landed. */
  count: number;
  /** The same steps one by one, with their words before and after and what each touched. */
  landed: LandedStep[];
  changed: { pointer: string; label: string; page?: string }[];
  /** The same steps for the owner, one plain line each: how things are now. */
  did: string[];
  tour: AskTarget[];
  left: LeftPart[];
  /** How many of them changed the words or the photo of one field. */
  fields: number;
  /** The first of them took the last change back. */
  back?: true;
  /** Steps that asked for what is already so. */
  already: number;
  /** The places in the list of the steps the draft refused. */
  refused: number[];
  /** Steps that were made a little differently than asked, by their place: how they are said, and made on Do it. */
  instead: Map<number, Step>;
  /** Where the items of new sections stand after these steps, by the places the steps were written for: what is still to be made goes through `movedOn`. */
  places: Places;
  /** A closure's word about the announcement, for the line that says what changed. */
  said?: string;
  addedEvents?: boolean;
}

const GONE = "it was taken out in the same ask";
const BACK_GONE = "it is not there as it was, now that the last change is taken back";
/** What is left of an ask once its first part was made: its steps for the places of now, and the ones whose item went with that part. */
export function restOf(steps: readonly Step[], places: Places, today: string): { steps: Step[]; left: LeftPart[] } {
  const made = steps.map((step) => ({ step, now: movedOn(step, places) }));
  return { steps: made.flatMap(({ now }) => now ?? []), left: made.flatMap(({ step, now }) => (now === null ? [person(`${stepLine(step, today)} (${GONE})`)] : [])) };
}

type Saved = { isError?: boolean; text: string; data: unknown };

/** The one line for the changes a publish has no room for. The owner's next step is to publish, so it has no other way beside it. */
export const noRoom = (count: number, why: string): LeftPart[] => (count === 0 ? [] : [{ what: `${count} more ${count === 1 ? "change" : "changes"} did not fit: ${why}. Publish what you have, then go on.`, limit: "publish", button: { label: "Publish", go: "publish" } }]);

/** Runs checked steps in order through the draft's own methods, over the site as `outline` has it. What the draft refuses is named, and the rest go on. `can.build`: a new version of a part can be built for the owner now. */
export async function runSteps(ops: PlanOps, owner: Owner, written: readonly Step[], given: PlanOutline, can: { build?: boolean } = {}): Promise<Run> {
  const run: Run = { count: 0, landed: [], changed: [], did: [], tour: [], left: [], already: 0, fields: 0, refused: [], instead: new Map(), places: new Map() };
  // Taking back stands first, and what follows is made on the page as it then is: everything below is read from there.
  const [first] = written;
  const taken = first?.do === "take_back" ? await ops.takeBack(first.step) : null;
  const renewed = taken !== null && !taken.isError ? (await ops.planOutline(owner)).data : null;
  const outline = renewed ?? given;
  const back = renewed === null ? null : placesAfter(given, renewed, taken?.about ?? []);
  const gone = new Set<Step>();
  let steps = back === null ? written : written.map((step) => {
    const now = movedOn(step, back);
    if (now === null) gone.add(step);
    return now ?? step;
  });
  /** What a place holds now that the last change is taken back; undefined for one that is not a field of a page or an item. */
  const held = new Map<string, unknown>(renewed === null ? [] : [
    ...renewed.pages.flatMap((page) => [
      ...page.meta.map((field) => [`${page.path}|${field.pointer}`, field.value] as const),
      ...page.blocks.flatMap((block) => block.fields.map((field) => [`${page.path}|/blocks/${block.index}/content${field.pointer}`, field.value] as const)),
      ...page.lists.flatMap((list) => list.added.flatMap((item) => item.fields.map((field) => [`${page.path}|${field.pointer}`, field.value] as const))),
    ]),
    ...renewed.docs.flatMap((doc) => doc.fields.map((field) => [`item:${doc.key}|${field.pointer}`, field.value] as const)),
    ...Object.entries(renewed.site.business).map(([name, value]) => [`settings:business|/${name}`, Array.isArray(value) && value.every((line) => typeof line === "string") ? value.join("\n") : value] as const),
    ...renewed.draftEdits.map((edit) => [`${edit.page}|${edit.pointer}`, edit.value] as const),
  ]);
  if (renewed !== null) steps = steps.map((step) => { const named = calledNow(step, renewed, taken?.about ?? [], held); if (gone.has(step)) gone.add(named); return named; });
  const { site } = outline;
  /** The words under a photo that this ask leaves as they are: they told of the old one. */
  const captionUnder = (ref: PhotoRef): string => {
    const pointer = ref.pointer.replace(/\/[^/]+$/, "/caption");
    const page = outline.pages.find((entry) => entry.path === ref.target);
    if (!page || pointer === ref.pointer || steps.some((step) => step.do === "words" && step.ref.target === ref.target && step.ref.pointer === pointer)) return "";
    const edit = outline.draftEdits.find((entry) => entry.page === ref.target && entry.pointer === pointer);
    const value = edit ? edit.value : page.blocks.flatMap((block) => block.fields.map((field) => ({ at: `/blocks/${block.index}/content${field.pointer}`, value: field.value }))).find((field) => field.at === pointer)?.value;
    return typeof value === "string" ? plainText(value).trim() : "";
  };
  const orders = new Map(outline.pages.map((page) => [page.path, (page.layout?.entries ?? []).filter((entry) => !entry.removed).map((entry) => entry.key)]));
  /** Each list's items in order, and which of them are hidden: a move counts only the ones that show. */
  const lists = new Map<string, { refs: (number | string)[]; hidden: Set<number | string> }>(outline.pages.flatMap((page) => page.lists.map((list) => [`${page.path}|${list.block}|${list.pointer}`, { refs: list.refs, hidden: new Set<number | string>(list.hidden) }] as const)));
  for (const page of outline.pages) for (const { row } of page.buttons) {
    if (!row || typeof row.block !== "string") continue;
    const key = `${page.path}|${row.block}|${row.list}`;
    lists.set(key, { refs: [...(lists.get(key)?.refs ?? []), row.ref], hidden: new Set() });
  }
  /** The new sections' lists as they stand after the steps so far, by the places the steps name. */
  const places = (): Places => new Map([...lists].flatMap(([key, list]) => (inNew(key) ? [[key, list.refs] as const] : [])));
  /** A section that was replaced in this ask, by what stands for it now: later steps still name the old one. */
  const replacedBy = new Map<string, string>();
  const standing = <K extends string | null>(page: string, key: K): K | string => (key === null ? key : (replacedBy.get(`${page}|${key}`) ?? key));
  let made = 0;
  /** The order a section's or an item's save left, as the draft has it now. */
  const entriesOf = (saved: Saved): string[] | null => {
    const layout = isObject(saved.data) && isObject(saved.data.layout) && Array.isArray(saved.data.layout.entries) ? saved.data.layout.entries : null;
    return layout && layout.flatMap((entry: unknown) => (isObject(entry) && entry.removed !== true && typeof entry.key === "string" ? [entry.key] : []));
  };
  const relist = (key: string, saved: Saved | null): void => {
    const list = lists.get(key);
    if (inNew(key)) return;
    const now = isObject(saved?.data) && isObject(saved.data.list) && Array.isArray(saved.data.list.refs) ? (saved.data.list.refs as (number | string)[]) : null;
    if (list && now) list.refs = now;
  };
  const menu = (site.menu ?? []).filter((entry) => entry.inMenu).map((entry) => entry.path);
  const photos = new Map<string, Record<string, unknown>>();
  const answers = new Map(outline.docs.flatMap((doc) => (doc.values ? [[doc.key, { ...doc.values }] as const] : [])));
  const bodies = new Map<string, unknown[]>(outline.docs.flatMap((doc) => (doc.body ? [[`item:${doc.key}`, [...doc.body]] as const] : [])));
  let social: Record<string, unknown>[] = Array.isArray(site.business.social) ? site.business.social.filter(isObject) : [];
  let special: SpecialHours[] = currentSpecialHours(site.business.specialHours, site.today);
  /** The closures this ask says at the top of the site: there is one announcement, so the last to be saved names them all. */
  const told: SpecialHours[] = [];
  let fresh: { path: string; name: string; keys: string[] } | null = null;

  /** The announcement that was showing before this ask, when these words take its place. */
  const replaced = (now: string | null): string => replacedLine(site.notice, now, site.today);

  const why = (saved: Saved): string => {
    const problems = isObject(saved.data) && Array.isArray(saved.data.problems) ? saved.data.problems : [];
    return oneLine(typeof problems[0] === "string" ? problems[0] : saved.text, 200);
  };
  /** What a publish has no room for, counted and said once at the end. */
  const over: Record<string, number> = { [FULL_CHANGES]: 0, [FULL_PAGES]: 0, [FULL_ITEMS]: 0 };
  /** The one thing to press where a limit stopped a step: what is true on this site, the first of the row's own (src/edit-mode/limits.ts). */
  const buttonFor = (step: Step, limit: LimitName): LeftButton | undefined => {
    const at = step.do === "item-add" || step.do === "item" ? { page: step.list.page, section: step.list.section, list: step.list.pointer } : step.do === "section" ? { page: step.page, section: step.key } : null;
    for (const { label, go } of LIMITS[limit].buttons) {
      if (go === "publish" || go === "new-page") return { label, go };
      if (go === "build" && can.build === true && at && "list" in at) return { label, go, ...at };
      if (go === "duplicate" && at && outline.pages.find((page) => page.path === at.page)?.layout?.entries.find((entry) => entry.key === at.section)?.dup === null) return { label, go, page: at.page, section: at.section };
    }
    return undefined;
  };
  const refuse = (step: Step, reason: string, saved?: Saved | null): void => {
    run.refused.push(steps.indexOf(step));
    if (reason in over) { over[reason] += 1; return; }
    // Nobody but the owner can take a change back, so this never goes to a person.
    if (step.do === "take_back") { run.left.push({ what: reason, button: { label: "See your changes", go: "changes" } }); return; }
    const limit = isObject(saved?.data) && typeof saved.data.limit === "string" && saved.data.limit in LIMITS ? (saved.data.limit as LimitName) : null;
    if (limit !== null) {
      const button = buttonFor(step, limit);
      const alone = button === undefined && LIMITS[limit].buttons.length > 0;
      run.left.push({ what: `${stepLine(step, site.today)}. ${reason}`, ...(alone ? { kind: "person" as const } : {}), limit, ...(button ? { button } : {}) });
      return;
    }
    run.left.push(person(`${stepLine(step, site.today)} (${reason.replace(/[.\s]+$/, "")})`));
  };
  /** A link that could not get its section's address is said: until it is put right it goes to the top of that page. */
  const spotted = (step: Step, saved: Saved): void => { if (saved.isError) run.left.push(person(`The link in ${stepLine(step, site.today)} goes to the top of its page (${why(saved).replace(/[.\s]+$/, "")})`)); };
  /** A line's name as the draft points at it: the AI counts a list's items from 1. */
  const placed = (name: string): string => name.replace(/\/([1-9]\d?)\//, (_, at: string) => `/${Number(at) - 1}/`);
  const land = (step: Step, tour?: Omit<AskTarget, "label">, saved?: Saved, stands: Stands = {}): void => {
    run.count += 1;
    if (step.do === "words" || step.do === "photo") run.fields += 1;
    if (step.do === "take_back") run.back = true;
    const told = isObject(saved?.data) ? saved.data : {};
    const now = typeof told.said === "string" ? { ...stands, said: told.said } : stands;
    // What had to change with it, such as the design a full list went to.
    const also = typeof told.bent === "string" ? `. ${told.bent}` : "";
    run.did.push(`${doneLine(step, now, site.today)}${also}`);
    run.landed.push({ line: `${landedLine(step, now, site.today)}${also}`, about: touchedNow(step, outline, now), back: undoneLine(step, now, site.today) });
    if (tour) run.tour.push({ ...tour, label: `${doneLine(step, now, site.today, true)}${also}` });
  };
  /** Where a document's change shows, for the tour: on the first page that shows its kind, and nowhere while none does. */
  const docStop = (target: string, pointer: string): Omit<AskTarget, "label"> | undefined => {
    const page = target.startsWith("item:") ? outline.pages.find((entry) => Object.values(entry.shows).some((shown) => target.startsWith(`item:${shown.kind}/`)))?.path : "/";
    return page === undefined ? undefined : { page, pointer: `${target}${pointer}` };
  };

  for (const step of steps) {
    if (gone.has(step)) { refuse(step, BACK_GONE); continue; }
    switch (step.do) {
      case "take_back": {
        if (taken === null || taken.isError) refuse(step, taken === null ? CANT.back : why(taken));
        else land(step, undefined, undefined, { about: taken.about });
        break;
      }
      case "words": {
        const { ref, text } = step;
        const at = held.has(`${ref.target}|${ref.pointer}`) ? (held.get(`${ref.target}|${ref.pointer}`) ?? "") : ref.now;
        const photo = ref.image ? (photos.get(`${ref.target}|${ref.pointer}`) ?? (isObject(at) ? at : ref.image)) : null;
        if (text === (photo ? photo.alt : at)) { run.already += 1; break; }
        const doc = ref.target.slice("item:".length);
        const pointer = pointerNow(places(), ref.target, ref.pointer);
        if (pointer === null) { refuse(step, GONE); break; }
        const before = photo ? String(photo.alt ?? "") : typeof at === "string" ? at : ref.now;
        let saved: Saved;
        if (ref.kind === "answer") {
          const values = { ...(answers.get(doc) ?? {}), [pointer.slice(1)]: text };
          saved = await ops.itemSave(owner, { action: "change-doc", key: doc, values });
          if (!saved.isError) answers.set(doc, values);
        } else if (ref.kind === "part") {
          const at = Number(pointer.split("/")[2]);
          const body = (bodies.get(ref.target) ?? []).map((part, index) => (index === at && isObject(part) ? { ...part, text } : part));
          saved = await ops.editSavePost(owner, { page: ref.target, body });
          if (!saved.isError) bodies.set(ref.target, body);
        } else {
          const value = photo ? { ...photo, alt: text } : ref.kind === "lines" ? text.split("\n").map((line) => line.trim()).filter((line) => line !== "") : text;
          saved = await ops.editSave(owner, { page: ref.target, pointer, value, ...(step.spot ? { spot: step.spot } : {}) });
          if (!saved.isError && isObject(value)) photos.set(`${ref.target}|${ref.pointer}`, value);
        }
        if (saved.isError) { refuse(step, why(saved)); break; }
        const page = ref.target.startsWith("/");
        run.changed.push(page ? { page: ref.target, pointer, label: ref.name } : { pointer: `${ref.target}${pointer}`, label: `${ref.name}${ref.where === "" ? "" : ` of ${ref.where}`}` });
        land(step, page ? { page: ref.target, pointer } : docStop(ref.target, pointer), undefined, { pointer, before });
        break;
      }
      case "photo": {
        const { ref } = step;
        const key = `${ref.target}|${ref.pointer}`;
        const was = held.get(key);
        const now = photos.get(key) ?? (isObject(was) ? was : ref.now);
        const { focus, ...rest } = step.file ? { ...now, src: `upload:${step.file.id}`, alt: step.alt } : now;
        // A file's own size went with the old one.
        const kept = step.file ? { src: rest.src, alt: rest.alt } : rest;
        const shows = step.shows === "same" ? focus : step.shows;
        const value = { ...kept, ...(shows === undefined || shows === "center" ? {} : { focus: shows }) };
        const pointer = pointerNow(places(), ref.target, ref.pointer);
        if (pointer === null) { refuse(step, GONE); break; }
        const saved = await ops.editSave(owner, { page: ref.target, pointer, value });
        if (saved.isError) { refuse(step, why(saved)); break; }
        photos.set(key, value);
        const page = ref.target.startsWith("/");
        run.changed.push(page ? { page: ref.target, pointer, label: ref.name } : { pointer: `${ref.target}${pointer}`, label: ref.name });
        land(step, page ? { page: ref.target, pointer } : docStop(ref.target, pointer), undefined, { pointer, ...(step.file ? { before: String(now.alt ?? ""), under: captionUnder(ref) } : {}) });
        break;
      }
      case "section-add": {
        const mine = onNew(step.page) ? fresh : null;
        if (onNew(step.page) && !mine) { refuse(step, "its page was not made"); break; }
        const page = mine ? mine.path : step.page;
        const after = mine ? mine.keys[Math.min(Math.max(Number((step.after.key ?? "").slice(NEW_PAGE.length)), 1), mine.keys.length) - 1] : standing(page, step.after.key);
        const saved: Saved = await ops.layoutSave(owner, { page, action: "add", after, type: step.type, variant: step.variant, words: step.words.map(beforeSpot), ...(step.instead ? { insteadOf: standing(page, step.instead.key) } : {}) });
        const id = isObject(saved.data) && typeof saved.data.id === "string" ? saved.data.id : null;
        if (saved.isError || id === null) { refuse(step, why(saved), saved); break; }
        if (step.instead) replacedBy.set(`${page}|${step.instead.key}`, id);
        for (const { name, spot } of step.spots) spotted(step, await ops.editSave(owner, { page, pointer: `/blocks/${id}/content/${placed(name)}/href`, value: null, spot }));
        for (const { name, text, spot } of step.words) if (spot) spotted(step, await ops.editSave(owner, { page, pointer: `/blocks/${id}/content/${placed(name)}`, value: text, spot }));
        const now = entriesOf(saved);
        if (now && mine) mine.keys = now;
        else if (now) orders.set(page, now);
        if (step.type === "event-list") run.addedEvents = true;
        land(step, { page, section: id }, saved, { made: id, page });
        break;
      }
      case "section": {
        const order = orders.get(step.page) ?? [];
        const key = standing(step.page, step.key);
        let saved: Saved;
        if (step.act === "move" && step.next) {
          const rest = order.filter((other) => other !== key);
          const at = rest.indexOf(standing(step.page, step.next.to)) + (step.next.side === "after" ? 1 : 0);
          if (order.indexOf(key) === at) { run.already += 1; break; }
          saved = await ops.layoutSave(owner, { page: step.page, action: "move", block: key, to: at + 1 });
          const now = saved.isError ? null : entriesOf(saved);
          if (now) orders.set(step.page, now);
          // Asked for a place it can't have: it went as far as it goes, and says so. Already there, nothing changed.
          const said = isObject(saved.data) && typeof saved.data.said === "string" ? saved.data.said : null;
          if (said !== null && now && now.indexOf(key) === order.indexOf(key)) { run.left.push({ what: said, limit: at === 0 ? "top" : "closing" }); break; }
          if (said !== null) { land(step, { page: step.page, section: key }, saved); break; }
        } else if (step.act === "remove" || step.act === "put_back" || step.act === "duplicate") {
          saved = await ops.layoutSave(owner, { page: step.page, action: step.act === "remove" ? "remove" : step.act === "duplicate" ? "duplicate" : "restore", block: key });
          const now = saved.isError ? null : entriesOf(saved);
          if (now) orders.set(step.page, now);
        } else {
          saved = await ops.editSave(owner, { page: step.page, pointer: step.act === "design" ? `/blocks/${key}/variant` : `/blocks/${key}/hidden`, value: step.act === "design" ? step.design : step.act === "hide" ? true : null });
        }
        if (saved.isError) refuse(step, why(saved), saved);
        else {
          const copy = step.act === "duplicate" && isObject(saved.data) && typeof saved.data.id === "string" ? saved.data.id : undefined;
          land(step, { page: step.page, section: copy ?? key }, saved, copy === undefined ? {} : { made: copy });
        }
        break;
      }
      case "item-add": {
        const { list } = step;
        const saved: Saved = await ops.layoutSave(owner, { page: list.page, action: "add-item", block: list.block, list: list.pointer, content: itemContent(step.words.map(beforeSpot)) });
        if (saved.isError) { refuse(step, why(saved), saved); break; }
        const id = isObject(saved.data) && typeof saved.data.id === "string" ? saved.data.id : null;
        const key = `${list.page}|${list.block}|${list.pointer}`;
        relist(key, saved);
        if (typeof list.block === "string") lists.get(key)?.refs.push(`new${made++}`);
        for (const { name, text, spot } of step.words) if (spot && id !== null) spotted(step, await ops.editSave(owner, { page: list.page, pointer: `/blocks/${list.block}/content${list.pointer}/${id}/${name}`, value: text, spot }));
        // The item itself, and its part where the page draws it another way.
        const first = step.words[0]?.name;
        land(step, { page: list.page, ...(id === null || first === undefined ? {} : { pointer: `/blocks/${list.block}/content${list.pointer}/${id}/${first}` }), section: String(list.block) }, saved, id === null ? {} : { made: id });
        break;
      }
      case "item": {
        const { list } = step;
        const at = { page: list.page, block: list.block, list: list.pointer };
        const key = `${list.page}|${list.block}|${list.pointer}`;
        let saved: Saved | null = null;
        const place = placeNow(places(), key, step.ref);
        if (place === null) { refuse(step, GONE); break; }
        if (step.act === "move" && step.next) {
          const shown = lists.get(key);
          const refs = shown ? shown.refs.filter((ref) => !shown.hidden.has(ref)) : [];
          const rest = refs.filter((ref) => ref !== step.ref);
          const place = rest.indexOf(step.next.to) + (step.next.side === "after" ? 1 : 0);
          let now = refs.indexOf(step.ref);
          if (now === -1 || rest.indexOf(step.next.to) === -1) { refuse(step, "it is hidden or taken out"); break; }
          if (now === place) { run.already += 1; break; }
          saved = await ops.whole(async () => {
            let moved: Saved | null = null;
            for (; now !== place && !moved?.isError; now += now < place ? 1 : -1) {
              const by = now < place ? 1 : -1;
              moved = await ops.layoutSave(owner, { ...at, action: "move-item", index: placeNow(places(), key, step.ref), direction: by === 1 ? "down" : "up" });
              // In a list held whole the two have changed places.
              if (shown && !moved.isError && typeof list.block === "string") {
                const from = shown.refs.indexOf(step.ref);
                const to = shown.refs.indexOf(refs[now + by]);
                [shown.refs[from], shown.refs[to]] = [shown.refs[to], shown.refs[from]];
                [refs[now], refs[now + by]] = [refs[now + by], refs[now]];
              }
            }
            return moved;
          });
          if (!saved?.isError) relist(key, saved);
        } else if (step.act === "hide" || step.act === "show") {
          saved = await ops.editSave(owner, { page: list.page, pointer: `/blocks/${list.block}/content${list.pointer}/${place}/hidden`, value: step.act === "hide" ? true : null });
          if (!saved.isError) lists.get(key)?.hidden[step.act === "hide" ? "add" : "delete"](step.ref);
        } else {
          saved = await ops.layoutSave(owner, { ...at, action: step.act === "remove" ? "remove-item" : step.act === "duplicate" ? "duplicate-item" : "restore-item", index: place });
          if (!saved.isError) relist(key, saved);
          const whole = typeof list.block === "string" && !saved.isError ? lists.get(key) : undefined;
          if (whole && step.act === "duplicate") whole.refs.splice(whole.refs.indexOf(step.ref) + 1, 0, `new${made++}`);
          else if (whole) whole.refs = whole.refs.filter((ref) => ref !== step.ref);
        }
        if (saved?.isError) refuse(step, why(saved), saved);
        else {
          const copy = step.act === "duplicate" && isObject(saved?.data) && typeof saved.data.id === "string" ? saved.data.id : undefined;
          land(step, { page: list.page, section: String(list.block) }, saved ?? undefined, copy === undefined ? {} : { made: copy });
        }
        break;
      }
      case "button-add": {
        const block = step.section.startsWith("@") ? step.section : Number(step.section);
        const why1 = outline.pages.find((page) => page.path === step.page)?.rows[step.section]?.why;
        if (why1 !== undefined) { refuse(step, why1); break; }
        const saved = await ops.layoutSave(owner, { page: step.page, action: "add-item", block, list: "/buttons", content: { action: { label: step.words, ...("spot" in step.goes ? { spot: step.goes.spot } : { href: step.goes.href }), ...(step.look === "same" ? {} : { style: step.look }) } } });
        if (saved.isError) { refuse(step, why(saved)); break; }
        if (typeof block === "string") {
          const key = `${step.page}|${block}|/buttons`;
          lists.set(key, { refs: [...(lists.get(key)?.refs ?? []), `new${made++}`], hidden: new Set() });
        }
        land(step, { page: step.page, section: step.section });
        break;
      }
      case "button": {
        const pointer = pointerNow(places(), step.ref.page, step.ref.pointer);
        if (pointer === null) { refuse(step, GONE); break; }
        const ref = { ...step.ref, pointer };
        const at = { page: ref.page };
        const saved = await ops.whole(async () => {
          let now: Saved | null = null;
          if (step.goes !== null) now = "spot" in step.goes ? await ops.editSave(owner, { ...at, pointer: `${ref.pointer}/href`, value: null, spot: step.goes.spot }) : await ops.editSave(owner, { ...at, pointer: `${ref.pointer}/href`, value: step.goes.href });
          if (!now?.isError && step.words !== "") now = await ops.editSave(owner, { ...at, pointer: `${ref.pointer}/label`, value: step.words });
          if (!now?.isError && step.look !== "same") now = await ops.editSave(owner, { ...at, pointer: `${ref.pointer}/style`, value: step.look });
          return now;
        });
        if (saved === null || saved.isError) { refuse(step, saved === null ? "nothing to change" : why(saved)); break; }
        run.changed.push({ page: ref.page, pointer: `${ref.pointer}/label`, label: "Button" });
        land(step, { page: ref.page, pointer: `${ref.pointer}/label` }, undefined, { pointer: ref.pointer });
        break;
      }
      case "button-move": {
        const { ref } = step;
        const key = ref.row ? `${ref.page}|${ref.row.block}|${ref.row.list}` : "";
        const place = ref.row ? placeNow(places(), key, ref.row.ref) : null;
        const saved: Saved | null = ref.row && place !== null && step.other !== null ? await ops.layoutSave(owner, { page: ref.page, action: "move-item", block: ref.row.block, list: ref.row.list, index: place, direction: step.direction }) : null;
        if (saved === null || saved.isError) { refuse(step, saved === null ? "it has no other button beside it" : why(saved)); break; }
        // A row holds two at most, so a move swaps them.
        if (typeof ref.row?.block === "string") lists.get(key)?.refs.reverse();
        land(step, { page: ref.page, section: ref.section });
        break;
      }
      case "button-out": {
        const { ref } = step;
        const row = ref.row ? lists.get(`${ref.page}|${ref.row.block}|${ref.row.list}`) : undefined;
        const place = ref.row ? placeNow(places(), `${ref.page}|${ref.row.block}|${ref.row.list}`, ref.row.ref) : null;
        if (ref.row && place === null) { refuse(step, GONE); break; }
        const saved = ref.row ? await ops.layoutSave(owner, { page: ref.page, action: "remove-item", block: ref.row.block, list: ref.row.list, index: place }) : ref.optional ? await ops.editSave(owner, { page: ref.page, pointer: ref.pointer, value: null }) : null;
        if (saved === null || saved.isError) refuse(step, saved === null ? "This part needs its button. Its words and where it goes can change" : why(saved));
        else {
          if (row && typeof ref.row?.block === "string") row.refs = row.refs.filter((entry) => entry !== ref.row?.ref);
          land(step, { page: ref.page, section: ref.section });
        }
        break;
      }
      case "doc-add": {
        // Only a post and a person have a place for a photo. Anything else is made without it, and that is said.
        const place = step.kind === "posts" ? "image" : step.kind === "team" ? "photo" : null;
        const { photo, ...plain } = step;
        const image = photo && place ? { [place]: { src: `upload:${photo.id}`, alt: photo.alt } } : {};
        const saved: Saved = await ops.itemSave(owner, { action: "add-doc", kind: step.kind, values: { ...step.values, ...image } });
        if (saved.isError) { refuse(step, why(saved)); break; }
        if (photo && !place) run.left.push(noPlace(photo, `${aThing(ITEM_WORD[step.kind] ?? "item")} on your site`));
        if (step.kind === "events") run.addedEvents = true;
        const key = isObject(saved.data) && typeof saved.data.item === "string" ? saved.data.item : "";
        const added = photo && !place ? plain : step;
        land(added, docStop(`item:${key}`, ""), undefined, key === "" ? {} : { made: key });
        break;
      }
      case "doc": {
        const { doc } = step;
        const saved: Saved = doc.state === "new page" ? (step.act === "take_out" ? await ops.pageDrop(owner, doc.key) : { isError: true, text: step.act === "duplicate" ? "A whole page isn't duplicated. Ask for a new page and say what goes on it" : "it is not on the site yet", data: null }) : await ops.itemSave(owner, { action: step.act === "duplicate" ? "duplicate-doc" : step.act === "take_out" ? "remove-doc" : "restore-doc", item: doc.key });
        if (saved.isError) refuse(step, why(saved), saved);
        else {
          const copy = step.act === "duplicate" && isObject(saved.data) && typeof saved.data.item === "string" ? saved.data.item : undefined;
          land(step, undefined, undefined, copy === undefined ? {} : { made: copy });
        }
        break;
      }
      case "announce":
      case "announce-down": {
        const saved =
          step.do === "announce-down" ? await ops.editSave(owner, { page: "settings:notice", pointer: "/text", value: "" })
          : step.text === null ? await ops.editSave(owner, { page: "settings:notice", pointer: "/endsOn", value: step.lastDay })
          : await ops.editSave(owner, { page: "settings:notice", pointer: "/text", value: step.text, endsOn: step.lastDay });
        if (saved.isError) { refuse(step, why(saved)); break; }
        run.changed.push({ pointer: "settings:notice/text", label: "Announcement" });
        const over = step.do === "announce" ? replaced(step.text) : "";
        if (over !== "") run.said = over;
        land(step, undefined, undefined, over === "" ? {} : { before: site.notice.text });
        break;
      }
      case "closure": {
        const entry = step.closed ? { from: step.from, to: step.to, closed: true } : { from: step.from, to: step.to, opens: step.opens, closes: step.closes };
        const all = step.quiet || !(step.announce || !site.showsHours) ? [] : [...told, entry as SpecialHours];
        const announce = step.quiet ? false : all.length === 0 ? null : { text: closuresNotice(all, site.today, NOTICE_MAX), endsOn: all.reduce((day, one) => (one.to > day ? one.to : day), "") };
        const saved = await ops.saveClosure(owner, { entry, announce });
        if (saved.isError) { refuse(step, why(saved)); break; }
        if (all.length > 0) told.splice(0, told.length, ...all);
        special = [...special.filter((old) => old.from !== step.from || old.to !== step.to), entry as SpecialHours];
        const said = saved.data !== null && "changed" in saved.data ? saved.data.changed : [];
        run.changed.push(...said.filter((item) => item.pointer !== "/endsOn").map((item) => ({ pointer: `${item.page}${item.pointer}`, label: item.label })));
        if (said.length === 0) { run.already += 1; break; }
        if (saved.data !== null && "announced" in saved.data && saved.data.announced) run.said = saved.data.showsHours ? "The announcement at the top of your site says so too." : "Your site doesn't show opening hours, so the announcement at the top says it.";
        if (run.said !== undefined && all.length > 0) run.said = `${run.said} ${replaced(closuresNotice(all, site.today, NOTICE_MAX))}`.trim();
        land(step);
        break;
      }
      case "closure-out": {
        const rest = withRegularDays(special, step.from, step.to, site.today);
        if (JSON.stringify(rest) === JSON.stringify(special)) { refuse(step, "nothing different is set for then"); break; }
        const saved = await ops.editSave(owner, { page: "settings:business", pointer: "/specialHours", value: rest });
        if (saved.isError) { refuse(step, why(saved)); break; }
        special = rest;
        run.changed.push({ pointer: "settings:business/specialHours", label: stepLine(step, site.today) });
        land(step);
        break;
      }
      case "hours": {
        const saved = await ops.editSave(owner, { page: "settings:business", pointer: "/hours", value: step.hours });
        if (saved.isError) { refuse(step, why(saved)); break; }
        run.changed.push({ pointer: "settings:business/hours", label: "Opening hours" });
        land(step);
        break;
      }
      case "social": {
        const at = social.findIndex((entry) => entry.network === step.network);
        if (step.url === "" && at === -1) { run.already += 1; break; }
        const next = step.url === "" ? social.filter((_, index) => index !== at) : at === -1 ? [...social, { network: step.network, url: step.url }] : social.map((entry, index) => (index === at ? { ...entry, url: step.url } : entry));
        const saved = await ops.editSave(owner, { page: "settings:business", pointer: "/social", value: next });
        if (saved.isError) { refuse(step, why(saved)); break; }
        social = next;
        run.changed.push({ pointer: "settings:business/social", label: "Social links" });
        land(step);
        break;
      }
      case "menu": {
        const at = { page: step.page };
        let saved: Saved | null = null;
        if (step.act === "add") saved = await ops.editSave(owner, { ...at, pointer: "/menu", value: { label: step.label } });
        else if (step.act === "take_out") saved = await ops.editSave(owner, { ...at, pointer: "/menu", value: null });
        else if (step.act === "rename") saved = await ops.editSave(owner, { ...at, pointer: "/menu/label", value: step.label });
        else if (step.next) {
          const rest = menu.filter((path) => path !== step.page);
          const place = rest.indexOf(step.next.to) + (step.next.side === "after" ? 1 : 0);
          let now = menu.indexOf(step.page);
          if (now === -1 || rest.indexOf(step.next.to) === -1) { refuse(step, "both pages have to be in the menu"); break; }
          if (now === place) { run.already += 1; break; }
          saved = await ops.whole(async () => {
            let moved: Saved | null = null;
            for (; now !== place && !moved?.isError; now += now < place ? 1 : -1) moved = await ops.editSave(owner, { ...at, pointer: "/menu/order", value: now < place ? "later" : "earlier" });
            return moved;
          });
          if (!saved?.isError) { rest.splice(place, 0, step.page); menu.splice(0, menu.length, ...rest); }
        }
        if (saved === null || saved.isError) { refuse(step, saved === null ? "it did not say where to" : why(saved)); break; }
        if (step.act === "add" && !menu.includes(step.page)) menu.push(step.page);
        if (step.act === "take_out") menu.splice(0, menu.length, ...menu.filter((path) => path !== step.page));
        land(step);
        break;
      }
      case "style": {
        let used = step;
        let saved: Saved = await ops.editSave(owner, { page: "settings:brand", pointer: step.pointer, value: used.value });
        // The contrast check stays the hard stop. A color it refuses comes with the nearest one that can be read, and the line says so: it can look like another color.
        const nearest = isObject(saved.data) ? saved.data.nearest : undefined;
        if (saved.isError && typeof nearest === "string") {
          used = { ...step, value: nearest, line: `${step.line.replace(/: .*$/, "")}: ${lookColorWord(nearest)}, the closest to your color that people can read` };
          saved = await ops.editSave(owner, { page: "settings:brand", pointer: step.pointer, value: used.value });
          run.instead.set(steps.indexOf(step), used);
        }
        if (saved.isError) { refuse(step, why(saved)); break; }
        run.changed.push({ pointer: `settings:brand${step.pointer}`, label: used.line });
        land(used);
        break;
      }
      case "page": {
        const words = step.words.filter((word) => ["eyebrow", "title", "intro"].includes(word.name) && word.text.trim() !== "");
        const asked = { name: step.name, title: step.title, description: step.description, words, ...(step.photo ? { photo: { src: `upload:${step.photo.id}`, alt: step.photo.alt } } : {}) };
        let saved = await ops.pageSave(owner, { ...asked, menu: step.menu });
        // A menu that takes no more, or is not the owner's to change, never costs the page itself.
        const menuWhy = saved.isError === true && step.menu && saved.data !== null && "problems" in saved.data ? saved.data.problems.find((problem) => problem === MENU_FIXED_MESSAGE || problem === MENU_WORDS.full) : undefined;
        const menuFixed = menuWhy !== undefined;
        if (menuFixed) saved = await ops.pageSave(owner, { ...asked, menu: false });
        if (saved.isError || saved.data === null || !("path" in saved.data)) { refuse(step, why(saved)); break; }
        const { path, first, photoLeft } = saved.data;
        if (photoLeft && step.photo) run.left.push(noPlace(step.photo, "the top of a new page"));
        fresh = { path, name: oneLine(step.name, 60), keys: [first] };
        if (menuWhy !== undefined) run.left.push(person(`${quote(step.name)} in the menu (${menuWhy.replace(/\.$/, "")})`));
        const added = { ...step, ...(menuFixed ? { menu: false } : {}), ...(photoLeft ? { photo: undefined } : {}) };
        land(added, { page: path }, undefined, { made: path });
        break;
      }
    }
  }
  run.places = new Map([...places()].map(([key, refs]) => [key, back === null ? refs : refs.map((ref) => (typeof ref === "number" ? (back.get(key)?.[ref] ?? `new${ref}`) : ref))]));
  run.left.push(...[noRoom(over[FULL_CHANGES], `one publish holds ${MAX_OPERATIONS}`), noRoom(over[FULL_PAGES], `one publish changes at most ${MAX_PAGES} pages`), noRoom(over[FULL_ITEMS], `one publish changes at most ${MAX_ITEMS} items`)].flat());
  return run;
}
