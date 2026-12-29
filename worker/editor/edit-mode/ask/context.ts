// What an ask is given (build 13, 5.3), made from the request's one read of the site: the whole page it is about, or for the plan every page,
// with an id for each thing a step may name; what the rest of the site holds, by name; and the map from those ids to the real targets. The AI
// never sees a pointer, and an id that is not on the map is refused. A review's words are on neither: only the person's name, to take it out.
// Everything here is content to work on. It travels as JSON inside tags (`safe`), never as instructions.
import { colorUses } from "../../../../src/brand/color-uses.ts";
import { lookColorWord } from "../../../../src/edit-mode/looks.ts";
import { changeName, placeName } from "../../../../src/edit-mode/owner-words.ts";
import { SOCIAL_NETWORKS, WEEKDAYS, checkHours, type Hours } from "../../../../src/settings/business-facts.ts";
import { currentSpecialHours, dayAfter, weekdayName, type SpecialHours } from "../../../../src/settings/special-hours.ts";
import { plainText } from "../../../../src/lib/marks.ts";
import { isObject } from "../../json.ts";
import type { Edit, EditorField, OutlineSite, PlanOutline, PlanOutlinePage, SectionChoice } from "../drafts.ts";
import { ASK_LIMITS } from "./contract.ts";
import type { Holds } from "./instead.ts";
import { entryKey, namesOn, partCalled, type PageNames } from "./names.ts";
import type { Need, Take } from "./new-words.ts";
import type { SectionRef as SectionKey } from "../lists.ts";
import { safe } from "./prompt.ts";
import { designsOf, needsOf, roomFor, sectionChoices, takesOf } from "./room.ts";
import type { Offer } from "./tools.ts";

/** Something whose words a step may write: a field on a page, or one of a document. */
export interface FieldRef {
  /** A page path or a document key ("item:posts/x", "settings:business"). */
  target: string;
  pointer: string;
  /** `answer` is a field of an item new in this draft, changed with its whole form; `part` one text of a post's body; `lines` the address, one line each. */
  kind: "text" | "date" | "datetime" | "address" | "part" | "answer" | "lines";
  /** What the owner reads for it, and for what it is in. */
  name: string;
  where: string;
  now: string;
  /** Set for a photo's description: the photo's whole value. */
  image?: Record<string, unknown>;
  /** The section it is in, by key; absent for a document's. */
  section?: string;
  /** The formatting it takes; absent where it takes plain words only. */
  marks?: readonly string[];
}
export interface PhotoRef {
  target: string;
  pointer: string;
  name: string;
  where: string;
  now: Record<string, unknown>;
  section?: string;
}
export interface ButtonRef {
  page: string;
  where: string;
  section: string;
  pointer: string;
  words: string;
  /** Where it goes now. */
  href: string;
  /** The part it is in, where another button of the page says the same. */
  inPart?: string;
  row?: { block: SectionKey; list: string; ref: number | string };
  optional: boolean;
}
export interface ListRef {
  page: string;
  where: string;
  section: string;
  block: SectionKey;
  pointer: string;
  word: string;
  /** What the section is called (names.ts). */
  part?: string;
  /** Item n is items[n - 1]: the ones shown, in order, then the ones taken out. `called` is its whole name, where its words don't say which it is. */
  items: { ref: number | string; says: string; called?: string; out?: true; hidden?: boolean }[];
  takes: Take[];
  needs: Need[];
}
export interface DocRef {
  /** "<kind>/<slug>", or a new page's path. */
  key: string;
  kind: string;
  word: string;
  name: string;
  state: "live" | "out" | "new" | "new page";
  values?: Record<string, string>;
}
export interface SectionRef {
  number: number;
  key: string;
  type: string;
  /** The words at its top, else what kind of section it is. */
  says: string;
  /** Its whole name, where another section of the page says the same: "the second “Our tea” (the copy)". */
  called?: string;
  out: boolean;
  hidden: boolean;
  isNew: boolean;
  designs: string[];
  /** Each of them as a person sees it, by its name. */
  looks?: Record<string, string>;
  onPhone?: Record<string, string>;
  design: string;
  /** Its row of buttons has no room for one more. */
  full: boolean;
  /** What it holds, for one that is on the page. */
  holds?: Holds;
}
export type Place = { href: string } | { spot: { page: string; block: number } };

