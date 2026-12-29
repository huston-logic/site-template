// Try-it mode's contract (docs/superpowers/specs/2026-12-10-edit-mode-build-3-design.md): the names, paths and settings the
// build, the static try-it script and the Worker's demo ask route share, and the demo ask route's bodies and answers.
// Import-free at runtime (type imports only), so scripts/finish-build.mjs, the Worker and the tests can all load it.
import type { Spot } from "../../../../src/edit-mode/spots.ts";
import type { AskModel } from "../ask/contract.ts";
import type { BusinessState } from "../../../../src/edit-mode/business-state.ts";
import type { EditableBody } from "../../../../src/edit-mode/doc-fields.ts";
import type { EditableDocField, EditableField } from "../../../../src/edit-mode/fields.ts";
import type { AddField } from "../../../../src/edit-mode/item-forms.ts";
import type { NewItemField } from "../../../../src/edit-mode/new-item.ts";
import type { OwnerNames } from "../../../../src/edit-mode/owner-words.ts";
import type { PageEntry } from "../../../../src/edit-mode/site-view.ts";

/** The address form that turns try-it mode on: any page with `?try-it`. */
export const TRY_IT_PARAM = "try-it";
/** The steps a link can name as `?try-it=<step>` (src/edit-mode/try-it-steps.ts). */
export { TRY_IT_STEPS, type TryItStep } from "../../../../src/edit-mode/try-it-steps.ts";
/** The tab's flag (`sessionStorage`), set by the loader while the visitor is in try-it mode; Exit removes it. */
export const TRY_IT_FLAG = "hl-try";
/** Where finish-build.mjs writes try-it's static files inside ./out (and so their served paths). */
export const TRY_IT_DIR = "_try-it";
export const TRY_IT_SCRIPT_PATH = "/_try-it/editor.js";
/** A page's fields: `/_try-it/pages/<page file name>.json` (home.json is "/", a--b.json is "/a/b"). */
export const TRY_IT_PAGES_PATH = "/_try-it/pages/";
/** The demo ask box's one route (GET for its status, POST for an ask). */
export const TRY_IT_ASK_PATH = "/api/try-it/ask";
/** The Turnstile action the demo ask's widget uses and the Worker checks. */
export const TRY_IT_TURNSTILE_ACTION = "try-it-ask";
/** The Worker secret for the demo ask's AI, separate from the owner ask box's ANTHROPIC_API_KEY (its own spend limit). */
export const TRY_IT_KEY_NAME = "TRY_IT_ANTHROPIC_API_KEY";
/** The demo ask's meter: a Durable Object binding and class (T10). */
export const TRY_IT_METER_BINDING = "TRY_IT_METER";
export const TRY_IT_METER_CLASS = "TryItMeter";

/** `editor.editMode.tryIt.ai` in site.config.ts. */
export interface TryItAiSettings {
  enabled: boolean;
  model: AskModel;
  /** Asks for the whole site per day (1 to 1,000). */
  dailyAsks: number;
  /** Asks per visitor per day (1 to 20, at most dailyAsks). */
  visitorAsks: number;
}

/** `editor.editMode.tryIt` in site.config.ts. */
export interface TryItSettings {
  /** On for the production build. */
  enabled: boolean;
  /** On for Workers Builds branch previews. */
  previews: boolean;
  ai: TryItAiSettings;
}

export const DEFAULT_TRY_IT: TryItSettings = {
  enabled: false,
  previews: false,
  ai: { enabled: false, model: "claude-haiku-5-5", dailyAsks: 50, visitorAsks: 5 },
};

export const TRY_IT_LIMITS = {
  /** Asks per visitor per minute, counted by the meter. */
  perMinute: 2,
  /** visitorAsks may not be set above this. */
  maxVisitorAsks: 20,
  /** The POST body (the ask, the earlier question and the visitor's current words). */
  maxBodyBytes: 32 * 1024,
  /** Edits a POST may carry (one per field at most). */
  maxEdits: 200,
  /** A photo the visitor picks, read only in the browser. */
  maxPhotoBytes: 20_000_000,
} as const;

