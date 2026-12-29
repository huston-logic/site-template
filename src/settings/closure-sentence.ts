// A closure in one plain sentence, read with no AI and no credit (build 12, 6.3): "closed Friday", "we're closed December 24 to 26",
// "open Friday 10 to 2". Only a sentence that is wholly understood counts; anything else is null and goes on as an ordinary ask, so
// nothing is ever guessed from half a sentence. It imports only the special hours' rules, and its own names start with "closure", so it
// can share one function scope with them (scripts/brand-judge.mjs).
import { dayAfter, formatDates, isDay, shortDate, type SpecialHours } from "./special-hours.ts";

/** Days that are read two ways: the question, and the entry each answer stands for. */
export type ClosureChoice = { words: string; entry: SpecialHours };
export type ParsedClosure = { entry: SpecialHours } | { ask: string } | { which: string; choices: ClosureChoice[] } | null;

const CLOSURE_GONE = { ask: "That date doesn't exist." };
/** A longer range is more likely misread than meant. */
const CLOSURE_LONGEST = 60;
/** A weekday and its date together ("Friday, December 25"): read only when the two agree. */
const CLOSURE_YEAR = "(?: 20\\d\\d)?";
const CLOSURE_DATED = `[a-z]{3,9} \\d{1,2}(?:st|nd|rd|th)?${CLOSURE_YEAR}|\\d{1,2}/\\d{1,2}(?:/(?:20)?\\d\\d)?`;
const CLOSURE_NAMED = "(?:(?:this|next) )?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)";
const CLOSURE_DAY = `${CLOSURE_NAMED} (?:${CLOSURE_DATED})|today|tomorrow|${CLOSURE_NAMED}|${CLOSURE_DATED}`;
const CLOSURE_DAYS = `(${CLOSURE_DAY})(?: (to|through|thru|and|-) (${CLOSURE_DAY}|\\d{1,2}(?:st|nd|rd|th)?${CLOSURE_YEAR}))?`;
const CLOSURE_TIME = "(\\d{1,2})(?::(\\d{2}))? ?(am|pm)?";
const CLOSURE_CLOSED_RE = new RegExp(`^closed (?:on )?${CLOSURE_DAYS}$`);
const CLOSURE_OPEN_RE = new RegExp(`^open (?:on )?${CLOSURE_DAYS} (?:from )?${CLOSURE_TIME} (?:to|-) ${CLOSURE_TIME}$`);
const CLOSURE_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const CLOSURE_MONTH_RE = /^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)$/;
const CLOSURE_WEEK = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
/** "for <words>" is a reason and is left out, unless its words say how long, how often or what part of the day. "for the holiday" and "for the holidays" at the end are always one. */
const CLOSURE_NOT_A_REASON = /\d|\b(?:day|days|week|weeks|weekend|month|months|year|hour|hours|minutes|rest|now|good|ever|always|two|three|four|five|lunch|dinner|breakfast|morning|afternoon|evening|night|half|part|and|but|until|then|early|earlier|late|later|before|after|close|closing|open|opening|season|winter|spring|summer|autumn|fall|holidays)\b/;

/** One day as it was written: a real date, a month and day whose year is still to be worked out (and to agree with the one that was written), or null when it is not a day. */
type ClosureDay = { date: string } | { month: number; day: number; year?: number; weekday?: number } | null;

function closureDay(words: string, today: string): ClosureDay {
  const text = words.replace(/^(?:this|next) /, "");
  const both = new RegExp(`^(${CLOSURE_WEEK.join("|")})[a-z]* (.+)$`).exec(text);
  if (both) {
    const found = closureDay(both[2], today);
    return found === null || "date" in found ? null : { ...found, weekday: CLOSURE_WEEK.indexOf(both[1]) };
  }
  if (text === "today") return { date: today };
  if (text === "tomorrow") return { date: dayAfter(today, 1) };
  const inYear = (year: string | undefined): { year?: number } => (year === undefined ? {} : { year: Number(year) % 100 + 2000 });
  const slash = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(text);
  if (slash) return { month: Number(slash[1]), day: Number(slash[2]), ...inYear(slash[3]) };
  const named = /^([a-z]+) (\d{1,2})(?:st|nd|rd|th)?(?: (\d{4}))?$/.exec(text);
  if (named) return CLOSURE_MONTH_RE.test(named[1]) ? { month: CLOSURE_MONTHS.indexOf(named[1].slice(0, 3)) + 1, day: Number(named[2]), ...inYear(named[3]) } : null;
  const weekday = CLOSURE_WEEK.indexOf(text.slice(0, 3));
  if (weekday < 0) return null;
  const now = new Date(`${today}T00:00:00Z`).getUTCDay();
  return { date: dayAfter(today, (weekday - now + 7) % 7) };
}