export interface AskMap {
  /** The page the ask is about. */
  page: string;
  pages: Map<string, { name: string; isNew: boolean; inMenu: boolean; sections: SectionRef[] }>;
  fields: Map<string, FieldRef>;
  photos: Map<string, PhotoRef>;
  buttons: Map<string, ButtonRef>;
  lists: Map<string, ListRef>;
  docs: Map<string, DocRef>;
  places: Map<string, Place & { says: string }>;
  files: Map<string, { name: string; kind: "photo" | "pdf" }>;
  looks: Map<string, { id: string; name: string; fonts: string }>;
  choices: SectionChoice[];
  site: OutlineSite;
  /** The collections each section shows, "<page>|<section key>" to kind: a change to one of its items is about that section. */
  shows: Map<string, string>;
  /** What the owner tapped: the section, and the thing in it, as a target a step can be compared with and by its id. */
  tapped: { section: string | null; target: string | null; id: string | null };
  /** The newest step of the draft, which `take_back` puts back: its stamp and, for a message's change, how things are without it. `label`: what it did in Undo's words, where no message made it. Null when there is none. */
  last: { step: string; says: string; label?: string } | null;
}

export interface BuiltContext {
  map: AskMap;
  /** The tags of the user message, each a whole line. */
  parts: string[];
  /** The tags' names, for the system text. */
  tags: string[];
}

export interface ContextInput {
  outline: PlanOutline;
  choices: SectionChoice[];
  /** The page the ask is about. */
  page: string;
  /** The section the chip names, or null for the whole page. */
  block: number | string | null;
  tapped?: string;
  /** The plan: the pages it may change, whole. The first call gets only its own page whole. */
  plan?: readonly string[];
  catalog?: unknown;
}

const CUTS = [Infinity, 200, 80, 30] as const;
const str = (value: unknown): string => (typeof value === "string" ? value : "");
const plainName = (text: string): string => plainText(text).trim();
const DAYS_SHOWN = 28;
/** The most items of a collection named, newest first, and the most shown with their words where a section says no number. */
const NAMED_MAX = 40;
const SHOWN_MAX = 12;

/** Today and the days after it, with their weekdays, so "this Saturday" is read and not worked out. */
export const calendar = (today: string): string[] => Array.from({ length: DAYS_SHOWN }, (_, at) => dayAfter(today, at)).map((day) => `${weekdayName(day)} ${day}`);

interface Shown {
  json: Record<string, unknown>;
  /** Every id in it, forgotten when it is dropped to fit. */
  ids: string[];
}