/** One field in a page file, with its value there: build 1's state answer shape. */
export type TryItField = EditableField & OwnerNames & { value: unknown };
/** One field of a document, which may also be a date (the announcement's last day). */
export type TryItDocField = EditableDocField & OwnerNames & { value: unknown };

/** One block of a page file, for the sections bar (build 4): what it is and why it must stay, if it must. */
export interface TryItLayoutEntry {
  /** The block's index in the page file. */
  index: number;
  type: string;
  variant: string;
  title: string;
  position: string;
  maxPerPage?: number;
  /** Why Remove is not allowed (src/edit-mode/sections.ts, mustKeep), or null. */
  keep: string | null;
  /** True when the page file hides the section (build 10, L3). */
  hidden?: true;
}

/** A list of objects in a block (a FAQ's questions, the steps) the demo may add items to and take items out of (build 6, PR 2): the same limits the Worker keeps. */
export interface TryItList {
  /** The block's index in the page file. */
  block: number;
  /** The list's pointer inside the block's content ("/items"). */
  pointer: string;
  label: string;
  itemLabel: string;
  /** What the owner reads for one item ("Question"). */
  itemWord: string;
  min: number;
  max: number;
  /** How many items the page file holds. */
  live: number;
  /** The indexes of the items the page file hides (build 10, L3). */
  hidden?: number[];
  /** Every item has a photo, so a new one must bring one; and what one item holds: the same as the state answer's list view. */
  needsPhoto: boolean;
  fields: NewItemField[];
  /** The section's row of buttons (build 13): a new one brings its words and where it goes. */
  row?: true;
  /** Beside a row: the section's own button ("/action"), while the page file has it. Once it is taken out, the row takes one more. */
  own?: string;
  /** What each design of the section takes of this list, where they differ, and the design it has (`holds` in src/blocks/schema.ts). */
  designs?: { name: string; min: number; max: number }[];
  design?: string;
}

/** `/_try-it/pages/<file>.json`: a live page's editable blocks (blocks with no editable field are left out), and every block in `layout`. */
export interface TryItPage {
  path: string;
  blocks: { index: number; type: string; fields: TryItField[] }[];
  layout?: TryItLayoutEntry[];
  /** The lists a block holds, only when the page has one. */
  lists?: TryItList[];
  /** The sections a button can go to, and those that take no buttons of their own (build 13). */
  spots?: Spot[];
  noButtons?: { block: number; reason: string }[];
  /** The sections that show a collection, only when the page has one (build 9, T1): the same shape as the state answer's `collections`. */
  collections?: { block: number | string; kind: string; word: string; canAdd: boolean; why?: string; out?: string[]; fields: { name: string; label: string; kind: AddField["kind"]; max: number; optional?: true; help?: string }[] }[];
  /**
   * Only on a page that stands for a site of its own (the sample page, build 12): its documents and its page list, used in place of
   * `/_try-it/docs.json` and `/_try-it/site.json`. The demo keeps such a page's changes under `hl-try-draft:<path>`, apart from the site's.
   */
  docs?: TryItDoc[];
  site?: TryItSite;
}

/** A page's own `site`: the pages of the site it stands for, and what that site can do. */
export interface TryItSite {
  pages: PageEntry[];
  /** `reviews`: this demo site lets an owner add a review. Nothing reads it yet; the reviews switch of build 12's PR 5 is its reader. */
  can?: { reviews?: boolean };
}

