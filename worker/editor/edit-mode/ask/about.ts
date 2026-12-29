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

/** What the draft keeps of the newest ask whose change it holds, saved in the same write as the change: when its answer was lost, it is told from this. */
export interface AskMark {
  /** The message's own id, made by the browser. */
  id: string;
  /** The line that said what changed. */
  said: string;
  did: LandedStep[];
}

/** What the draft knows of the asks that changed it. */
export interface AskMarks {
  /** Kept until another ask changes the draft, or it is discarded. Undo and publishing leave it. `step` is the stamp of its step of history. */
  last: (AskMark & { step: string; count: number }) | null;
  /** The stamps of the steps Undo can still take, oldest first. */
  steps: string[];
  /** When the draft was last published, as the stamps are written: publishing clears the steps, so an older one was not taken back. */
  published: string | null;
}
