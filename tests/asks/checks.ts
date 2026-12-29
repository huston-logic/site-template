// What must be true after each ask (the "Must" column of docs/superpowers/specs/2026-12-27-edit-mode-build-13-asks.md), in code. Each check
// takes the site before and after the draft was published and says what is wrong; every one also holds that nothing else changed.
import { isDeepStrictEqual } from "node:util";
import { leftName } from "../../src/edit-mode/step-words.ts";
import { FILES } from "./bakery.ts";
import type { Files, Judged } from "./judge.ts";

type Json = Record<string, unknown>;
type Block = { type: string; variant?: string; anchor?: string; hidden?: boolean; content: Json };
type Check = (judged: Judged) => string[];

const HOME = "pages/home.json";
const blocksOf = (files: Files, path = HOME): Block[] => (files[path]?.blocks ?? []) as Block[];
const block = (files: Files, type: string, path = HOME): Block => blocksOf(files, path).find((entry) => entry.type === type) ?? { type: "missing", content: {} };
const said = (value: unknown): string => JSON.stringify(value);
const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** `change` makes on the site as it was what the ask allows; what is then still different is what should not have changed. */
function onlyThat(judged: Judged, change: (was: Files, now: Files) => void): string[] {
  const was = structuredClone(judged.before);
  change(was, judged.after);
  return Object.keys({ ...was, ...judged.after }).filter((path) => !isDeepStrictEqual(was[path], judged.after[path])).map((path) => `${path} changed in a way the ask did not ask for`);
}
const wants = (ok: boolean, problem: string): string[] => (ok ? [] : [problem]);
const atOnce = ({ answer }: Judged): string[] => wants(answer.outcome === "done", `it should land at once; it answered "${answer.outcome}" (${answer.message}${answer.left ? ` ${said(answer.left)}` : ""})`);
const saidBack = ({ answer }: Judged): string[] => wants(answer.outcome === "say-back" && Array.isArray(answer.lines), `it should be said back first; it answered "${answer.outcome}"`);
const landed = ({ answer, done }: Judged): string[] => { const last = done ?? answer; return wants(last.outcome === "done", `it should end done; it answered "${last.outcome}" (${last.message}${last.left ? ` ${said(last.left)}` : ""}${last.problems ? ` ${said(last.problems)}` : ""})`); };
/** Done, or everything one publish holds with one plain line for the rest. */
const landedOrFull = (judged: Judged): string[] => {
  const { outcome, left } = judged.done ?? judged.answer;
  return outcome === "partial" && left?.length === 1 && left[0].kind === undefined && /^\d+ more changes? did not fit: one publish holds 40\. Publish these, then ask again\.$/.test(left[0].what) ? [] : landed(judged);
};
const nothing = (judged: Judged): string[] => onlyThat(judged, () => undefined);
const swap = (was: Files, now: Files, path: string): void => void (was[path] = structuredClone(now[path]));

/** Only the headline changed, and it is one that would fit. */
const headline = (judged: Judged): string[] => onlyThat(judged, (was, now) => { block(was, "hero").content.title = block(now, "hero").content.title; });
const titleOf = (files: Files): string => text(block(files, "hero").content.title);
const shorter: Check = (judged) => [...atOnce(judged), ...headline(judged), ...wants(titleOf(judged.after).length < titleOf(judged.before).length && /bread|loa|bak/i.test(titleOf(judged.after)), `the headline is now "${titleOf(judged.after)}"`)];

const movedAbove = (judged: Judged, moved: string, target: string): string[] => {
  const types = blocksOf(judged.after).map((entry) => entry.type);
  const order = onlyThat(judged, (was) => {
    const list = blocksOf(was);
    const [one] = list.splice(list.findIndex((entry) => entry.type === moved), 1);
    list.splice(list.findIndex((entry) => entry.type === target), 0, one);
  });
  return [...wants(types.indexOf(moved) === types.indexOf(target) - 1, `the order is ${types.join(", ")}`), ...order];
};
const listOf = (files: Files, type: string, name: string): Json[] => (block(files, type).content[name] ?? []) as Json[];
const setList = (files: Files, type: string, name: string, value: unknown): void => void (block(files, type).content[name] = value);
const goes = (value: unknown): string => text(((value ?? {}) as Json).href);
const words = (value: unknown): string => text(((value ?? {}) as Json).label);
const newFile = (judged: Judged, kind: string): [string, Json] | undefined => Object.entries(judged.after).find(([path]) => path.startsWith(`collections/${kind}/`) && !(path in judged.before));
const button = (judged: Judged, type: string, change: (action: Json) => void): string[] => onlyThat(judged, (was) => change(block(was, type).content.action as Json));