export function buildContext(input: ContextInput): BuiltContext {
  const { outline, choices } = input;
  const { site } = outline;
  // A field that was tapped is in a section, whether or not the chip named it.
  const block = input.block ?? (input.tapped === undefined ? null : (/^\/blocks\/(\d+|@[a-z0-9]{6})\/content\//.exec(input.tapped)?.[1] ?? null));
  const post = outline.docs.find((doc) => doc.kind === "posts" && input.page === `/blog/${doc.key.slice("posts/".length)}`);
  const inMenu = new Map((site.menu ?? []).map((entry) => [entry.path, entry]));
  const map: AskMap = {
    page: input.page, pages: new Map(), fields: new Map(), photos: new Map(), buttons: new Map(), lists: new Map(), docs: new Map(), places: new Map(), files: new Map(), looks: new Map(), choices, site, shows: new Map(),
    tapped: { section: block === null ? null : String(block), target: null, id: null },
    last: null,
  };
  // The announcement and the hours are settings with no id of their own: a tap on one is still a tap.
  if (input.tapped !== undefined && /^settings:notice\//.test(input.tapped)) map.tapped.target = input.tapped.replace("/", "|/");
  const names = outline.pages.map((page) => ({ path: page.path, name: page.name }));
  const uploads = outline.uploads ?? [];
  const says = (href: string): string =>
    placeName(href, names, {
      upload: (src) => uploads.find((file) => `upload:${file.id}` === src)?.name,
      spot: (path, anchor) => site.linkTo.spots.find((spot) => spot.page === path && spot.anchor === anchor)?.heading,
    });
  // Counted apart from the map, so an id forgotten to fit is never given again.
  const made = { f: 0, p: 0, b: 0, l: 0, d: 0 };
  const next = (letter: keyof typeof made): string => `${letter}${(made[letter] += 1)}`;
  const isTapped = (target: string, pointer: string, id: string): boolean => {
    if (input.tapped === undefined) return false;
    const mine = target.startsWith("/") ? target === input.page && input.tapped === pointer : input.tapped === `${target}${pointer}`;
    if (mine) Object.assign(map.tapped, { target: `${target}|${pointer}`, id });
    return mine;
  };
  const addField = (ref: FieldRef, extra: Record<string, unknown>): Record<string, unknown> => {
    const id = next("f");
    map.fields.set(id, Array.isArray(extra.marks) && extra.marks.length > 0 ? { ...ref, marks: extra.marks as string[] } : ref);
    return { id, ...extra, words: ref.now, ...(isTapped(ref.target, ref.pointer, id) ? { tapped: true } : {}) };
  };
  const addPhoto = (ref: PhotoRef, label: string): Record<string, unknown> => {
    const id = next("p");
    map.photos.set(id, ref);
    const src = str(ref.now.src);
    const file = uploads.find((entry) => `upload:${entry.id}` === src);
    // The description is words like any other: change_text rewrites it, by an id of its own.
    const described = addField({ target: ref.target, pointer: ref.pointer, kind: "text", name: `${ref.name} description`, where: ref.where, now: str(ref.now.alt), image: ref.now, ...(ref.section === undefined ? {} : { section: ref.section }) }, { label: "description", max: 200 });
    return { photo: id, label, ...(file ? { file: file.id } : {}), shows: str(ref.now.focus) || "center", description: described };
  };

  // ---- Pages ----

  const edited = (page: PlanOutlinePage, pointer: string, value: unknown): unknown => outline.draftEdits.find((edit: Edit) => edit.page === page.path && edit.pointer === pointer)?.value ?? value;
  /** "The headline" is the one at the top of a page. In a conversation the heading of another part needs a name of its own, or "put the headline back" fits both. */
  const headingName = (name: string, page: PlanOutlinePage, section: string): string => (name.toLowerCase() === "headline" && page.layout?.entries.find((entry) => !entry.removed)?.key !== section ? "Section heading" : name);
  const fieldOf = (page: PlanOutlinePage, section: string, pointer: string, field: EditorField): Record<string, unknown> | null => {
    const now = edited(page, pointer, field.value);
    const label = field.label.replace(/^.* \d+: /, "");
    if (field.kind === "image") return addPhoto({ target: page.path, pointer, name: changeName(field), where: page.name, now: isObject(now) ? now : {}, section }, label);
    const ref: FieldRef = { target: page.path, pointer, kind: field.kind, name: headingName(changeName(field), page, section), where: page.name, now: str(now), section };
    if (field.kind === "text") return addField(ref, { label, max: field.max, ...(field.required ? {} : { may_be_empty: true }), ...(field.format ? { marks: field.format } : {}) });
    return addField(ref, { label, day: field.kind === "datetime" ? "YYYY-MM-DDTHH:MM" : "YYYY-MM-DD" });
  };

  /** A page's sections in the page's order, each whole. */
  const sectionsOf = (page: PlanOutlinePage): { refs: SectionRef[]; shown: Shown[] } => {
    const names = namesOn(page, outline.draftEdits);
    const entries = page.layout?.entries ?? [];
    const ordered = [...entries.filter((entry) => !entry.removed), ...entries.filter((entry) => entry.removed)];
    const refs = ordered.map((entry, at): SectionRef => ({ number: at + 1, key: entry.key, type: entry.type, says: plainName(entry.heading) || entry.title, out: entry.removed, hidden: entry.hidden, isNew: entry.isNew, designs: Object.keys(page.designs[entry.key] ?? {}), looks: page.designs[entry.key] ?? {}, onPhone: page.phones[entry.key] ?? {}, design: entry.variant, full: page.rows[entry.key]?.why === undefined && page.rows[entry.key]?.room === 0 }));
    for (const ref of refs) {
      if (Object.hasOwn(page.holds, ref.key)) ref.holds = page.holds[ref.key];
      const whole = names.parts.get(ref.key);
      if (whole !== undefined) ref.called = whole;
    }
    const shown = refs.map((ref, at): Shown => {
      const entry = ordered[at];
      const before = { ...made };
      const from = refs.find((other) => other.key === entry.copyOf)?.number;
      const json: Record<string, unknown> = { section: ref.number, kind: entry.title, ...(entry.heading === "" ? {} : { heading: ref.says }), ...(ref.called === undefined ? {} : { called: ref.called }), ...(from === undefined ? {} : { copy_of: from }), ...(ref.hidden ? { hidden: true } : {}), ...(ref.out ? { taken_out: true } : {}), ...(ref.key === map.tapped.section && page.path === input.page ? { tapped: true } : {}) };
      Object.assign(json, designsOf(ref));
      if (!ref.out) Object.assign(json, partsOf(page, ref.key, names));
      const ids = (["f", "p", "b", "l"] as const).flatMap((letter) => Array.from({ length: made[letter] - before[letter] }, (_, n) => `${letter}${before[letter] + n + 1}`));
      return { json, ids };
    });
    return { refs, shown };
  };

  const partsOf = (page: PlanOutlinePage, key: string, names: PageNames): Record<string, unknown> => {
    const json: Record<string, unknown> = {};
    const block = page.blocks.find((entry) => String(entry.index) === key);
    const lists = page.lists.filter((list) => String(list.block) === key);
    const inList = (pointer: string): boolean => lists.some((list) => pointer.startsWith(`${list.pointer}/`));
    const loose = (block?.fields ?? []).filter((field) => !inList(field.pointer) && !field.label.endsWith(": button text"));
    const lines = loose.flatMap((field): Record<string, unknown>[] => { const line = fieldOf(page, key, `/blocks/${key}/content${field.pointer}`, field); return line === null ? [] : [line]; });
    const photos = lines.filter((entry) => "photo" in entry);
    const fields = lines.filter((entry) => !("photo" in entry));
    if (fields.length > 0) json.fields = fields;
    if (photos.length > 0) json.photos = photos;
    const twice = (label: string): boolean => page.buttons.filter((button) => plainName(button.label) === plainName(label)).length > 1;
    const buttons = page.buttons.filter((button) => button.section === key).map((button) => {
      const id = next("b");
      map.buttons.set(id, { page: page.path, where: page.name, section: key, pointer: button.pointer, words: button.label, href: button.href, ...(twice(button.label) ? { inPart: partCalled(page, names.parts, key) } : {}), ...(button.row ? { row: button.row } : {}), optional: button.optional });
      return { button: id, words: button.label, max: button.max, goes_to: says(button.href), ...(button.style === "" ? {} : { look: button.style }), ...(isTapped(page.path, `${button.pointer}/label`, id) ? { tapped: true } : {}) };
    });
    if (buttons.length > 0) json.buttons = buttons;
    const row = page.rows[key];
    // Without a row it takes no buttons, which is not a full row.
    if (row && row.why === undefined) json.more_buttons_that_fit = row.room;
    if (lists.length > 0) json.lists = lists.map((list) => {
      const id = next("l");
      const ref: ListRef = { page: page.path, where: page.name, section: key, block: list.block, pointer: list.pointer, word: list.itemWord, part: partCalled(page, names.parts, key), items: [], takes: takesOf(list), needs: needsOf(list) };
      map.lists.set(id, ref);
      const items = list.refs.map((item, at) => {
        const prefix = `${list.pointer}/${item}/`;
        const live = (block?.fields ?? []).filter((field) => typeof item === "number" && field.pointer.startsWith(prefix)).map((field) => ({ field, pointer: `/blocks/${key}/content${field.pointer}` }));
        const added = typeof item === "string" ? (list.added.find((entry) => `@${entry.id}` === item)?.fields ?? []).map((field) => ({ field, pointer: field.pointer })) : [];
        const words = [...live, ...added].filter(({ field }) => !field.label.endsWith(": button text")).flatMap(({ field, pointer }) => fieldOf(page, key, pointer, field) ?? []);
        const name = names.entries.get(entryKey(key, list.pointer, item)) ?? { says: "" };
        ref.items.push({ ref: item, ...name, hidden: typeof item === "number" && list.hidden.includes(item) });
        return { item: at + 1, ...(name.called === undefined ? {} : { called: name.called }), ...(typeof item === "number" && list.hidden.includes(item) ? { hidden: true } : {}), words };
      });
      const out = list.removed.map((index) => {
        const name = names.entries.get(entryKey(key, list.pointer, index)) ?? { says: "" };
        ref.items.push({ ref: index, ...name, out: true });
        return { item: ref.items.length, taken_out: true, was: name.called ?? name.says };
      });
      return { list: id, each_item: list.itemLabel, more_that_fit: roomFor(list), takes: ref.takes, items: [...items, ...out] };
    });
    const collection = page.shows[key];
    if (collection) {
      json.shows = collection.kind;
      map.shows.set(`${page.path}|${key}`, collection.kind);
    }
    return json;
  };

  const whole = input.plan === undefined ? outline.pages.filter((page) => page.path === input.page) : outline.pages.filter((page) => input.plan?.includes(page.path)).sort((a, b) => Number(b.path === input.page) - Number(a.path === input.page));
  const drawn = whole.map((page) => {
    const { refs, shown } = sectionsOf(page);
    const search = page.meta.map((field) => addField({ target: page.path, pointer: field.pointer, kind: "text", name: changeName(field), where: page.name, now: str(field.value) }, { label: field.pointer === "/title" ? "title in search results" : "line in search results", max: field.kind === "text" ? field.max : 0 }));
    map.pages.set(page.path, { name: page.name, isNew: page.isNew, inMenu: inMenu.get(page.path)?.inMenu === true, sections: refs });
    return { page, shown, search };
  });
  for (const page of outline.pages) if (!map.pages.has(page.path)) map.pages.set(page.path, { name: page.name, isNew: page.isNew, inMenu: inMenu.get(page.path)?.inMenu === true, sections: [] });

  /** The pages' JSON within its cap: far words are cut first, then far sections keep only their number and heading. The tapped section is never touched. */
  const cap = input.plan === undefined ? ASK_LIMITS.maxPageChars : ASK_LIMITS.maxOutlineChars;
  const shorten = (value: unknown, cut: number): unknown => {
    if (Array.isArray(value)) return value.map((entry: unknown) => shorten(entry, cut));
    if (!isObject(value)) return value;
    return Object.fromEntries(Object.entries(value).flatMap(([name, entry]: [string, unknown]) => (name === "words" && typeof entry === "string" && entry.length > cut ? [[name, `${entry.slice(0, cut)}…`], ["cut", true]] : [[name, shorten(entry, cut)]])));
  };
  const render = (cut: number, dropped: ReadonlySet<Shown>): string => {
    const pages = drawn.map(({ page, shown, search }) => ({
      page: page.path, name: page.name, ...(page.isNew ? { new_page: true } : {}), search,
      sections: shown.map((entry) => (dropped.has(entry) ? { section: entry.json.section, kind: entry.json.kind, heading: entry.json.heading, not_shown: true } : entry.json.tapped === true ? entry.json : shorten(entry.json, cut))),
    }));
    return safe(input.plan === undefined ? (pages[0] ?? { page: input.page, name: post?.name ?? input.page, sections: [] }) : { pages });
  };
  const dropped = new Set<Shown>();
  let pagesJson = "";
  for (const cut of CUTS) {
    pagesJson = render(cut, dropped);
    if (pagesJson.length <= cap) break;
  }
  const far = drawn.flatMap(({ shown }) => shown).filter((entry) => entry.json.tapped !== true);
  while (pagesJson.length > cap && far.length > 0) {
    const last = far.pop();
    if (last) {
      dropped.add(last);
      for (const id of last.ids) for (const ids of [map.fields, map.photos, map.buttons, map.lists]) ids.delete(id);
    }
    pagesJson = render(30, dropped);
  }

  // ---- Posts, events, people ----

  const newest = [...outline.docs].sort((a, b) => (a.kind === b.kind ? (a.kind === "posts" || a.kind === "videos" || a.kind === "episodes" ? b.date.localeCompare(a.date) : a.kind === "events" ? a.date.localeCompare(b.date) : a.order - b.order) : 0));
  const onPage = new Set<string>();
  for (const page of whole) {
    for (const { kind, count } of Object.values(page.shows)) {
      const live = newest.filter((doc) => doc.kind === kind && doc.state !== "out" && (kind !== "events" || doc.date.slice(0, 10) >= site.today));
      for (const doc of live.slice(0, count ?? (page.path === "/blog" || kind !== "posts" ? SHOWN_MAX : 3))) onPage.add(doc.key);
    }
  }
  if (post) onPage.add(post.key);
  const docJson = (doc: (typeof newest)[number]): Record<string, unknown> => {
    const id = next("d");
    map.docs.set(id, { key: doc.key, kind: doc.kind, word: doc.word, name: doc.name, state: doc.state, ...(doc.values ? { values: doc.values } : {}) });
    const json = { doc: id, kind: doc.word, name: doc.name, ...(doc.state === "out" ? { taken_out: true } : {}) };
    if (!onPage.has(doc.key)) return json;
    const target = `item:${doc.key}`;
    const lines = doc.fields.filter((field) => field.kind !== "part" || doc === post || input.plan !== undefined).map((field) => {
      if (field.kind === "image") return addPhoto({ target, pointer: field.pointer, name: field.name, where: `the ${doc.word} “${doc.name}”`, now: isObject(field.value) ? field.value : {} }, field.label);
      const kind = doc.state === "new" ? "answer" : field.kind;
      return addField({ target, pointer: field.pointer, kind, name: field.name, where: `the ${doc.word} “${doc.name}”`, now: str(field.value) }, { label: field.label, ...(field.kind === "date" || field.kind === "datetime" ? { day: "YYYY-MM-DDTHH:MM" } : { max: field.max }), ...(field.format ? { marks: field.format } : {}) });
    });
    return { ...json, ...(input.tapped?.startsWith(`${target}/`) ? { tapped: true } : {}), fields: lines };
  };
  const listed = (["posts", "events", "team", "videos", "episodes", "testimonials"] as const).flatMap((kind) => {
    const all = newest.filter((doc) => doc.kind === kind);
    return [...all.filter((doc) => onPage.has(doc.key)), ...all.filter((doc) => !onPage.has(doc.key))].slice(0, NAMED_MAX);
  });
  const docs = listed.map(docJson);
  for (const page of outline.pages) {
    if (!page.isNew) continue;
    const id = next("d");
    map.docs.set(id, { key: page.path, kind: "pages", word: "new page", name: page.name, state: "new page" });
    docs.push({ doc: id, kind: "new page, not published", name: page.name });
  }
  let docsJson = safe(docs);
  for (const cut of [80, 30]) if (docsJson.length > ASK_LIMITS.maxDocsChars) docsJson = safe(docs.map((doc) => (doc.tapped === true ? doc : shorten(doc, cut))));

  // ---- The site ----

  const { business } = site;
  const details = [
    ...(["name", "phone", "email", "hoursNote", "serviceArea"] as const).map((key) => addField({ target: "settings:business", pointer: `/${key}`, kind: "text", name: { name: "Business name", phone: "Phone", email: "Email", hoursNote: "Note under the hours", serviceArea: "Towns and areas you serve" }[key], where: "", now: str(business[key]) }, { label: { name: "business name", phone: "phone number, everywhere it shows", email: "email address", hoursNote: "note under the hours", serviceArea: "area served" }[key], max: { name: 80, phone: 20, email: 120, hoursNote: 120, serviceArea: 120 }[key] })),
    addField({ target: "settings:business", pointer: "/address", kind: "lines", name: "Address", where: "", now: Array.isArray(business.address) ? business.address.filter((line) => typeof line === "string").join("\n") : "" }, { label: "address, one line each", max: 320 }),
  ];
  const hours = regularHours(site);
  for (const [at, look] of (site.brand?.looks ?? []).entries()) map.looks.set(`look${at + 1}`, look);
  const fonts = site.brand?.options;
  const siteJson = {
    pages: outline.pages.map((page) => ({ page: page.path, name: page.name, ...(site.menu === null ? {} : { in_menu: inMenu.get(page.path)?.inMenu === true ? inMenu.get(page.path)?.name : false }) })),
    ...(site.menu === null ? {} : { menu_order: site.menu.filter((entry) => entry.inMenu).map((entry) => entry.path) }),
    announcement: site.notice.text === "" ? "none" : { text: site.notice.text, last_day: site.notice.endsOn ?? "none" },
    details,
    hours: hours === null ? "none set" : Object.fromEntries(WEEKDAYS.map((day) => { const value = hours[day]; return [day, value === "closed" ? "closed" : `${value.opens} to ${value.closes}`]; })),
    days_off_and_different_hours: specialNow(site).map((entry) => ({ from: entry.from, to: entry.to, ...("closed" in entry ? { closed: true } : { opens: entry.opens, closes: entry.closes }) })),
    social: Array.isArray(business.social) ? business.social.flatMap((entry) => SOCIAL_NETWORKS.filter((network) => isObject(entry) && network.id === entry.network).map((network) => network.id)) : [],
    ...(site.brand ? { looks: [...map.looks].map(([id, look]) => ({ id, name: look.name, fonts: look.fonts })), colors: colorsNow(site.brand.colors), ...(fonts ? { fonts: { heading: fonts.display.map((font) => font.id), body: fonts.body.map((font) => font.id), accent: fonts.accent.map((font) => font.id), now: site.brand.fonts } } : {}) } : {}),
  };

  // ---- Where a button goes, the files, the designs ----

  const place = (to: string, where: Place, words: string): Record<string, unknown> => {
    map.places.set(to, { ...where, says: words });
    return { to, is: words };
  };
  const places = [
    ...outline.pages.map((page) => place(page.path, { href: page.path }, page.name)),
    ...site.linkTo.spots.map((spot, at) => ({ ...place(`spot${at + 1}`, { spot: { page: spot.page, block: spot.block } }, `${map.pages.get(spot.page)?.name ?? spot.page}, at “${spot.heading}”`), ...(spot.page === input.page ? { section: map.pages.get(spot.page)?.sections.find((section) => section.key === String(spot.block))?.number } : {}) })),
    ...(site.linkTo.demo === false ? [] : [place("demo", { href: site.linkTo.demo }, "the demo: this site, for a visitor to try changing")]),
    ...(site.linkTo.booking ? [place("booking", { href: "@booking" }, "the booking link")] : []),
    ...site.linkTo.files.map((file) => place(file.href, { href: file.href }, `the file ${file.name}`)),
  ];
  for (const file of uploads) {
    map.files.set(file.id, { name: file.name, kind: file.kind });
    if (file.kind === "pdf") map.places.set(file.id, { href: `upload:${file.id}`, says: `the file ${file.name}` });
  }
  const files = uploads.slice(0, ASK_LIMITS.maxFiles).map((file) => ({ id: file.id, name: file.name, kind: file.kind, ...(file.description ? { description: file.description } : {}), ...(file.usedOn && file.usedOn.length > 0 ? { used_on: file.usedOn } : {}) }));

  const tags: [string, string][] = [
    ["today", safe({ date: site.today, weekday: weekdayName(site.today) })],
    ["calendar", safe(calendar(site.today))],
    [input.plan === undefined ? "page" : "site_outline", pagesJson],
    ["items", docsJson],
    ["site", safe(siteJson)],
    ["places", safe(places)],
    ["section_choices", safe(sectionChoices(choices))],
    ...(outline.uploads === null ? [] : [["files", safe(files)] as [string, string]]),
    ...(input.catalog === undefined ? [] : [["catalog_prices", safe(input.catalog)] as [string, string]]),
  ];
  return { map, parts: tags.map(([name, json]) => `<${name}>${json}</${name}>`), tags: tags.map(([name]) => name) };
}

/** The two colors an owner can change with what each is seen on, and what the filled buttons take: a site's own answer (src/brand/color-uses.ts). */
function colorsNow(now: { brand: string; accent: string; buttons: string }): Record<string, unknown> {
  const uses = colorUses();
  return {
    main_color: { now: now.brand, seen_on: uses.brand },
    accent_color: { now: now.accent, seen_on: uses.accent },
    filled_buttons: { now: `${now.buttons} (${lookColorWord(now.buttons)})`, set_by: uses.buttons.role === "brand" ? "main_color" : uses.buttons.role === "accent" ? "accent_color" : "neither: no color here changes them" },
  };
}

/** The regular week, or null when none is set. */
export function regularHours(site: OutlineSite): Hours | null {
  const { hours } = site.business;
  return hours !== null && hours !== undefined && checkHours(hours) === null ? (hours as Hours) : null;
}

export const specialNow = (site: OutlineSite): SpecialHours[] => currentSpecialHours(site.business.specialHours, site.today);

/** What this site lets an ask do. */
export const offerOf = (outline: PlanOutline, catalog: boolean): Offer => ({ menu: outline.site.menu !== null, style: outline.site.brand !== null, files: outline.uploads !== null, catalog });
