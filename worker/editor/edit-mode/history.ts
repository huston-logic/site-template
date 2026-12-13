// Edit mode's draft history (build 9, F1): the steps behind Undo and Redo, and the shape of one row in the change list (F2).
// A step is the draft as it was before the change (a snapshot), so no change needs reverse code of its own. Pure: no I/O.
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

/** A step pushed on a stack that keeps at most HISTORY_CAP; the oldest drops. */
export function pushed(stack: readonly HistoryStep[], step: HistoryStep): HistoryStep[] {
  return [...stack, step].slice(-HISTORY_CAP);
}

/** The next label each way (what Undo and Redo would do now), or null. */
export function nextLabels(history: History | undefined): { undo: string | null; redo: string | null } {
  return { undo: history?.undo.at(-1)?.label ?? null, redo: history?.redo.at(-1)?.label ?? null };
}

export const lowerFirst = (text: string): string => (text.length > 1 && text[1] === text[1].toUpperCase() && text[1] !== text[1].toLowerCase() ? text : text.charAt(0).toLowerCase() + text.slice(1));
export const upperFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** A short quote of a value for a label: words cut at 50 characters; "" when there are none. */
export function quote(value: unknown): string {
  if (typeof value !== "string") return "";
  const one = value.replace(/\s+/g, " ").trim();
  return one.length > 50 ? `${one.slice(0, 49).trimEnd()}…` : one;
}

/** One row of the change list, with the request that takes it back (the same routes the rest of Edit mode uses). */
export interface ChangeRow {
  id: string;
  /** What changed, in plain words ("Headline: Fresh bread daily", "Moved Reviews up"). */
  text: string;
  /** Where: a page's name, or "Your business facts". */
  where: string;
  /** The page to open for this row, or null when the row is not on one page (the brand, the business facts). */
  href: string | null;
  /** What to outline on that page: a field's full pointer, or `section:<key>`; null when there is nothing to show. */
  target: string | null;
  /** Take back: the route under /owner/edit and its body; null when this row can only be undone with Undo. */
  back: { route: string; body: Record<string, unknown> } | null;
  at: number;
}