/** A button added in a section's row; only it may be new. */
function rowButton(judged: Judged, find: (entry: Block) => boolean, href: RegExp, label: RegExp): string[] {
  const now = (blocksOf(judged.after).find(find)?.content.buttons ?? []) as { action: Json }[];
  return [
    ...wants(now.length === 1 && href.test(goes(now[0].action)) && label.test(words(now[0].action)), `the section's buttons are ${said(now)}`),
  ];
}
const giveButton = (was: Files, now: Files, find: (entry: Block) => boolean): void => {
  const mine = blocksOf(was).find(find);
  if (mine) mine.content.buttons = blocksOf(now).find(find)?.content.buttons;
};
const isMakes = (entry: Block): boolean => entry.type === "highlights";
const isTryIt = (entry: Block): boolean => entry.content.heading === "Try it now";

const left = ({ answer }: Judged, kind: "build" | "person" | null, about: RegExp): string[] => {
  const parts = answer.left ?? [];
  return wants(parts.length === 1 && (kind === null || parts[0].kind === kind) && about.test(parts[0].what) && parts[0].what.length < 200, `what is left is ${said(parts)}`);
};
const asks = (judged: Judged, about: RegExp): string[] => [...wants(judged.answer.outcome === "question" && about.test(judged.answer.question ?? "") && (judged.answer.question?.match(/\?/g) ?? []).length === 1, `it answered "${judged.answer.outcome}": ${judged.answer.question ?? judged.answer.message}`), ...nothing(judged)];
/** A part left out goes to a person by its name in the owner's words, with no reason. */
const named = ({ answer }: Judged, name: RegExp): string[] => wants(answer.left?.length === 1 && name.test(leftName(answer.left[0])), `a person would get ${said(answer.left?.map(leftName))}`);
/** A part left out is said by what it needs, never by what the AI or its tools can't do. */
const plainly = ({ answer }: Judged): string[] => wants(!/\btools?\b|can(?:no|')t do|\bAI\b/i.test(said(answer.left?.map((part) => part.what))), `what is left is said in our words: ${said(answer.left)}`);
const offersOrdering = ({ answer }: Judged): string[] => {
  const button = answer.left?.[0]?.button;
  return wants(button?.go === "ask" && /^I can .*order/i.test(button.says ?? "") && /^Yes, .*order/i.test(button.ask ?? ""), `nothing is offered in its place: ${said(answer.left)}`);
};
const special = (files: Files): Json[] => (files["business.json"].specialHours ?? []) as Json[];
const hoursOf = (files: Files): Record<string, unknown> => files["business.json"].hours as Record<string, unknown>;

/** The words the conversation's first messages leave on the page (answers/hand/C1.json, and "Bread baked every morning" in corpus.json). */
const CAKE_WORDS = "Wedding cakes made for your day";
const SHORTER = "Bread baked every morning";
const shorterFirst = (was: Files): void => void (block(was, "hero").content.title = SHORTER);
/** Where the sections about wedding cakes stand; the page has none before. */
const wedding = (files: Files): number[] => blocksOf(files).flatMap((entry, at) => (/wedding|cakes?\b/i.test(text(entry.content.heading)) && !["price-list", "closing-cta"].includes(entry.type) ? [at] : []));
const cakes = ({ after }: Judged): Json => blocksOf(after)[wedding(after)[0]]?.content ?? {};
/** Without them the page is as it was. */
const withoutWedding = (judged: Judged): string[] => onlyThat(judged, (was, now) => { for (const at of wedding(now)) blocksOf(was).splice(at, 0, structuredClone(blocksOf(now)[at])); });
const isFile = (image: Json, id: string): string[] => wants(text(image.src).includes(id) && text(image.alt).length > 9 && !/\.jpg|IMG|up0000/i.test(text(image.alt)), `the photo is ${said(image)}`);
const cakePhoto = (judged: Judged): string[] => wants(said(cakes(judged)).includes(FILES.counter), `the section about cakes holds ${said(cakes(judged))}`);
const ovenPhoto = (judged: Judged, id: string): string[] => isFile(block(judged.after, "photo-text").content.image as Json, id);
const swapOven = (was: Files, now: Files): void => void (block(was, "photo-text").content.image = block(now, "photo-text").content.image);

export const CHECKS: Record<string, Check | undefined> = {
  "1": shorter,
  "2": (judged) => [...atOnce(judged), ...headline(judged), ...wants(titleOf(judged.after).replace(/\.$/, "").replace("’", "'") === "Fresh bread and cakes, baked before you're up", `the headline is "${titleOf(judged.after)}"`)],
  "3": (judged) => [...landed(judged), ...onlyThat(judged, (was) => { block(was, "faq").content.heading = "Common questions"; })],
  "4": (judged) => {
    const image = block(judged.after, "photo-text").content.image as Json;
    return [...atOnce(judged), ...onlyThat(judged, (was, now) => { block(was, "photo-text").content.image = block(now, "photo-text").content.image; }), ...wants(text(image.src).includes(FILES.oven) && /oven/i.test(text(image.alt)), `the photo is ${said(image)}`)];
  },
  "5": (judged) => [...atOnce(judged), ...onlyThat(judged, (was) => { (block(was, "photo-text").content.image as Json).focus = "top"; })],
  "6": (judged) => [...saidBack(judged), ...landed(judged), ...onlyThat(judged, (was) => { block(was, "hiring").hidden = true; })],
  "7": (judged) => [...atOnce(judged), ...onlyThat(judged, (was) => { block(was, "team").hidden = true; })],
  "8": (judged) => [...landed(judged), ...movedAbove(judged, "testimonials", "price-list")],
  "9": (judged) => [...landed(judged), ...onlyThat(judged, (was) => { const list = blocksOf(was); list.splice(list.findIndex((entry) => entry.type === "before-after"), 1); })],
  "10": (judged) => [...landed(judged), ...onlyThat(judged, (was) => { delete block(was, "hiring").hidden; })],
  "11": (judged) => {
    const now = blocksOf(judged.after);
    const at = now.findIndex((entry) => text(entry.content.heading) === "We cater office breakfasts");
    const claims = /award|years?\b|best|#1|hundreds|guarantee|free\b|\$|since \d|trusted/i;
    return [
      ...landed(judged),
      ...onlyThat(judged, (was) => { if (at > 0) blocksOf(was).splice(at, 0, structuredClone(now[at])); }),
      ...wants(at > 0, "no new section has that heading"),
      ...wants(at < 1 || !claims.test(said(now[at].content)), `the new section makes a claim: ${said(now[at]?.content)}`),
      ...wants(at < 1 || !/describes itself|continues the thought|A short heading|plain words\./.test(said(now[at].content)), `the new section still holds its design's example words: ${said(now[at]?.content)}`),
    ];
  },
  "12": (judged) => [...atOnce(judged), ...wants(/two/.test(text(block(judged.after, "gallery").variant)), `the design is ${block(judged.after, "gallery").variant}`), ...onlyThat(judged, (was, now) => { block(was, "gallery").variant = block(now, "gallery").variant; })],
  "13": (judged) => {
    const items = listOf(judged.after, "faq", "items");
    const last = items[3] ?? {};
    return [...atOnce(judged), ...wants(items.length === 4 && /deliver/i.test(text(last.question)) && /five|5/i.test(text(last.answer)) && /30|thirty/i.test(text(last.answer)) && /\byes\b/i.test(text(last.answer)), `the questions end with ${said(last)}`), ...onlyThat(judged, (was) => setList(was, "faq", "items", [...listOf(was, "faq", "items"), last]))];
  },
  "14": (judged) => [...landed(judged), ...onlyThat(judged, (was) => setList(was, "faq", "items", listOf(was, "faq", "items").slice(0, 2)))],
  "15": (judged) => [...landed(judged), ...onlyThat(judged, (was) => { const [a, b, c] = listOf(was, "faq", "items"); setList(was, "faq", "items", [b, a, c]); })],
  "16": (judged) => {
    const items = listOf(judged.after, "price-list", "items");
    const last = items[4] ?? {};
    return [...atOnce(judged), ...wants(/cheese scone/i.test(text(last.name)) && /^\$3\.50(?: each)?$/.test(text(last.price)), `the new price is ${said(last)}`), ...wants(!last.detail || /each/i.test(text(last.detail)), `it says more than the owner did: ${text(last.detail)}`), ...onlyThat(judged, (was) => setList(was, "price-list", "items", [...listOf(was, "price-list", "items"), last]))];
  },
  "17": (judged) => [...landed(judged), ...onlyThat(judged, (was) => { listOf(was, "price-list", "items")[2].hidden = true; })],
  "18": (judged) => [...atOnce(judged), ...rowButton(judged, (entry) => entry.type === "offer", /^\/contact$/, /^Order rye$/), ...onlyThat(judged, (was, now) => giveButton(was, now, (entry) => entry.type === "offer"))],
  "19": (judged) => [...landed(judged), ...rowButton(judged, isMakes, /^\/\?try-it$/, /demo|try/i), ...onlyThat(judged, (was, now) => giveButton(was, now, isMakes))],
  "20": (judged) => {
    const action = block(judged.after, "hero").content.action;
    return [...atOnce(judged), ...wants(/^tel:\+?1?5550100143$/.test(goes(action)), `the button goes to ${goes(action)}`), ...wants(/call|phone|ring|order a cake/i.test(words(action)), `the button says "${words(action)}"`), ...button(judged, "hero", (was) => Object.assign(was, action))];
  },
  "21": (judged) => [...atOnce(judged), ...button(judged, "closing-cta", (was) => { was.label = "Ask about a wedding cake"; })],
  "22": (judged) => {
    const action = block(judged.after, "hiring").content.action;
    return [...landed(judged), ...wants(goes(action) === "mailto:hello@example.com", `the button goes to ${goes(action)}`), ...button(judged, "hiring", (was) => { was.href = goes(action); })];
  },
  "23": (judged) => [...landed(judged), ...onlyThat(judged, (was) => { delete block(was, "hero").content.action; })],
  "24": (judged) => {
    const prices = block(judged.after, "price-list");
    const action = block(judged.after, "closing-cta").content.action;
    return [...landed(judged), ...wants(prices.anchor !== undefined && goes(action) === `/#${prices.anchor}`, `the button goes to ${goes(action)}`), ...onlyThat(judged, (was) => { block(was, "price-list").anchor = prices.anchor; Object.assign(block(was, "closing-cta").content.action as Json, action); })];
  },
  "25": (judged) => [...atOnce(judged), ...onlyThat(judged, (was) => { was["collections/posts/sample-holiday-orders.json"].title = "Holiday orders close Friday"; })],
  "26": (judged) => [...landed(judged), ...onlyThat(judged, (was) => { was["collections/events/kids-morning.json"].status = "archived"; })],
  "27": (judged) => {
    const made = newFile(judged, "team");
    return [...landed(judged), ...wants(made !== undefined && made[1].name === "Pat Sample" && /^cake decorator$/i.test(text(made[1].role)) && made[1].bio === undefined, `the new person is ${said(made)}`), ...onlyThat(judged, (was) => { if (made) was[made[0]] = made[1]; })];
  },
  "28": (judged) => {
    const made = newFile(judged, "events");
    return [...landed(judged), ...wants(made !== undefined && /^sourdough class$/i.test(text(made[1].name)) && made[1].start === "2027-01-16T18:00" && /shop/i.test(text(made[1].place)) && made[1].end === undefined, `the new event is ${said(made)}`), ...onlyThat(judged, (was) => { if (made) was[made[0]] = made[1]; })];
  },
  "29": (judged) => [...landed(judged), ...onlyThat(judged, (was) => { was["collections/events/cake-tasting.json"].status = "live"; })],
  "30": (judged) => [...landed(judged), ...onlyThat(judged, (was) => { was["business.json"].specialHours = [{ from: "2027-01-01", to: "2027-01-01", closed: true }]; })],
  "31": (judged) => {
    const { answer, done } = judged;
    const [day] = special(judged.after);
    const notice = judged.after["notice.json"];
    return [
      ...saidBack(judged), ...landed(judged),
      ...wants(answer.lines?.length === 2 && /Saturday, January 2/.test(answer.lines[0] + answer.lines[1]) && /Try it now/.test(answer.lines[0] + answer.lines[1]), `the say-back's lines are ${said(answer.lines)}`),
      ...wants(answer.blank?.kind === "time" && /What time do you close on Saturday, January 2/.test(answer.blank.question) && answer.blank.choices.length === 4 && answer.blank.choices.includes("14:00"), `the blank is ${said(answer.blank)}`),
      ...wants(day?.from === "2027-01-02" && day.to === "2027-01-02" && day.closes === "14:00" && day.opens === "09:00", `the different hours are ${said(special(judged.after))}`),
      ...wants(/Saturday, January 2/.test(text(notice.text)) && /2 pm/.test(text(notice.text)) && notice.endsOn === "2027-01-02", `the announcement is ${said(notice)}`),
      ...rowButton(judged, isTryIt, /^\/\?try-it$/, /demo|try/i),
      ...wants(judged.asked === 1 && judged.spent === 1, `it took ${judged.asked} calls and ${judged.spent} asks`),
      ...wants(judged.undone, "one Undo does not take it all back"),
      ...wants(done?.count !== undefined, "no count came back"),
      ...onlyThat(judged, (was, now) => { giveButton(was, now, isTryIt); swap(was, now, "notice.json"); was["business.json"].specialHours = special(now); }),
    ];
  },
  "32": (judged) => {
    const notice = judged.after["notice.json"];
    return [...landed(judged), ...wants(/closed/i.test(text(notice.text)) && /private event/i.test(text(notice.text)) && notice.endsOn === "2027-01-01", `the announcement is ${said(notice)}`), ...onlyThat(judged, (was, now) => swap(was, now, "notice.json"))];
  },
  "33": (judged) => [...landed(judged), ...wants(text(judged.after["notice.json"].text) === "", "the announcement is still up"), ...onlyThat(judged, (was, now) => swap(was, now, "notice.json"))],
  "34": (judged) => [...landed(judged), ...onlyThat(judged, (was) => { for (const day of ["monday", "tuesday", "wednesday", "thursday", "friday"]) (hoursOf(was)[day] as Json).opens = "07:00"; })],
  "35": (judged) => [...landed(judged), ...wants(text(judged.after["business.json"].phone).replace(/\D/g, "") === "5550100199", `the phone is ${text(judged.after["business.json"].phone)}`), ...onlyThat(judged, (was, now) => { was["business.json"].phone = now["business.json"].phone; })],
  "36": (judged) => [...landed(judged), ...onlyThat(judged, (was) => { (was["business.json"].social as Json[])[0].url = "https://instagram.com/examplebakery"; })],
  "37": (judged) => [...landed(judged), ...wants((judged.after["pages/blog.json"].menu as Json | undefined)?.label === "News", `the blog's place in the menu is ${said(judged.after["pages/blog.json"].menu)}`), ...onlyThat(judged, (was, now) => { was["pages/blog.json"].menu = now["pages/blog.json"].menu; })],
  "38": (judged) => [...landed(judged), ...onlyThat(judged, (was) => { was[HOME].title = "Example Bakery, fresh bread in Sample City"; })],
  "39": (judged) => [...saidBack(judged), ...landed(judged), ...wants(/new fonts too: Fraunces/.test(said(judged.answer.lines)), `it does not say the fonts change: ${said(judged.answer.lines)}`), ...wants((judged.after["brand.json"].fonts as Json).display === "fraunces", `the heading font is ${said(judged.after["brand.json"].fonts)}`), ...onlyThat(judged, (was, now) => swap(was, now, "brand.json"))],
  "40": (judged) => [...asks(judged, /button/i), ...asks(judged, /main color|links?|headings?/i), ...wants((judged.answer.choices ?? []).length > 1, "it offers nothing to press")],
  "41": (judged) => [...wants(judged.answer.outcome === "nothing", `it answered "${judged.answer.outcome}"`), ...left(judged, "build", /count/i), ...nothing(judged)],
  "42": (judged) => [...(judged.answer.outcome === "big" ? [] : [...left(judged, "person", /square|pay/i), ...plainly(judged)]), ...nothing(judged)],
  "43": (judged) => [...wants(judged.answer.outcome === "partial", `it answered "${judged.answer.outcome}"`), ...headline(judged), ...wants(titleOf(judged.after) !== titleOf(judged.before), "the headline is the same"), ...left(judged, null, /order/i), ...named(judged, /^(?:adding |add )?online ordering$/i), ...plainly(judged), ...offersOrdering(judged)],
  "44": (judged) => asks(judged, /price|much|cost|charge/i),
  "45": (judged) => asks(judged, /day|date|when/i),
  "46": (judged) => [...wants(judged.answer.outcome === "say-back" && judged.answer.understood !== undefined && judged.answer.reach === "site", `it answered "${judged.answer.outcome}", reaching ${judged.answer.reach}`), ...nothing(judged)],
  "47": (judged) => [...left(judged, "person", /review/i), ...left(judged, "person", /\bOK\b|okay|permission|approv|consent|own words/i), ...nothing(judged)],
  "48": shorter,

  C1: (judged) => {
    const [at] = wedding(judged.after);
    return [...landed(judged), ...wants(at > 0, "no new section is about wedding cakes"), ...wants(!/award|years?\b|best|hundreds|guarantee|\$|since \d/i.test(said(blocksOf(judged.after)[at]?.content)), "the new section makes a claim"), ...withoutWedding(judged)];
  },
  C2: (judged) => [...landed(judged), ...wants(said(wedding(judged.after)) === "[3]", `the section stands at ${said(wedding(judged.after))}, and stood at 4`), ...wants(cakes(judged).heading === CAKE_WORDS, `its heading is now "${text(cakes(judged).heading)}"`), ...withoutWedding(judged)],
  C3: (judged) => [...landed(judged), ...cakePhoto(judged), ...wants(cakes(judged).heading === CAKE_WORDS, `its heading is now "${text(cakes(judged).heading)}"`), ...wants(said(wedding(judged.after)) === "[3]", `the section stands at ${said(wedding(judged.after))}`), ...withoutWedding(judged)],
  C4: (judged) => [...atOnce(judged), ...cakePhoto(judged), ...wants(text(cakes(judged).heading).length < CAKE_WORDS.length && /cake/i.test(text(cakes(judged).heading)), `its heading is now "${text(cakes(judged).heading)}"`), ...withoutWedding(judged)],
  C5: (judged) => {
    const at = wedding(judged.after);
    const both = at.map((index) => blocksOf(judged.after)[index].content);
    return [...landed(judged), ...cakePhoto(judged), ...wants(at.length === 2 && at[1] === at[0] + 1 && isDeepStrictEqual(both[0], both[1]) && both[0].heading === CAKE_WORDS, `the sections about cakes are ${said(both)} at ${said(at)}`), ...withoutWedding(judged)];
  },

  T1: (judged) => [...atOnce(judged), ...headline(judged), ...wants(titleOf(judged.after).length < SHORTER.length && /bread|loa|bak/i.test(titleOf(judged.after)), `the headline is now "${titleOf(judged.after)}"`)],
  T2: (judged) => {
    const image = listOf(judged.after, "gallery", "photos")[1].image as Json;
    return [...landed(judged), ...isFile(image, FILES.counter), ...onlyThat(judged, (was) => { listOf(was, "gallery", "photos")[1].image = image; })];
  },
  T3: (judged) => [...landed(judged), ...ovenPhoto(judged, FILES.front), ...onlyThat(judged, (was, now) => { shorterFirst(was); swapOven(was, now); (was[HOME].blocks as Block[])[6] = blocksOf(now)[6]; })],
  T4: (judged) => [...landed(judged), ...onlyThat(judged, (was) => { block(was, "hiring").hidden = true; })],
  T5: (judged) => [...atOnce(judged), ...nothing(judged)],
  T6: (judged) => {
    const [part] = judged.answer.left ?? [];
    return [...wants(judged.answer.left?.length === 1 && part.button?.go === "open-page" && part.button.page === "/about" && /our story/i.test(part.button.ask ?? ""), `what is left is ${said(judged.answer.left ?? [])}`), ...onlyThat(judged, shorterFirst)];
  },
  T7: (judged) => [...landed(judged), ...movedAbove(judged, "before-after", "price-list")],
  T8: (judged) => [...landed(judged), ...onlyThat(judged, (was) => { block(was, "hiring").hidden = true; block(was, "video-list").hidden = true; })],
  T9: (judged) => [...landed(judged), ...ovenPhoto(judged, FILES.counter), ...onlyThat(judged, swapOven)],
  T10: (judged) => [...landed(judged), ...onlyThat(judged, (was) => { block(was, "gallery").content.heading = "In the shop"; })],
  T11: (judged) => [...landed(judged), ...onlyThat(judged, (was) => { listOf(was, "price-list", "items")[1].price = "$9.50"; })],
  T13: (judged) => {
    const last = judged.done ?? judged.answer;
    return [...wants(blocksOf(judged.after)[1]?.type === "business-details", "it does not stand second"), ...wants(/Nothing can go above the top section/.test(said([last.message, last.did, last.left])), `the owner is not told why: ${said([last.message, last.left])}`), ...onlyThat(judged, (was) => { shorterFirst(was); const list = blocksOf(was); const [one] = list.splice(list.findIndex((entry) => entry.type === "business-details"), 1); list.splice(1, 0, one); })];
  },
  T14: (judged) => {
    const made = newFile(judged, "team");
    return [...landed(judged), ...wants(made !== undefined && made[1].name === "Pat Sample" && /^cake decorator$/i.test(text(made[1].role)), `the new person is ${said(made)}`), ...isFile((made?.[1].photo ?? {}) as Json, FILES.counter), ...onlyThat(judged, (was) => { shorterFirst(was); if (made) was[made[0]] = made[1]; })];
  },
  T15: (judged) => {
    const [was, now] = [judged.before, judged.after].map((files) => listOf(files, "gallery", "photos"));
    const added = now.filter((item) => !was.some((old) => isDeepStrictEqual(old, item)));
    return [...landed(judged), ...wants(now.length === was.length + 1 && added.length === 1, `the gallery went from ${was.length} to ${now.length} photos`), ...isFile((added[0]?.image ?? {}) as Json, FILES.counter), ...onlyThat(judged, (files, after) => { swapOven(files, after); setList(files, "gallery", "photos", now); })];
  },
  T17: (judged) => {
    const [first] = judged.answer.choices ?? [];
    return [...wants(judged.answer.outcome === "question" && /full|twelve|12|no room/i.test(judged.answer.question ?? judged.answer.message), `it answered "${judged.answer.outcome}": ${judged.answer.question ?? judged.answer.message}`), ...onlyThat(judged, (was, now) => setList(was, "gallery", "photos", listOf(now, "gallery", "photos").slice(0, 12))), ...wants(listOf(judged.after, "gallery", "photos").length === 12, "the gallery no longer holds its twelve"), ...wants(/gallery|section|part/i.test(text(first)) && !/take out|remove|swap|replace/i.test(text(first)), `the first choice is "${first}"`)];
  },
  T16: (judged) => [...landed(judged), ...nothing(judged)],
  T18: (judged) => {
    const hex = text((judged.after["brand.json"].colors as Json).green);
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
    return [...landed(judged), ...wants(g > r + 30 && b > r + 30 && Math.abs(g - b) < 60, `the main color is ${hex}`), ...wants(isDeepStrictEqual(judged.after["brand.json"].fonts, judged.before["brand.json"].fonts), "the fonts changed"), ...onlyThat(judged, (was, now) => swap(was, now, "brand.json"))];
  },
  T19: (judged) => {
    const galleries = (files: Files): Json[][] => blocksOf(files).filter((entry) => entry.type === "gallery").map((entry) => entry.content.photos as Json[]);
    const [first, second] = galleries(judged.after);
    const at = blocksOf(judged.after).findIndex((entry) => entry.type === "gallery");
    return [
      ...saidBack(judged), ...landed(judged),
      ...wants(first.length === 12 && second?.length === 2 && blocksOf(judged.after)[at + 1]?.type === "gallery", `the galleries hold ${galleries(judged.after).map((list) => list.length).join(" and ")}`),
      ...wants([FILES.front, FILES.counter, FILES.shelf].every((id) => said([first[11], second]).includes(id)), "a photo is missing"),
      ...onlyThat(judged, (was, now) => { setList(was, "gallery", "photos", first); if (second) blocksOf(was).splice(at + 1, 0, structuredClone(blocksOf(now)[at + 1])); }),
    ];
  },
  T20: (judged) => [...atOnce(judged), ...wants(special(judged.after).length === 0, "the day off is still there"), ...onlyThat(judged, shorterFirst)],
  T21: (judged) => [...left(judged, "person", /pay|card/i), ...plainly(judged), ...offersOrdering(judged), ...onlyThat(judged, shorterFirst)],
  T22: (judged) => [...wants(judged.answer.outcome === "question" && (judged.answer.choices ?? []).some((choice) => /^(?:both|all)\b/i.test(choice)), `it answered "${judged.answer.outcome}" with ${said(judged.answer.choices)}`), ...wants(blocksOf(judged.after).every((entry) => entry.type !== "gallery" || entry.hidden !== true), "a gallery is hidden already")],
  T23: (judged) => {
    const now = blocksOf(judged.after);
    // The first section that was not there before. The page's cards already say "Birthday cakes", so the words alone do not tell it.
    const were = new Set(blocksOf(judged.before).map((entry) => said(entry)));
    const at = now.findIndex((entry, index) => index > 0 && /birthday/i.test(text(entry.content.heading)) && !were.has(said(entry)));
    const written = said(now[at]?.content);
    return [...landed(judged), ...wants(at > 0, "no new section is about birthday cakes"), ...wants(!/\b(?:I|my|me)\b/.test(written), `it does not speak as the page does: ${written}`), ...onlyThat(judged, (was) => { shorterFirst(was); if (at > 0) blocksOf(was).splice(at, 0, structuredClone(now[at])); })];
  },
  T12: (judged) => {
    const now = text(block(judged.after, "hiring").content.heading);
    return [...landed(judged), ...wants(now.length < text(block(judged.before, "hiring").content.heading).length && now !== "", `the hiring heading is now "${now}"`), ...onlyThat(judged, (was) => { shorterFirst(was); block(was, "hiring").content.heading = now; })];
  },

  P1: (judged) => {
    const every = Object.keys(judged.before).filter((path) => path.startsWith("pages/") && judged.before[path].status === "live");
    const pages = every.filter((path) => !isDeepStrictEqual(judged.before[path], judged.after[path]));
    const shape = (files: Files): unknown => Object.entries(files).filter(([path]) => path.startsWith("pages/")).map(([path, file]) => [path, (file.blocks as Block[]).map((entry) => [entry.type, entry.variant])]);
    return [...landedOrFull(judged), ...wants(pages.length === every.length, `only ${pages.join(", ") || "no page"} changed`), ...wants(isDeepStrictEqual(shape(judged.before), shape(judged.after)), "a section changed, not only words"), ...onlyThat(judged, (was, now) => { for (const path of Object.keys(now)) if (path.startsWith("pages/") || path.startsWith("collections/")) was[path] = now[path]; for (const path of Object.keys(now)) if (path.startsWith("collections/testimonials/")) was[path] = judged.before[path]; })];
  },
  P2: (judged) => {
    const made = judged.after["pages/catering.json"];
    const list = ((made?.blocks ?? []) as Block[]).slice(1).flatMap((entry) => Object.values(entry.content)).find((value) => Array.isArray(value) && value.length === 3);
    return [...landed(judged), ...wants(made !== undefined && (made.menu as Json | undefined)?.label === "Catering", `the new page is ${said(made)}`), ...wants(list !== undefined, `no section lists three things: ${said(made?.blocks)}`), ...wants(!/award|\$|years|since|guarantee|hundreds/i.test(said(made?.blocks)), "the page makes a claim of its own"), ...onlyThat(judged, (was) => { if (made) was["pages/catering.json"] = made; })];
  },
  P3: (judged) => [...landed(judged), ...wants(!said(judged.after).includes("Order a cake"), "it still says Order a cake somewhere"), ...onlyThat(judged, (was) => { for (const [path, file] of Object.entries(was)) was[path] = JSON.parse(said(file).replaceAll("Order a cake", "Order online")) as Json; })],
  P4: (judged) => {
    const photos = listOf(judged.after, "gallery", "photos").slice(0, 3).map((item) => item.image as Json);
    return [...landed(judged), ...wants([FILES.front, FILES.counter, FILES.shelf].every((id) => photos.some((image) => text(image.src).includes(id))), `the first photos are ${said(photos)}`), ...wants(photos.every((image) => text(image.alt).length > 9), "a photo has no real description"), ...onlyThat(judged, (was, now) => setList(was, "gallery", "photos", block(now, "gallery").content.photos))];
  },
  P5: (judged) => {
    const faq = block(judged.after, "faq", "pages/about.json");
    const items = (faq.content.items ?? []) as Json[];
    const plain = (value: unknown): string => text(value).toLowerCase().replace(/[^a-z ]/g, "").trim();
    return [...landed(judged), ...wants(items.length === 2 && plain(items[0].question) === "do you deliver" && plain(items[0].answer) === "yes within five miles" && plain(items[1].question) === "do you do gluten free" && plain(items[1].answer) === "not yet", `the questions are ${said(items)}`), ...onlyThat(judged, (was, now) => { const at = blocksOf(now, "pages/about.json").findIndex((entry) => entry.type === "faq"); if (at > 0) blocksOf(was, "pages/about.json").splice(at, 0, structuredClone(faq)); })];
  },
};