const closureDate = (year: number, month: number, day: number): string => `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/** The day's next date on or after `from`: this year's, else next year's; null when neither is on the calendar. */
function closureNext(found: { date: string } | { month: number; day: number }, from: string): string | null {
  if ("date" in found) return found.date;
  const year = Number(from.slice(0, 4));
  const here = closureDate(year, found.month, found.day);
  if (isDay(here) && here >= from) return here;
  const next = closureDate(year + 1, found.month, found.day);
  return isDay(next) ? next : null;
}

/** The first and last day a sentence names; null when it is not one run of days. */
function closureRange(first: string, join: string | undefined, second: string | undefined, today: string): { from: string; to: string } | { ask: string } | null {
  const start = closureDay(first, today);
  if (start === null) return null;
  // What was written beside the month and day has to fit the date it is read as.
  const agrees = (found: { weekday?: number; year?: number } | { date: string }, date: string): boolean =>
    "date" in found || ((found.weekday === undefined || new Date(`${date}T00:00:00Z`).getUTCDay() === found.weekday) && (found.year === undefined || Number(date.slice(0, 4)) === found.year));
  let from = closureNext(start, today);
  if (from === null) return CLOSURE_GONE;
  if (join === undefined || second === undefined) return agrees(start, from) ? { from, to: from } : null;
  const bare = /^(\d{1,2})(?:st|nd|rd|th)?(?: (\d{4}))?$/.exec(second);
  if (bare && "date" in start) return null;
  const end = bare && !("date" in start) ? { month: start.month, day: Number(bare[1]), ...(bare[2] === undefined ? {} : { year: Number(bare[2]) }) } : closureDay(second, today);
  if (end === null) return null;
  // "Monday to Friday" may be every week, so a run of weekdays is read only as two days that follow each other.
  if (join !== "and" && ("date" in start) !== ("date" in end)) return null;
  if (join !== "and" && "date" in start && !/^(?:today|tomorrow)$/.test(first)) return null;
  if (!("date" in start) && !("date" in end)) {
    // A run that is under way: its first day has passed this year and its last has not.
    const year = Number(today.slice(0, 4));
    // Across New Year ("December 30 to January 2") it ends the year after it began, so today may be on either side of the 1st.
    const wraps = end.month < start.month || (end.month === start.month && end.day < start.day);
    for (const first of wraps ? [year - 1, year] : [year]) {
      const began = closureDate(first, start.month, start.day);
      const ends = closureDate(wraps ? first + 1 : first, end.month, end.day);
      // A run longer than any closure ("January 5 to January 2") is not one that is under way.
      if (isDay(began) && isDay(ends) && began < today && ends >= today && ends <= dayAfter(began, CLOSURE_LONGEST)) from = began;
    }
  }
  let to = closureNext(end, from);
  if (to === null) return CLOSURE_GONE;
  // Two weekdays: the second is the one after the first ("Tuesday" after next Monday).
  if ("date" in end && to < from) to = dayAfter(to, 7);
  if (join === "and" && to !== dayAfter(from, 1)) return null;
  if (!agrees(start, from) || !agrees(end, to)) return null;
  return to < from || to > dayAfter(from, CLOSURE_LONGEST) ? null : { from, to };
}

type ClosureTime = { hour: number; minute: number; half: string | undefined };

function closureTime(hour: string, minute: string | undefined, half: string | undefined): ClosureTime | null {
  const time = { hour: Number(hour), minute: Number(minute ?? "0"), half };
  return time.hour >= 1 && time.hour <= 12 && time.minute <= 59 ? time : null;
}

const closureMinutes = (time: ClosureTime, half: string): number => ((time.hour % 12) + (half === "pm" ? 12 : 0)) * 60 + time.minute;
const closureClock = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** Opening and closing times as a shop means them: with no "am" or "pm", 1 to 5 and 12 open after noon, and the closing time is the next one after opening. Null when it could be read two ways. */
function closureTimes(open: ClosureTime, close: ClosureTime): { opens: string; closes: string } | null {
  if (open.half === undefined && close.half === "pm" && open.hour >= 6 && open.hour < 12 && open.hour < close.hour && close.hour !== 12) return null;
  const opens = closureMinutes(open, open.half ?? (open.hour <= 5 || open.hour === 12 ? "pm" : "am"));
  let closes = closureMinutes(close, close.half ?? "am");
  if (close.half === undefined && closes <= opens) closes += 720;
  return closes > opens && closes < 1440 ? { opens: closureClock(opens), closes: closureClock(closes) } : null;
}

function closureWords(sentence: string): string {
  let text = sentence.toLowerCase().replace(/[‘’]/g, "'").replace(/[–—]/g, "-");
  text = text.replace(/\b([ap])\.? ?m\b\.?/g, "$1m").replace(/\bnoon\b/g, "12pm");
  text = text.replace(/[.!,]+(?=\s|$)/g, " ").replace(/\s*-\s*/g, " - ").replace(/\s+/g, " ").trim();
  text = text.replace(/^please /, "").replace(/ please$/, "").replace(/^(?:we're|we are|we'll be|we will be|the shop is|the shop will be) /, "").replace(/ please$/, "");
  const reason = /^(.+?) for (.+)$/.exec(text);
  return reason && (/^the holidays?$/.test(reason[2]) || !CLOSURE_NOT_A_REASON.test(reason[2])) ? reason[1] : text;
}

const CLOSURE_FULL_WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "next Friday" with no date is the coming Friday to some people and the one after to others. On a Friday it is only the one a week away. The weekday it names, and by how many days each reading is after the coming one; null when the words name one day only. */
function closureNextDay(day: string, today: string): { weekday: string; shifts: number[] } | null {
  const named = /^next ([a-z]+)$/.exec(day);
  if (!named) return null;
  const weekday = CLOSURE_WEEK.indexOf(named[1].slice(0, 3));
  return { weekday: CLOSURE_FULL_WEEK[weekday], shifts: new Date(`${today}T00:00:00Z`).getUTCDay() === weekday ? [7] : [0, 7] };
}

/** One entry, or one for each way its first day can be read. "This Friday and next Saturday" is two runs of days, not one. */
function closureEntry(found: RegExpExecArray, today: string, rest: { closed: true } | { opens: string; closes: string }): ParsedClosure {
  const range = closureRange(found[1], found[2], found[3], today);
  if (range === null || "ask" in range) return range;
  if (/^next [a-z]+$/.test(found[3] ?? "")) return null;
  const next = closureNextDay(found[1], today);
  if (next === null) return { entry: { ...range, ...rest } };
  const choices = next.shifts.map((days): ClosureChoice => {
    const entry = { from: dayAfter(range.from, days), to: dayAfter(range.to, days), ...rest };
    return { words: formatDates(entry.from, entry.to), entry };
  });
  return choices.length === 1 ? { entry: choices[0].entry } : { which: `Which ${next.weekday} do you mean?`, choices };
}

/**
 * The days off or different hours a sentence asks for, as of `today`. A weekday is its next date (today itself on that weekday); a month
 * and day already past means next year. `{ ask }` only for a date that is not on the calendar, `{ which }` for "next Friday", which people
 * mean two ways. Null: not understood, so an ordinary ask.
 */
export function parseClosure(sentence: string, today: string): ParsedClosure {
  const text = closureWords(sentence);
  const closed = CLOSURE_CLOSED_RE.exec(text);
  if (closed) return closureEntry(closed, today, { closed: true });
  const open = CLOSURE_OPEN_RE.exec(text);
  if (!open) return null;
  const first = closureTime(open[4], open[5], open[6]);
  const last = closureTime(open[7], open[8], open[9]);
  const times = first && last ? closureTimes(first, last) : null;
  return times === null ? null : closureEntry(open, today, times);
}

/** The same question for a longer ask that the AI read (ask/steps.ts): "next Friday" somewhere in the words, no date for it given, and the AI took one of its two readings. */
export function whichNextDay(asked: string, from: string, today: string): { question: string; choices: string[] } | null {
  const text = closureWords(asked.replace(/\n/g, " "));
  const plain = new RegExp(`\\bnext (${CLOSURE_WEEK.join("|")})[a-z]*\\b(?! (?:${CLOSURE_DATED}))`).exec(text);
  const next = plain && closureNextDay(`next ${plain[1]}`, today);
  if (!plain || !next || next.shifts.length === 1) return null;
  const found = closureDay(plain[1], today);
  if (found === null || !("date" in found)) return null;
  const days = next.shifts.map((shift) => dayAfter(found.date, shift));
  if (!days.includes(from) || days.some((day) => text.includes(shortDate(day).toLowerCase()))) return null;
  return { question: `Which ${next.weekday} do you mean?`, choices: days.map((day) => formatDates(day, day)) };
}

/** A full stop after one of these belongs to the word: "Closed Fri. at noon" is one sentence. */
const CLOSURE_SHORT = /(?:^|[^a-z])(?:sun|mon|tues?|wed|thurs?|fri|sat|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|st|dr|mrs?|ms)\.$/i;

/** An announcement's sentences. One ends at "!", "?" or a new line, or at a full stop before anything but a small letter or a digit. No lookbehind here: an older Safari could not read the editor's script at all. */
function closureSentences(words: string): string[] {
  const out = [""];
  for (const part of words.split(/(\s+)/)) {
    const last = out[out.length - 1];
    if (/\n/.test(part)) out.push("");
    else if (/^\s/.test(part)) out[out.length - 1] += " ";
    else if (/[!?] $/.test(last) || (/\. $/.test(last) && !CLOSURE_SHORT.test(last.trimEnd()) && !/^[a-z\d]/.test(part))) out.push(part);
    else out[out.length - 1] += part;
  }
  return out.map((text) => text.trim()).filter((text) => text !== "");
}

/** Whether a sentence names one of these days: by its date, its weekday or as "the 26th". */
function closureNames(sentence: string, off: SpecialHours, today: string): boolean {
  const text = closureWords(sentence);
  const named = [...text.matchAll(new RegExp(`\\b(?:${CLOSURE_DAY})\\b`, "g"))].map(([words]) => closureDay(words, today));
  const numbers = [...text.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)\b/g)].map(([, day]) => Number(day));
  const weekdays = CLOSURE_WEEK.map((name) => new RegExp(`\\b${name}(?:s|r|rs|day|sday|nesday|rsday|urday)?\\b`).test(text));
  for (let date = off.from; date <= off.to; date = dayAfter(date, 1)) {
    const [, month, day] = date.split("-").map(Number);
    if (weekdays[new Date(`${date}T00:00:00Z`).getUTCDay()] || numbers.includes(day)) return true;
    if (named.some((found) => found !== null && ("date" in found ? found.date === date : found.month === month && found.day === day))) return true;
  }
  return false;
}

/** The day off an announcement speaks of, whole or in one of its sentences ("Closed Friday. Happy holidays!"). Null when none does, when two name different days or a second "closed" cannot be read, and when another sentence says the shop is open on one of its days. */
export function closedInWords(announcement: string, today: string): SpecialHours | null {
  // Phones turn three dots into one sign.
  const words = announcement.replace(/\u2026/g, ".");
  const read = (text: string): SpecialHours | null => {
    const found = parseClosure(text, today);
    return found !== null && "entry" in found ? found.entry : null;
  };
  const whole = read(words);
  if (whole !== null) return "closed" in whole ? whole : null;
  let day: SpecialHours | null = null;
  const unread: string[] = [];
  const open: SpecialHours[] = [];
  for (const text of closureSentences(words)) {
    const entry = read(text);
    if (entry === null) {
      if (/\bclosed\b/i.test(text)) return null;
      if (/\b(?:re-?)?open\b/i.test(text)) unread.push(text);
    } else if (!("closed" in entry)) open.push(entry);
    else if (day !== null && (day.from !== entry.from || day.to !== entry.to)) return null;
    else day = entry;
  }
  const off = day;
  if (off === null || open.some((entry) => entry.from <= off.to && entry.to >= off.from)) return null;
  return unread.some((text) => closureNames(text, off, today)) ? null : off;
}
