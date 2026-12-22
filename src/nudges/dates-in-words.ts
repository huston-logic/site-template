// Finds the dates an owner wrote in a page's words (build 12, 8.2), so the site can ask about one that has passed. It reads English month
// names with a day, and M/D/YYYY, and nothing else: a number, a time, a price or a phone number is not a date. A run of days ("December
// 24 to 26") counts as its last day, because the words are true until then. Import-free but for the date helpers; its own names start with "words".
import { dayAfter, isDay } from "../settings/special-hours.ts";

/** A date with no year is its nearest occurrence in this window around today, so "March 3" read in December is next year's. */
const WORDS_DAYS_BACK = 120;
const WORDS_DAYS_AHEAD = 245;

const WORDS_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WORDS_MONTH = "(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?";
/** A day of the month, and not the start of a time, a bigger number or a percentage. */
const WORDS_DAY = "(\\d{1,2})(?:st|nd|rd|th)?(?!\\w|[.:/]\\d|,\\d{3}(?!\\d)|\\s?%|\\s?[ap]\\.?m\\b)";
const WORDS_YEAR = "(?:(?:\\s*,\\s*|\\s+)((?:19|20)\\d{2})(?!\\d))?";
const WORDS_TO = "(?:\\s+(?:to|through|thru|until)\\s+|\\s*[-\\u2013\\u2014]\\s*)(?:(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day,?\\s+)?";
/** "December 24 and 25" is one run; "December 24 and January 2" is two dates. */
const WORDS_AND = "(?:\\s+and\\s+|\\s*&\\s*)";
const WORDS_DATE = `\\b${WORDS_MONTH}\\s+${WORDS_DAY}${WORDS_YEAR}(?:(?:${WORDS_TO}(?:${WORDS_MONTH}\\s+)?|${WORDS_AND})${WORDS_DAY}${WORDS_YEAR})?`;
/** The character before is captured, not looked behind at: Safari before 16.4 cannot read a lookbehind, and the demo runs this in the browser. */
const WORDS_NUMERIC = "(^|[^\\d/.-])(\\d{1,2})/(\\d{1,2})/(\\d{4})(?![\\d/-])";

const wordsMonth = (name: string): number => WORDS_MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;

/** The date, or null when there is no such day. */
function wordsDay(year: number, month: number, day: number): string | null {
  const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return isDay(date) ? date : null;
}

function wordsNearest(month: number, day: number, today: string): string | null {
  const year = Number(today.slice(0, 4));
  const away = (date: string): number => Math.abs(Date.parse(date) - Date.parse(today));
  const near = [year - 1, year, year + 1].map((y) => wordsDay(y, month, day)).filter((date): date is string => date !== null && date >= dayAfter(today, -WORDS_DAYS_BACK) && date <= dayAfter(today, WORDS_DAYS_AHEAD));
  return near.sort((a, b) => away(a) - away(b))[0] ?? null;
}

/** The dates written in `text`, in order, each once: the words as written, and the day they name (the last one, for a run of days). */
export function datesInWords(text: string, today: string): { words: string; date: string }[] {
  const found: { at: number; words: string; date: string | null }[] = [];
  for (const m of text.matchAll(new RegExp(WORDS_DATE, "gi"))) {
    // "you may 3 times": a month's name starts with a capital.
    if (!/^[A-Z]/.test(m[1])) continue;
    const month = wordsMonth(m[1]);
    const [day, year] = [Number(m[2]), m[3]];
    let date: string | null;
    if (m[5] === undefined) {
      date = year === undefined ? wordsNearest(month, day, today) : wordsDay(Number(year), month, day);
    } else {
      const lastMonth = m[4] === undefined ? month : wordsMonth(m[4]);
      const lastDay = Number(m[5]);
      const over = lastMonth < month || (lastMonth === month && lastDay < day);
      if (m[6] !== undefined) date = wordsDay(Number(m[6]), lastMonth, lastDay);
      else date = year === undefined ? wordsNearest(lastMonth, lastDay, today) : wordsDay(Number(year) + (over ? 1 : 0), lastMonth, lastDay);
    }
    found.push({ at: m.index, words: m[0], date });
  }
  for (const m of text.matchAll(new RegExp(WORDS_NUMERIC, "g"))) found.push({ at: m.index, words: m[0].slice(m[1].length), date: wordsDay(Number(m[4]), Number(m[2]), Number(m[3])) });
  const seen = new Set<string>();
  return found
    .sort((a, b) => a.at - b.at)
    .flatMap(({ words, date }) => {
      if (date === null || seen.has(date)) return [];
      seen.add(date);
      return [{ words, date }];
    });
}