/** One document in `/_try-it/docs.json` (a live post or team member, the business details, the announcement): build 1's state answer shape for a document. */
export interface TryItDoc {
  /** `item:<kind>/<slug>` or `settings:business`, `settings:notice`, `settings:voice` or `facts:business` (src/edit-mode/doc-fields.ts). */
  key: string;
  fields: TryItDocField[];
  /** A team member's place in the list (the demo adds a new one after the highest). */
  order?: number;
  /** A video's or an episode's address (build 9, T2): the same shape as the state answer's `link`. */
  link?: { pointer: string; label: string; kind: "video" | "audio"; value: string; max: number };
  /** A post's body (build 12): the same shape as the state answer's `body`. */
  body?: EditableBody & { value: unknown };
  /** On the entry keyed `facts:business` only: the Business screen's facts and voice, published values (build 8). */
  business?: BusinessState;
  /** On the same entry: what the hours screens say about the site, as the state answer's `showsHours`, `google` and `timed` do (build 12, 6.3 to 6.5). */
  site?: { showsHours: boolean; google: string; timed: { auto: boolean } };
}

/** GET /api/try-it/ask while the demo ask is on: 200 with this; otherwise 404. */
export interface TryItAskStatus {
  ok: true;
  /** Asks this visitor has left today. */
  visitorLeft: number;
  visitorAsks: number;
  /** False once the whole site's asks for today are used up. */
  siteLeft: boolean;
  maxAskChars: number;
}

/** One of the visitor's current words: a text field's words, or a photo's description only (never its picture). A day (null when taken out) may be sent and is not read. */
export interface TryItEdit {
  /** The full pointer: /blocks/<n>/content<field>. */
  pointer: string;
  value: string | { alt: string } | null;
}

/** POST /api/try-it/ask: JSON, same origin, at most TRY_IT_LIMITS.maxBodyBytes. */
export interface TryItAskRequest {
  /** The page path (`data-hl-page`). */
  page: string;
  /** The page file's block index the ask is aimed at, or null for the whole page. */
  block: number | null;
  ask: string;
  /** Set when this answers the question the last ask got back: that ask and the question (kept in the tab only). */
  earlier?: { ask: string; question: string } | null;
  /** The tab's last messages, oldest first, at most 6: what was asked (500 characters) and what it was answered (400). */
  turns?: { ask: string; reply: string }[] | null;
  /** The visitor's words where they differ from the page file. */
  edits: TryItEdit[];
  /** The tab's voice settings and business facts (build 8, V4), `aiVoice` and `aiFacts` of the tab's values; refused with 400 when they are anything else. */
  voice?: Record<string, string> | null;
  facts?: Record<string, string | string[]> | null;
  /** The Turnstile token (action TRY_IT_TURNSTILE_ACTION). */
  token: string;
}

/** POST /api/try-it/ask for a suggestion (build 5, P6): `suggest` in place of `block` and `ask`. Same checks, same meter. */
export interface TryItSuggestRequest {
  page: string;
  suggest: { pointer: string; style: "shorter" | "friendlier" | "punchier" | "typos" };
  edits: TryItEdit[];
  voice?: Record<string, string> | null;
  facts?: Record<string, string | string[]> | null;
  token: string;
}

/**
 * done (200): `changes` to apply in the tab. question (200): `question`. cannot (200): `reason`. unusable (200) and
 * refused (200, `problems`): the AI answered, nothing changes. Before the AI (no ask used): bad (400), not-checked (403,
 * Turnstile), too-fast (429), visitor-used-up (429), used-up (429, the site's day). unavailable (502): no answer, the ask
 * was given back.
 */
export type TryItOutcome = "done" | "question" | "cannot" | "unusable" | "refused" | "options" | "bad" | "not-checked" | "too-fast" | "visitor-used-up" | "used-up" | "unavailable";

export interface TryItAskAnswer {
  ok: boolean;
  outcome: TryItOutcome;
  /** Plain words for the visitor, shown as text. */
  message: string;
  /** The counts after this ask, when the meter was reached. */
  status?: { visitorLeft: number; siteLeft: boolean };
  /** done: one per changed field; for a photo field `text` is its new description. */
  changes?: { pointer: string; text: string }[];
  question?: string;
  reason?: string;
  problems?: string[];
  /** options (200), for a suggestion: one to three versions, already within the field's limits. */
  options?: string[];
}
