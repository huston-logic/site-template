// What the owner reads when something can't be done as asked: why, and what they can do instead. The one home of these words, read by the Worker,
// the editor's script and the demo. Import-free.

/** Refusals that are about the request, not about a limit of the site. */
export const CANT = {
  part: "That part of the page is set by the site's design, so it can't be changed here. Its words and photos can. For anything else, send to a person.",
  list: "That part of the page isn't a list, so nothing can be added to it, moved or taken out. Its words can still be changed. For more, send to a person.",
  page: "That page isn't one of your live pages, so its parts can't be changed. Open a page of your site and change it there.",
  kind: "Your site has no place for one of those yet. Send to a person to have one added.",
  blog: "Your site has no blog page showing, so a post would have nowhere to go. Send to a person to have one added.",
  prices: "That part of the prices is set by the site's design, so it can't be changed here. Send to a person and say what it should be.",
  old: "This page is older than your site. Load it again, then try once more. Your changes are kept.",
  elsewhere: "That was sent from another address than your site's own. Open your site there and try again.",
  tooMuch: "That is too much to save in one go. Make the words shorter, or add fewer photos at a time.",
  back: "I can't take that back on its own from here. Your changes lists everything you changed, with Take back beside each one.",
  noBack: "You have no changes that aren't published, so there is nothing to take back. Tap what you want to change, or say it here.",
  review: "It has been too long since these changes were checked. Close this and press Publish again. Your changes are kept.",
  queue: "GitHub didn't take the change just now, so it was stopped and nothing is live. Publish again in a minute.",
  answer: "Your answer wasn't saved, because the site was busy. Try again in a moment.",
} as const;

/** Every limit an owner can meet, by name: what is done instead and what is offered beside it is its row in limit-rows.ts. */
export type LimitName = "top" | "closing" | "full" | "few" | "design" | "most" | "page" | "buttons" | "publish" | "stays" | "steps";

/** One item and several, in the owner's words: "photo", "photos". */
type Word = { readonly one: string; readonly many: string };
const some = (n: number, word: Word): string => `${n} ${n === 1 ? word.one : word.many}`;
const ORDINAL = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const placeWord = (n: number): string => (n < ORDINAL.length ? ORDINAL[n] : `place ${n}`);

export type HeldDesign = { name: string; min: number; max: number };
/** Of these designs, the one that takes this many with the least room to spare: `all` entries, of which `shown` are not hidden. */
export const designThatHolds = (designs: readonly HeldDesign[], all: number, shown: number): HeldDesign | null =>
  designs.filter((entry) => all <= entry.max && shown >= entry.min).sort((a, b) => a.max - b.max || b.min - a.min)[0] ?? null;

/** A design was changed to make room: said after it is done. */
export const bentLine = (was: { min: number; max: number }, now: { min: number; max: number }, word: Word): string =>
  now.max > was.max ? `That design holds ${some(was.max, word)}, so I changed it to the one that holds ${now.max}.` : `That design needs ${some(was.min, word)}, so I changed it to the one that can show ${now.min === 0 ? "none" : now.min}.`;
/** The same, said before the button is pressed. */
export const willBendLine = (was: { min: number; max: number }, now: { min: number; max: number }, word: Word): string =>
  now.max > was.max ? `This design holds ${some(was.max, word)}. One more changes it to the design that holds ${now.max}.` : `This design needs ${some(was.min, word)}. One fewer changes it to the design that can show ${now.min === 0 ? "none" : now.min}.`;

/** Why the owner's own choice of a design is refused. `has`: how many the section holds, or shows when there are too few. */
export const designLine = (held: { min: number; max: number }, has: number, word: Word): string =>
  has > held.max ? `That design holds ${some(held.max, word)}, and this part has ${has}. Take ${has - held.max === 1 ? "one" : has - held.max} out first, or keep the design it has.` : `That design needs ${some(held.min, word)}, and this part shows ${has}. Add ${held.min - has === 1 ? "one" : held.min - has} first, or keep the design it has.`;

/** A full list, with no design that holds more. What can be done instead stands beside it as buttons. */
export const fullLine = (max: number, word: Word): string => `This part holds ${some(max, word)}, and it is full.`;
/** An item that can't go. `done`: "taken out" or "hidden". */
export const fewLine = (min: number, word: Word, done: "taken out" | "hidden", several = false): string =>
  `This part needs ${min === 1 ? `one ${word.one}` : `at least ${some(min, word)}`}, so ${several ? "these" : "this one"} can't be ${done}. Change ${several ? "them" : "it"} instead, add another first, or hide the whole part.`;

