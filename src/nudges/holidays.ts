// Public holidays by country, as rules rather than dates (build 12, 8.2). To add a country, add its two-letter code and its days here;
// `editor.editMode.nudges.country` in site.config.ts picks the list. It imports only the date helpers, so the Worker, the demo and the
// monthly note share it, and its own names start with "holiday", so scripts/brand-judge.mjs can put these files in one function scope.
import { dayAfter } from "../settings/special-hours.ts";

/** A holiday on one date every year, or on the nth weekday of a month (0 is Sunday; -1 is the last one). */
export type HolidayRule = { id: string; name: string } & ({ month: number; day: number } | { month: number; weekday: number; nth: 1 | 2 | 3 | 4 | -1 });

export const HOLIDAYS: Record<string, readonly HolidayRule[]> = {
  US: [
    { id: "new-years-day", name: "New Year's Day", month: 1, day: 1 },
    { id: "martin-luther-king-jr-day", name: "Martin Luther King Jr. Day", month: 1, weekday: 1, nth: 3 },
    { id: "presidents-day", name: "Presidents' Day", month: 2, weekday: 1, nth: 3 },
    { id: "memorial-day", name: "Memorial Day", month: 5, weekday: 1, nth: -1 },
    { id: "juneteenth", name: "Juneteenth", month: 6, day: 19 },
    { id: "independence-day", name: "Independence Day", month: 7, day: 4 },
    { id: "labor-day", name: "Labor Day", month: 9, weekday: 1, nth: 1 },
    { id: "columbus-day", name: "Columbus Day", month: 10, weekday: 1, nth: 2 },
    { id: "veterans-day", name: "Veterans Day", month: 11, day: 11 },
    { id: "thanksgiving", name: "Thanksgiving", month: 11, weekday: 4, nth: 4 },
    { id: "christmas-day", name: "Christmas Day", month: 12, day: 25 },
  ],
};

function holidayDate(rule: HolidayRule, year: number): string {
  const first = `${year}-${String(rule.month).padStart(2, "0")}-01`;
  if ("day" in rule) return dayAfter(first, rule.day - 1);
  const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();
  if (rule.nth > 0) return dayAfter(first, ((rule.weekday - weekdayOf(first) + 7) % 7) + (rule.nth - 1) * 7);
  const last = dayAfter(rule.month === 12 ? `${year + 1}-01-01` : `${year}-${String(rule.month + 1).padStart(2, "0")}-01`, -1);
  return dayAfter(last, -((weekdayOf(last) - rule.weekday + 7) % 7));
}

/** The country's holidays from `from` to `to` (YYYY-MM-DD, both included), soonest first; none for a country with no list. */
export function holidaysBetween(country: string, from: string, to: string): { id: string; name: string; date: string }[] {
  const rules = Object.hasOwn(HOLIDAYS, country) ? HOLIDAYS[country] : [];
  const found: { id: string; name: string; date: string }[] = [];
  for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year++) {
    for (const rule of rules) {
      const date = holidayDate(rule, year);
      if (date >= from && date <= to) found.push({ id: rule.id, name: rule.name, date });
    }
  }
  return found.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
