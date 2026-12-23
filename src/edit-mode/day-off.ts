// What an owner did in one step reads as one change (Edit mode build 12, PR 4): a day off, the announcement that says so and its last
// day are up to three edits in the draft, and one row, one count and one Take back for the owner. Also the offer after closed words.
// Import-free apart from the hours' own rules, so the Worker, the editor and the demo share it (HLDayOff, scripts/shared-rules.mjs).
import { closedInWords } from "../settings/closure-sentence.ts";
import { WEEKDAYS } from "../settings/business-facts.ts";
import { currentSpecialHours, dayAfter, formatDates, shortDate, type SpecialHours } from "../settings/special-hours.ts";

/** What these rules read of a draft edit. */
export type TogetherEdit = {
  page: string;
  pointer: string;
  value: unknown;
  before: unknown;
  label: string;
  /** On the last day: it came in with the words. `own` is the last day the owner had set alone before that. */
  withWords?: { own: { value: unknown } | null };
  /** On the words and the last day: they came in with the day off. */
  withHours?: true;
};

type Named = { page: string; pointer: string };
export const isAnnouncementWords = (edit: Named): boolean => edit.page === "settings:notice" && edit.pointer === "/text";
export const isAnnouncementDay = (edit: Named): boolean => edit.page === "settings:notice" && edit.pointer === "/endsOn";
export const isDaysOff = (edit: Named): boolean => edit.page === "settings:business" && edit.pointer === "/specialHours";

/** The edits that are parts of another one, each with the edit whose row they stand under. */
export function partsOf<E extends TogetherEdit>(edits: readonly E[]): Map<E, E> {
  const out = new Map<E, E>();
  const hours = edits.find(isDaysOff);
  const words = edits.find(isAnnouncementWords);
  const day = edits.find(isAnnouncementDay);
  if (words && hours && words.withHours) out.set(words, hours);
  if (day) {
    const under = hours && day.withHours ? hours : words && day.withWords ? (out.get(words) ?? words) : undefined;
    if (under) out.set(day, under);
  }
  return out;
}

/** A part as the plain line under its row. */
export function partLine(edit: TogetherEdit, today: string): string {
  if (isAnnouncementWords(edit)) return "Also says so at the top of the site";
  return typeof edit.value === "string" ? `Shows until ${shortDate(edit.value, today)}` : "No last day";
}

/** The day off was saved again on its own: what came in with it before is now a change of its own. */
export function onItsOwn<E extends TogetherEdit>(edits: readonly E[]): E[] {
  return edits.map((edit) => {
    if (edit.withHours === undefined) return edit;
    const alone = { ...edit };
    delete alone.withHours;
    return alone;
  });
}

/** The edits left when the one at `page` and `pointer` is taken back, its parts with it. A last day the owner had set alone comes back; with no announcement before, no last day stays. */
export function takenBack<E extends TogetherEdit>(edits: readonly E[], page: string, pointer: string): E[] {
  const target = { page, pointer };
  const words = edits.find(isAnnouncementWords);
  const wordsGo = words !== undefined && (isAnnouncementWords(target) || (isDaysOff(target) && words.withHours === true));
  const own = (edit: E): E[] => {
    if (edit.withWords === undefined || edit.withWords.own === null) return [];
    const back = { ...edit, value: edit.withWords.own.value };
    delete back.withWords;
    delete back.withHours;
    return [back];
  };
  return edits.flatMap((edit) => {
    if (edit.page === page && edit.pointer === pointer) return [];
    if (wordsGo && edit === words) return [];
    if (!isAnnouncementDay(edit)) return [edit];
    if (wordsGo) return words.before === "" ? [] : edit.withWords === undefined ? [edit] : own(edit);
    return isDaysOff(target) && edit.withHours ? own(edit) : [edit];
  });
}

/** What to say once a day off, or a run of days, is in the hours. */
export const closedDone = (from: string, to: string, today: string): string => `${formatDates(from, to, today)} now ${from === to ? "shows" : "show"} as closed in your hours.`;

/** What to ask after an announcement that says the business is closed, and what to say once that is done; or null: the days are off already, or no page shows hours. */
export function closedOffer(words: string, facts: { hours: Record<string, unknown> | null; specialHours: unknown }, today: string): { entry: SpecialHours; question: string; done: string } | null {
  const entry = closedInWords(words, today);
  if (entry === null || facts.hours === null) return null;
  const { from, to } = entry;
  if (currentSpecialHours(facts.specialHours, today).some((known) => known.from <= to && known.to >= from)) return null;
  let open = false;
  for (let day = from; day <= to; day = dayAfter(day, 1)) if (facts.hours[WEEKDAYS[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7]] !== "closed") open = true;
  if (!open) return null;
  const days = formatDates(from, to, today);
  return { entry, question: `Show ${days} as closed in your hours too?`, done: closedDone(from, to, today) };
}