/** A move that went as far as it could. `to`: its place now, counted from 1; `null` when it stood there already. */
export const clampLine = (edge: "top" | "closing", to: number | null): string =>
  edge === "top"
    ? `Nothing can go above the top section, ${to === null ? "and this one is right under it already." : `so I moved it to ${placeWord(to)}.`}`
    : `Nothing can go below the closing section, ${to === null ? "and this one is right above it already." : "so I moved it to just above that."}`;

/** A new part that could not go where it was asked. */
export const PUT_ABOVE_CLOSING = "Nothing can go below the closing section, so I put it just above that.";
export const PUT_UNDER_TOP = "Nothing can go above the top section, so I put it right under it.";
export const PUT_LAST = "This part closes a page, so I put it at the end.";
/** A part a page has once by its place: what to do in place of a copy. */
export const ONE_TOP = "A page has one top section, so this one can't be duplicated. Add another part under it instead.";
export const ONE_CLOSING = "A page has one closing section, so this one can't be duplicated. Add another part above it instead.";
/** A review is somebody's own words about the shop: there is no second one of it. */
export const NO_REVIEW_COPY = "A review is somebody's own words, so it isn't duplicated. Add another review with its own words instead.";

/** A page with the most of one kind of section. `near`: the title of one that says the same kind of thing and still fits. */
export const mostLine = (most: number, title: string, near: string | null): string =>
  `A page takes ${most === 1 ? `one “${title}”, and this page has it` : `${most} of “${title}”, and this page has them`}. ${near === null ? "Put it on a new page instead?" : `“${near}” says the same kind of thing, or put it on a new page.`}`;
/** The same for a part that stands on the page, where no design is named: only the list of parts to add calls them by their titles. */
export const mostHereLine = (most: number): string => `A page takes ${most === 1 ? "one part like this, and this page has it" : `${most} parts like this, and this page has them`}. Add a different part here, or put this one on a new page.`;
/** The most sections a page takes: `MAX_BLOCKS` of src/blocks/schema.ts, for the browser (a test holds the two together). */
export const MAX_SECTIONS = 20;
export const pageFullLine = (max: number): string => `This page has ${max} sections, which is as many as a page takes. Take one out, or start a new page?`;
export const twoButtonsLine = (names: readonly string[]): string => (names.length === 0 ? "This part has two buttons already. Which one should it replace?" : `This part has two buttons already, ${names.map((name) => `“${name}”`).join(" and ")}. Which one should it replace?`);
/** More than one publish carries: `what` is "40 changes" or "changes on 5 pages". */
export const publishLine = (what: string): string => `One publish carries ${what}, and you have that many. Publish what you have, then go on.`;
/** The items of one publish, on an item's own screen: `next` is what the owner was doing, "take out this event". */
export const itemsFullLine = (max: number, next: string): string => `One publish carries changes to ${max} items, and you have that many. Publish what you have, then ${next}.`;
/** An ask for more than one answer holds: what stands above the rest, which waits for a yes. */
export const moreStepsLine = (rest: number): string => `That is a lot for one go, so I did the first part. ${rest === 1 ? "One more thing is" : `${rest} more things are`} left:`;
export const staysLine = (why: string): string => `${why} Its words and photos can still be changed.`;

/** The kinds of section that say much the same thing, nearest first: what to offer when a page has the most of one. */
const NEAR: Readonly<Record<string, readonly string[]>> = {
  gallery: ["before-after", "photo-text"],
  "before-after": ["gallery", "photo-text"],
  "photo-text": ["prose", "gallery"],
  prose: ["photo-text", "highlights"],
  highlights: ["steps", "prose"],
  steps: ["highlights", "faq"],
  faq: ["steps", "prose"],
  offer: ["highlights", "photo-text"],
  "price-list": ["highlights", "prose"],
  "video-grid": ["video-list", "photo-text"],
  "video-list": ["video-grid", "photo-text"],
};
/** The nearest section that says the same kind of thing among those that still fit, by title; null when none does. */
export function nearestTo(type: string, fitting: readonly { type: string; title: string }[]): string | null {
  for (const near of NEAR[type] ?? []) {
    const found = fitting.find((entry) => entry.type === near);
    if (found) return found.title;
  }
  return null;
}
