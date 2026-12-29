// Edit mode's draft history (build 9, F1): the steps behind Undo and Redo, and the shape of one row in the change list (F2).
// A step is the draft as it was before the change (a snapshot), so no change needs reverse code of its own. Pure: no I/O.
import { plainText } from "../../../src/lib/marks.ts";
import { isObject } from "../json.ts";

export const HISTORY_CAP = 40;
const LABEL_MAX = 120;

export interface HistoryStep {
  /** The step in plain words ("headline on Home"); the buttons say "Undo: <label>" and "Redo: <label>". */
  label: string;
  /** The page or document the step changed (a path or a document key). */
  page: string;
  at: string;
  /** The draft as it was before the step, as stored JSON (drafts.ts reads it with its own draft parser). Never holds a history. */
  snapshot: Record<string, unknown>;
}

export interface History {
  undo: HistoryStep[];
  redo: HistoryStep[];
}

function parseStep(value: unknown): HistoryStep | null {
  if (!isObject(value) || typeof value.label !== "string" || typeof value.page !== "string" || typeof value.at !== "string" || !isObject(value.snapshot)) return null;
  return { label: value.label.slice(0, LABEL_MAX), page: value.page, at: value.at, snapshot: value.snapshot };
}

export function parseHistory(value: unknown): History | undefined {
  if (!isObject(value) || !Array.isArray(value.undo) || !Array.isArray(value.redo)) return undefined;
  const undo = value.undo.map(parseStep).filter((step): step is HistoryStep => step !== null).slice(-HISTORY_CAP);
  const redo = value.redo.map(parseStep).filter((step): step is HistoryStep => step !== null).slice(-HISTORY_CAP);
  return undo.length === 0 && redo.length === 0 ? undefined : { undo, redo };
}

/** When each change row was last made or changed (milliseconds), so the list can put the newest first. */
export function parseStamps(value: unknown): Record<string, number> {
  const out: Record<string, number> = Object.create(null);
  if (!isObject(value)) return out;
  for (const [key, at] of Object.entries(value)) if (typeof at === "number" && Number.isFinite(at) && key.length <= 300) out[key] = at;
  return out;
}

export const emptyHistory = (): History => ({ undo: [], redo: [] });

/** The most the stored history may weigh (JSON characters); the oldest steps drop first. */
export const HISTORY_MAX_BYTES = 1_000_000;

/** Drops the oldest steps (undo side first) while the stored history is over the size limit. */
export function trimmedHistory(history: History, limit = HISTORY_MAX_BYTES): History {
  const out: History = { undo: [...history.undo], redo: [...history.redo] };
  while (JSON.stringify(out).length > limit && (out.undo.length > 0 || out.redo.length > 0)) {
    if (out.undo.length > 0) out.undo.shift();
    else out.redo.shift();
  }
  return out;
}

/** The stamp of the newest step that gave way for room, when `kept` is what is left of `all`; undefined when every one was kept. */
export const gaveWay = (all: readonly HistoryStep[], kept: readonly HistoryStep[]): string | undefined => all.at(-kept.length - 1)?.at;

/** What the draft keeps of its history, so a state read never parses the steps: the words and the stamp of the newest step each way. */
export interface HistoryTop {
  undo?: { label: string; at: string };
  redo?: { label: string; at: string };
}

export function topOf(history: History | undefined): HistoryTop | undefined {
  const undo = history?.undo.at(-1);
  const redo = history?.redo.at(-1);
  if (!undo && !redo) return undefined;
  return { ...(undo ? { undo: { label: undo.label, at: undo.at } } : {}), ...(redo ? { redo: { label: redo.label, at: redo.at } } : {}) };
}

function parseTopStep(value: unknown): { label: string; at: string } | undefined {
  return isObject(value) && typeof value.label === "string" && typeof value.at === "string" ? { label: value.label.slice(0, LABEL_MAX), at: value.at } : undefined;
}

export function parseTop(value: unknown): HistoryTop | undefined {
  if (!isObject(value)) return undefined;
  const undo = parseTopStep(value.undo);
  const redo = parseTopStep(value.redo);
  return undo || redo ? { ...(undo ? { undo } : {}), ...(redo ? { redo } : {}) } : undefined;
}

/** The next label each way (what Undo and Redo would do now), or null. */
export interface HistoryLabels {
  undo: string | null;
  redo: string | null;
  /** The stamp of the step each button would take; the browser sends it back as `expect`, so a button never takes a step it has not shown. */
  undoAt: string | null;
  redoAt: string | null;
}

export function nextLabels(top: HistoryTop | undefined): HistoryLabels {
  return { undo: top?.undo?.label ?? null, redo: top?.redo?.label ?? null, undoAt: top?.undo?.at ?? null, redoAt: top?.redo?.at ?? null };
}

export const lowerFirst = (text: string): string => (text.length > 1 && text[1] === text[1].toUpperCase() && text[1] !== text[1].toLowerCase() ? text : text.charAt(0).toLowerCase() + text.slice(1));
export const upperFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** A short quote of a value for a label: the words a visitor reads, without their marks, cut at 50 characters; "" when there are none. */
export function quote(value: unknown): string {
  if (typeof value !== "string") return "";
  const one = plainText(value).replace(/\s+/g, " ").trim();
  return one.length > 50 ? `${one.slice(0, 49).trimEnd()}…` : one;
}

/** One row of the change list, with the request that takes it back (the same routes the rest of Edit mode uses). */
export interface ChangeRow {
  id: string;
  /** What changed, in plain words ("Headline: Fresh bread daily", "Moved Reviews up"). */
  text: string;
  /** Where: a page's name, or "Your business details". */
  where: string;
  /** The page to open for this row, "/" for what stands on every page, or null when no page shows it. */
  href: string | null;
  /** What to outline when the thing itself is not marked on that page (src/edit-mode/shows-where.ts). */
  near?: string;
  /** What to outline on that page: a field's full pointer, or `section:<key>`; null when there is nothing to show. */
  target: string | null;
  /** Take back: the route under /owner/edit and its body; null when this row can only be undone with Undo. */
  back: { route: string; body: Record<string, unknown> } | null;
  at: number;
  /** The words that were there, cut at 120 letters; only for a row whose words changed. */
  was?: string;
  /** One line under the row: what happens after a thing's last day, or that no page shows it. */
  note?: string;
  /** What else was saved in the same step, one plain line each ("Shows until December 25"); Take back takes it all. */
  parts?: string[];
}

const WAS_MAX = 120;

/** The old words, as a visitor read them, of a change from `before` to `value`: a text's, or a photo's description when only that changed. Undefined when no words changed. */
export function wasWords(before: unknown, value: unknown): string | undefined {
  const photo = isObject(before) && isObject(value) && before.src === value.src;
  const [old, now] = photo ? [before.alt, value.alt] : [before, value];
  if (typeof old !== "string" || old === now) return undefined;
  const one = plainText(old).replace(/\s+/g, " ").trim();
  if (one === "") return undefined;
  return one.length > WAS_MAX ? `${one.slice(0, WAS_MAX - 1).trimEnd()}\u2026` : one;
}
