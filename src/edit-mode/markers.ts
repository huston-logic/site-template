// The one helper blocks use to mark an editable field for Edit mode (design E2). A block spreads `field(pointer)` on the
// element that holds exactly that field's text, or passes it to a primitive (HeroContent, Button, Photo) that does. The
// pointer is relative to the block's `content`, written as RFC 6901: "/heading", "/items/0/title", "/action/label",
// "/image". A build without markers (production with Edit mode off) gets `{}`, so its HTML is unchanged. Client components
// use it too, so it imports only the flag, which next.config.ts picks per build (marker-flag.ts).
import { EDIT_MARKERS } from "@/edit-mode/marker-flag";

export type FieldMark = { "data-hl-f"?: string };

const NONE: FieldMark = Object.freeze({});

export function field(pointer: string): FieldMark {
  return EDIT_MARKERS ? { "data-hl-f": pointer } : NONE;
}

/** Marks for a client component, spread into its props: no `marks` prop at all when the build has no markers (even an undefined prop is written into the page's data). */
export function clientMarks<T>(marks: T): { marks?: T } {
  return EDIT_MARKERS ? { marks } : {};
}

/** On a label's text span: which arrow character the page draws after it, so the editor edits the words only. */
export function arrowMark(char: string): { "data-hl-arrow"?: string } {
  return EDIT_MARKERS ? { "data-hl-arrow": char } : {};
}

/**
 * The wrapper attributes: the page path on the renderer's root, the block's index in the page file on each block. `own` says the page stands
 * for a made-up site of its own: its business details, announcement and items are that site's, so the owner's editor leaves them alone.
 * For such a page on a live site. The sample page at /blocks/sample has no need of it: a production build leaves that page out.
 */
export function pageMark(path: string, own = false): { "data-hl-page"?: string; "data-hl-own"?: string } {
  return EDIT_MARKERS ? { "data-hl-page": path, ...(own ? { "data-hl-own": "" } : {}) } : {};
}

/** On a block with hidden list entries: which entries of which list the page file holds that this build leaves out (JSON, `hiddenLists`), so the editor maps a shown place back to its place in the file. */
export function hidMark(lists: readonly unknown[]): { "data-hl-hid"?: string } {
  return EDIT_MARKERS && lists.length > 0 ? { "data-hl-hid": JSON.stringify(lists) } : {};
}

/**
 * The stand-in of a section the page leaves out, in a build that carries marks: nothing for visitors to see, a place for the editor's
 * "Hidden" bar. `ended` is the last day (YYYY-MM-DD) of a section that is out only because that day has passed; its stand-in is
 * `hidden`, because the editor gives a stand-in its section's padding, a blank gap while an ended section has no bar.
 */
export function goneMark(index: number, name: string, ended?: string): { "data-hl-b"?: string; "data-hl-gone"?: string; "data-hl-ended"?: string; hidden?: true } {
  return EDIT_MARKERS ? { "data-hl-b": String(index), "data-hl-gone": name, ...(ended === undefined ? {} : { "data-hl-ended": ended, hidden: true as const }) } : {};
}

export function blockMark(index: number | undefined): { "data-hl-b"?: string } {
  return EDIT_MARKERS && index !== undefined ? { "data-hl-b": String(index) } : {};
}

/** On the element that holds a document's fields (a post's page, a team card, the business details): its key, `item:<kind>/<slug>` or `settings:business`. Fields inside use `field(pointer)` relative to that document. */
export function docMark(key: string): { "data-hl-doc"?: string } {
  return EDIT_MARKERS ? { "data-hl-doc": key } : {};
}

/** On the logo's home link: its accessible name with "{name}" where the logo's description or the business name goes, so the editor labels a draft logo the way the site does. */
export function logoMark(labelPattern: string): { "data-hl-logo"?: string } {
  return EDIT_MARKERS ? { "data-hl-logo": labelPattern } : {};
}

/** On a hidden copy of how a card's top looks with no photo, beside a card that has one: the editor draws a new post without a photo from it. Null in a build without markers. */
export function bareMark(): { "data-hl-bare": string; hidden: true } | null {
  return EDIT_MARKERS ? { "data-hl-bare": "", hidden: true } : null;
}

export type LookMark = { "data-hl-look"?: string; "data-hl-look-set"?: string };

/** On a button's link: which look it has now ("button" or "link"), so the editor can tell and swap it. Nothing in a build without markers. */
export function lookMark(look: string, explicit = false): LookMark {
  return EDIT_MARKERS ? { "data-hl-look": look, ...(explicit ? { "data-hl-look-set": "" } : {}) } : {};
}
