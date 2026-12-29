// What an ask changed or spoke of, named by what stays the same from one ask to the next (design 2026-12-29, section 2). The ids the AI is
// given are numbered anew on every request, so a conversation never keeps one: it keeps these, and they are turned into that request's ids.

/** What stood there when it was written down, to tell a moved section from another one: its type and its first words. */
export interface Was {
  type: string;
  says: string;
}

export type About =
  /** A page of the site, by its path. */
  | { kind: "page"; page: string }
  /** A section: `key` is its index in the page's file, or `@id` for one that is not published yet. */
  | { kind: "section"; page: string; key: string; was: Was }
  /** Words, a photo or a button of a section or of the page itself: a field pointer, as a draft edit names it. */
  | { kind: "field"; page: string; pointer: string; was: Was }
  /** One entry of a section's list; `item` is its index in the page's file, or `@id`. */
  | { kind: "item"; page: string; key: string; list: string; item: string; was: Was }
  /** A document: `item:<kind>/<slug>` or `settings:<name>`. */
  | { kind: "doc"; doc: string }
  /** One of the owner's files. */
  | { kind: "file"; upload: string };

/** One step of an ask that landed: what is said of it, with the words before and after where it changed words, and what it touched. */
export interface LandedStep {
  line: string;
  about: About[];
}
