// Days the business is closed or keeps different hours (build 12, 6.1): `specialHours` in business.json. The one home of the rules, the
// words and the search data, shared by the content check, the build, the Worker and the demo. It imports only the business facts, and its
// own names start with "special", so scripts/brand-judge.mjs can put both files in one function scope. Dates are YYYY-MM-DD in the
// site's time zone and a last day is inclusive, so comparing them as text works.
import { clockWords } from "./business-facts.ts";

export type SpecialHours = { from: string; to: string; label?: string } & ({ closed: true } | { opens: string; closes: string });

export const SPECIAL_HOURS_MAX = 30;
export const SPECIAL_LABEL_MAX = 40;
/** How far ahead a last day may be. The owner is told "a year". */
export const SPECIAL_DAYS_AHEAD = 400;

const SPECIAL_KEYS = ["from", "to", "label", "closed", "opens", "closes"];
const SPECIAL_TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const SPECIAL_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SPECIAL_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const specialRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** A real calendar date written YYYY-MM-DD. */
export function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** The date `days` after `date` (before it when negative). */
export function dayAfter(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** "Thursday" for a date. */
export const weekdayName = (date: string): string => SPECIAL_WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? "";

/** "December 26"; with `today`, the year too when it is not this year's. */
export function shortDate(date: string, today?: string): string {
  const words = `${SPECIAL_MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8))}`;
  return today !== undefined && today.slice(0, 4) !== date.slice(0, 4) ? `${words}, ${date.slice(0, 4)}` : words;
}

/** "Thursday, November 26", or "Thursday, December 24 to Saturday, December 26" for more than one day. */
export function formatDates(from: string, to: string, today?: string): string {
  const day = (date: string): string => `${weekdayName(date)}, ${shortDate(date, today)}`;
  return from === to ? day(from) : `${day(from)} to ${day(to)}`;
}

/** One entry as the visitor reads it, in the words of the weekly hours. The year shows only with `today`, when it is not this year's. */
export function formatSpecialHours(entry: SpecialHours, today?: string): { days: string; time: string } {
  return { days: formatDates(entry.from, entry.to, today), time: "closed" in entry ? "closed" : `${clockWords(entry.opens)} to ${clockWords(entry.closes)}` };
}

/** Why one entry is not one, whatever the date is today; null when it is fine. */
function specialEntryProblem(entry: unknown): string | null {
  if (!specialRecord(entry)) return "Each entry needs a day, and closed or an opening and a closing time.";
  for (const key of Object.keys(entry)) if (!SPECIAL_KEYS.includes(key)) return `"${key.slice(0, 30)}" is not part of a day off or different hours.`;
  const { from, to, label, closed, opens, closes } = entry;
  if (!isDay(from) || !isDay(to)) return "Pick a real day.";
  if (to < from) return "The last day is before the first day. Pick a later last day.";
  if (label !== undefined && (typeof label !== "string" || label.trim() === "" || label.trim().length > SPECIAL_LABEL_MAX || /[<>\r\n]|\[\[/.test(label))) {
    return `The name for these days takes up to ${SPECIAL_LABEL_MAX} letters, in plain words.`;
  }
  const day = weekdayName(from);
  if (closed === true && opens === undefined && closes === undefined) return null;
  if (closed !== undefined || opens === undefined || closes === undefined) return `${day} must be closed, or have an opening and a closing time.`;
  if (typeof opens !== "string" || typeof closes !== "string" || !SPECIAL_TIME_RE.test(opens) || !SPECIAL_TIME_RE.test(closes)) return `${day} needs real times, like 09:00 and 17:00.`;
  return closes <= opens ? `${day} closes at or before it opens. Pick a later closing time.` : null;
}

function specialListProblems(list: unknown, today: string | null): string[] {
  if (!Array.isArray(list)) return ["The days off and different hours must be a list."];
  const found = new Set<string>();
  const good: SpecialHours[] = [];
  for (const entry of list) {
    const problem = specialEntryProblem(entry);
    if (problem !== null) found.add(problem);
    // An entry that has ended is ignored everywhere, and dropped at the next save.
    else if (today === null || (entry as SpecialHours).to >= today) good.push(entry as SpecialHours);
  }
  if (good.length > SPECIAL_HOURS_MAX) found.add(`You can have at most ${SPECIAL_HOURS_MAX} days off or different hours at a time. Remove one first.`);
  if (today !== null && good.some((entry) => entry.to > dayAfter(today, SPECIAL_DAYS_AHEAD))) found.add("Pick a day no more than a year ahead.");
  good.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  let last = "";
  for (const entry of good) {
    if (entry.from <= last) found.add(`You already have different hours for ${shortDate(entry.from, today ?? undefined)}. Change that one.`);
    if (entry.to > last) last = entry.to;
  }
  return [...found];
}

/** Why this list cannot be saved on `today`, in words for the owner; empty when it can. */
export function specialHoursProblems(list: unknown, today: string): string[] {
  return specialListProblems(list, today);
}

/** The file's own check, which knows no date: a file that was fine when it was saved stays fine, on any clock and in any time zone. */
export function specialHoursShapeProblems(list: unknown): string[] {
  return specialListProblems(list, null);
}

/** One entry with only its own keys, in one order, its name trimmed. */
function specialClean(entry: SpecialHours): SpecialHours {
  const base = { from: entry.from, to: entry.to, ...(entry.label === undefined ? {} : { label: entry.label.trim() }) };
  return "closed" in entry ? { ...base, closed: true } : { ...base, opens: entry.opens, closes: entry.closes };
}

/** The entries that have not ended on `today`, soonest first; anything that is not an entry is left out. */
export function currentSpecialHours(list: unknown, today: string): SpecialHours[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((entry): entry is SpecialHours => specialEntryProblem(entry) === null && (entry as SpecialHours).to >= today)
    .map(specialClean)
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
}

/** The list with `entry` in it: ended entries dropped, an entry for the same days replaced, soonest first. */
export function withSpecialHours(list: unknown, entry: SpecialHours, today: string): SpecialHours[] {
  const rest = currentSpecialHours(list, today).filter((old) => !(old.from === entry.from && old.to === entry.to));
  return [...rest, specialClean(entry)].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
}

export type SpecialOpeningHours = { "@type": "OpeningHoursSpecification"; validFrom: string; validThrough: string; opens: string; closes: string };

/** `specialOpeningHoursSpecification` for the search data: 00:00 to 00:00 means closed, as Google's guide for local businesses says. */
export function specialHoursLd(list: unknown, today: string): SpecialOpeningHours[] {
  return currentSpecialHours(list, today).map((entry) => ({
    "@type": "OpeningHoursSpecification",
    validFrom: entry.from,
    validThrough: entry.to,
    opens: "closed" in entry ? "00:00" : entry.opens,
    closes: "closed" in entry ? "00:00" : entry.closes,
  }));
}

/** "closed Thursday, November 26" or "open Thursday, December 31, 9 am to 1 pm": the name of one closure, for Undo and "Done". */
export function closureName(entry: SpecialHours, today: string): string {
  const { days, time } = formatSpecialHours(entry, today);
  return "closed" in entry ? `closed ${days}` : `open ${days}, ${time}`;
}

/** The announcement a closure makes when the owner writes none: "Closed Thursday, November 26." */
export function closureNotice(entry: SpecialHours, today: string): string {
  const name = closureName(entry, today);
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}.`;
}

/** One announcement for several closures, in the order of their days: each by its own words, by its dates alone when those are too long, and at last by the first and the last day. */
export function closuresNotice(entries: readonly SpecialHours[], today: string, max: number): string {
  const sorted = [...entries].sort((a, b) => a.from.localeCompare(b.from));
  const dates = (entry: SpecialHours): string => (entry.from === entry.to ? shortDate(entry.from, today) : `${shortDate(entry.from, today)} to ${shortDate(entry.to, today)}`);
  const long = sorted.map((entry) => closureNotice(entry, today)).join(" ");
  const short = sorted.map((entry) => ("closed" in entry ? `Closed ${dates(entry)}.` : `Open ${dates(entry)}, ${formatSpecialHours(entry).time}.`)).join(" ");
  const last = sorted.reduce((day, entry) => (entry.to > day ? entry.to : day), "");
  return long.length <= max ? long : short.length <= max ? short : `Different hours on some days from ${formatDates(sorted[0].from, last, today)}.`;
}

/** The list with the regular hours back on the days from `from` to `to`: an entry that is longer keeps its days before and after. */
export const withRegularDays = (list: readonly SpecialHours[], from: string, to: string, today: string): SpecialHours[] =>
  currentSpecialHours(
    list.flatMap((entry) => (entry.to < from || entry.from > to ? [entry] : [...(entry.from < from ? [{ ...entry, to: dayAfter(from, -1) }] : []), ...(entry.to > to ? [{ ...entry, from: dayAfter(to, 1) }] : [])])),
    today,
  );

/** An entry's own name after its words, where the owner approves it; no page shows it. */
export const specialName = (entry: SpecialHours): string => (entry.label === undefined || entry.label.trim() === "" ? "" : ` (${entry.label.trim()})`);

/** What changed between two lists, one line each, as the change list says it. */
export function specialHoursChanges(before: unknown, after: unknown, today: string): string[] {
  const was = currentSpecialHours(before, today);
  const now = currentSpecialHours(after, today);
  const same = (a: SpecialHours, b: SpecialHours): boolean => a.from === b.from && a.to === b.to;
  const added = now.filter((entry) => !was.some((old) => JSON.stringify(old) === JSON.stringify(entry)));
  const gone = was.filter((entry) => !now.some((next) => same(entry, next)));
  return [
    ...added.map((entry) => {
      const { days, time } = formatSpecialHours(entry, today);
      return `${"closed" in entry ? `Closed ${days}` : `Different hours ${days}: ${time}`}${specialName(entry)}`;
    }),
    ...gone.map((entry) => `Took off the different hours for ${formatDates(entry.from, entry.to, today)}`),
  ];
}
