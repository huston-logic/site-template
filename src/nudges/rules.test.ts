import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { dayAfter } from "../settings/special-hours.ts";
import { nudgesFor, pickNudges, type NudgeInput } from "./rules.ts";

const day = { opens: "09:00", closes: "17:00" };
const hours = { monday: day, tuesday: day, wednesday: day, thursday: day, friday: day, saturday: "closed", sunday: "closed" };
const business = { name: "Example Co", hours };
/** A quiet day: no US holiday within 14 days. */
const QUIET = "2026-03-10";
const at = (today: string): string => `${today}T12:00:00.000Z`;
const input = (over: Partial<NudgeInput> = {}): NudgeInput => {
  const today = over.today ?? QUIET;
  return { today, now: at(today), country: "US", business, notice: { text: "", endsOn: null }, events: [], texts: [], gallery: null, ...over };
};
const questions = (over: Partial<NudgeInput>): string[] => nudgesFor(input(over)).map((nudge) => nudge.question);
const text = (words: string, page = "/", pageName = "Home") => ({ page, pageName, pointer: "/blocks/0/content/intro", text: words });

test("a quiet site has nothing to ask", () => assert.deepEqual(nudgesFor(input()), []));

describe("a coming holiday", () => {
  test("today, tomorrow, within a week, further out, and fifteen days out", () => {
    const ask = (today: string): string[] => questions({ today });
    assert.deepEqual(ask("2026-11-26"), ["Today is Thanksgiving. Are you closed?"]);
    assert.deepEqual(ask("2026-11-25"), ["Tomorrow is Thanksgiving. Are you closed?"]);
    assert.deepEqual(ask("2026-11-24"), ["Thursday is Thanksgiving. Are you closed?"]);
    assert.deepEqual(ask("2026-11-19"), ["Thursday is Thanksgiving. Are you closed?"]);
    assert.deepEqual(ask("2026-11-18"), ["Thursday, November 26 is Thanksgiving. Are you closed?"]);
    assert.deepEqual(ask("2026-11-12"), ["Thursday, November 26 is Thanksgiving. Are you closed?"]);
    assert.deepEqual(ask("2026-11-27"), []);
    assert.equal(ask("2026-11-11").length, 1, "Veterans Day itself; Thanksgiving is fifteen days out");
  });

  test("its shape: id, note, answers and data", () => {
    assert.deepEqual(nudgesFor(input({ today: "2026-11-20" })), [
      {
        id: "holiday:thanksgiving:2026",
        question: "Thursday is Thanksgiving. Are you closed?",
        note: "Thanksgiving is Thursday, November 26, and the site has no different hours for it.",
        answers: [{ id: "closed", label: "Yes, closed" }, { id: "open", label: "No, open as usual" }, { id: "not-now", label: "Not now" }],
        data: { holiday: "thanksgiving", date: "2026-11-26", name: "Thanksgiving" },
      },
    ]);
  });

  test("any special hours that cover the day answer it; ones beside it do not", () => {
    const today = "2026-11-20";
    const covered = (entry: unknown): number => questions({ today, business: { ...business, specialHours: [entry] } }).length;
    assert.equal(covered({ from: "2026-11-26", to: "2026-11-26", closed: true }), 0);
    assert.equal(covered({ from: "2026-11-25", to: "2026-11-28", closed: true }), 0);
    assert.equal(covered({ from: "2026-11-26", to: "2026-11-26", opens: "09:00", closes: "12:00" }), 0);
    assert.equal(covered({ from: "2026-11-27", to: "2026-11-27", closed: true }), 1);
    assert.equal(covered({ from: "2025-11-26", to: "2025-11-26", closed: true }), 1);
  });

  test("open as usual holds for that year only", () => {
    const today = "2026-11-20";
    const facts = { firstSeen: today };
    assert.equal(questions({ today, facts: { ...facts, openOn: ["thanksgiving:2026"] } }).length, 0);
    assert.equal(questions({ today, facts: { ...facts, openOn: ["thanksgiving:2025", "christmas-day:2026"] } }).length, 1);
  });

  test("a day the week already says is closed is not asked about; no weekly hours asks", () => {
    assert.deepEqual(questions({ today: "2026-07-01" }), [], "Independence Day 2026 is a Saturday");
    assert.equal(questions({ today: "2026-07-01", business: { name: "Example Co", hours: null } }).length, 1);
    assert.equal(questions({ today: "2026-07-01", business: null }).length, 1);
  });

  test("another country asks about its own days only", () => assert.deepEqual(questions({ today: "2026-11-20", country: "ZZ" }), []));
});

describe("a draft left waiting", () => {
  const draft = (count: number, hoursAgo: number) => ({ count, lastChange: new Date(Date.parse(at(QUIET)) - hoursAgo * 3_600_000).toISOString() });
  test("after a full day, one or more", () => {
    assert.deepEqual(questions({ draft: draft(1, 24) }), ["You have 1 change waiting to be published."]);
    assert.deepEqual(questions({ draft: draft(3, 50) }), ["You have 3 changes waiting to be published."]);
    assert.deepEqual(questions({ draft: draft(3, 23.9) }), []);
    assert.deepEqual(questions({ draft: draft(0, 50) }), []);
  });
  test("without a time of day, or with a time that is not one, it does not ask", () => {
    assert.deepEqual(nudgesFor({ ...input({ draft: draft(3, 50) }), now: undefined }), []);
    assert.deepEqual(questions({ draft: { count: 3, lastChange: "" } }), []);
  });
  test("its answers and note", () => {
    const [nudge] = nudgesFor(input({ draft: draft(3, 50) }));
    assert.deepEqual(nudge.answers, [{ id: "publish", label: "Publish them" }, { id: "not-now", label: "Not now" }]);
    assert.equal(nudge.note, "3 changes are waiting to be published.");
    const [one] = nudgesFor(input({ draft: draft(1, 50) }));
    assert.equal(one.answers[0].label, "Publish it");
    assert.equal(one.note, "1 change is waiting to be published.");
  });
});

test("the holiday window can be longer, for the demo", () => {
  assert.deepEqual(questions({ holidayDays: 80 }), ["Monday, May 25 is Memorial Day. Are you closed?"]);
  assert.equal(nudgesFor(input({ holidayDays: 365 })).length, 10, "every holiday but July 4, a Saturday, when this shop is closed anyway");
});

describe("something that has ended or passed", () => {
  test("an offer, from the day after its last day", () => {
    const ended = (endsOn: string) => nudgesFor(input({ offers: [{ page: "/", block: 2, endsOn }] }));
    assert.deepEqual(ended(QUIET), []);
    assert.deepEqual(ended("2026-03-08"), [
      {
        id: "ended:offer:/:2:2026-03-08",
        question: "Your offer ended on March 8 and still shows. Publish to take it down?",
        note: "The offer ended on March 8 and still shows.",
        answers: [{ id: "publish", label: "Yes" }, { id: "not-now", label: "Not now" }],
        data: { page: "/", block: "2", endsOn: "2026-03-08" },
      },
    ]);
  });

  test("an announcement after its last day, never on it", () => {
    const today = "2027-01-06";
    const ended = (endsOn: string | null, words = "Closed for the holidays") => questions({ today, country: "ZZ", notice: { text: words, endsOn } });
    assert.deepEqual(ended("2027-01-05"), ["Your announcement ended on January 5 and still shows."]);
    assert.deepEqual(ended("2026-12-26"), ["Your announcement ended on December 26, 2026 and still shows."]);
    assert.deepEqual(ended("2027-01-06"), []);
    assert.deepEqual(ended(null), []);
    assert.deepEqual(ended("2027-01-05", " "), []);
    const [nudge] = nudgesFor(input({ today, country: "ZZ", notice: { text: "Closed", endsOn: "2027-01-05" } }));
    assert.deepEqual(nudge.answers, [{ id: "take-down", label: "Take it down" }, { id: "not-now", label: "Not now" }]);
    assert.equal(nudge.note, "The announcement ended on January 5 and still shows.");
  });

  test("an event from the day after it ends", () => {
    const events = [{ name: "Spring open house", end: "2026-03-09T20:00", item: "events/open-house", page: "/events" }, { name: "Later", end: "2026-03-10T09:00" }];
    const found = nudgesFor(input({ events }));
    assert.deepEqual(found.map((nudge) => nudge.question), ["Your event 'Spring open house' is over and still shows."]);
    assert.deepEqual(found[0].answers[0], { id: "take-down", label: "Take it down" });
    assert.deepEqual(found[0].onHome?.[0], { id: "show", label: "Show me" });
    assert.deepEqual(found[0].data, { name: "Spring open house", item: "events/open-house", page: "/events" });
    assert.equal(found[0].note, "The event 'Spring open house' is over and still shows.");
  });

  test("a passed date in a page's words, when its year is written", () => {
    const [nudge, ...rest] = nudgesFor(input({ texts: [text("Open house March 3, 2026")] }));
    assert.equal(rest.length, 0);
    assert.equal(nudge.question, "Your Home page says 'Open house March 3, 2026'. That date has passed.");
    assert.equal(nudge.note, "The Home page says 'Open house March 3, 2026'. That date has passed.");
    assert.deepEqual(nudge.answers, [{ id: "show", label: "Show me" }, { id: "not-now", label: "Not now" }]);
    assert.deepEqual(nudge.data, { page: "/", pointer: "/blocks/0/content/intro", date: "2026-03-03" });
  });

  test("today is not passed, and a run still on is not passed", () => {
    assert.deepEqual(questions({ texts: [text("Open house March 10, 2026")] }), []);
    assert.deepEqual(questions({ texts: [text("Sale March 3 to 12, 2026")] }), []);
    assert.deepEqual(questions({ today: "2026-03-05", texts: [text("Open house March 14, 2026 - 1 to 4 pm")] }), []);
  });

  test("a date with no year is never passed: it may be true every year", () => {
    const today = "2026-12-26";
    for (const words of ["We are closed July 4 every year.", "We are closed on July 4 and December 25.", "Open house December 20", "Open house March 14 - 1 to 4 pm"]) {
      for (const day of [today, "2026-07-05", "2026-03-20"]) assert.deepEqual(questions({ today: day, country: "ZZ", texts: [text(words)] }), [], `${words} on ${day}`);
    }
    assert.deepEqual(questions({ today, country: "ZZ", texts: [text("We are closed on July 4 and December 25.", "/visit", "Visit"), text("Open house December 20, 2026")] }), ["Your Home page says 'Open house December 20, 2026'. That date has passed."], "it does not hold back one that has passed");
  });

  test("a date that tells history is left alone", () => {
    for (const words of ["Open since March 3, 2026", "Last updated: March 3, 2026", "Effective March 3, 2026", "We opened our doors on June 1, 1998", "A flood hit on March 3, 2019"]) assert.deepEqual(questions({ texts: [text(words)] }), [], words);
  });

  test("long words are cut around the date, bold marks go, and the last full stop goes", () => {
    const long = `We have so much to tell you about this spring and the shop. ${"Our **open house** on March 3, 2026 is for everyone"}, with cake, music and a tour of the workshop for anybody who wants one.`;
    const [question] = questions({ texts: [text(long)] });
    const said = /says '(.*)'\. That date has passed\.$/.exec(question)?.[1] ?? "";
    assert.ok(said.includes("March 3, 2026") && said.length <= 62 && !said.includes("**"), said);
    assert.deepEqual(questions({ texts: [text("Open house March 3, 2026.")] }), ["Your Home page says 'Open house March 3, 2026'. That date has passed."]);
  });
});

describe("the clocks: hours and photos", () => {
  const today = "2026-09-20";
  const ago = (days: number): string => dayAfter(today, -days);
  test("hours after 183 days, from the last yes or from the first day the site was seen", () => {
    const ask = (facts: NonNullable<NudgeInput["facts"]>, about: unknown = business) => questions({ today, facts, business: about });
    assert.deepEqual(ask({ firstSeen: ago(183) }), ["Are these hours still right?"]);
    assert.deepEqual(ask({ firstSeen: ago(182) }), []);
    assert.deepEqual(ask({ firstSeen: today }), []);
    assert.deepEqual(ask({ firstSeen: ago(400), hoursOk: ago(182) }), []);
    assert.deepEqual(ask({ firstSeen: ago(400), hoursOk: ago(183) }), ["Are these hours still right?"]);
    assert.deepEqual(ask({ firstSeen: ago(400) }, { name: "Example Co", hours: null }), []);
    assert.deepEqual(questions({ today }), [], "with nothing remembered (the monthly note) it does not ask");
  });
  test("the hours are under the question", () => {
    const [nudge] = nudgesFor(input({ today, facts: { firstSeen: ago(200) } }));
    assert.deepEqual(nudge.data, { hours: "Monday to Friday: 9 am to 5 pm\nSaturday and Sunday: closed" });
    assert.deepEqual(nudge.answers, [{ id: "hours-ok", label: "Yes" }, { id: "change-hours", label: "Change them" }, { id: "not-now", label: "Not now" }]);
  });
  test("a photo after 90 days, only with a gallery", () => {
    const ask = (facts: NonNullable<NudgeInput["facts"]>, gallery: NudgeInput["gallery"] = { page: "/work" }) => questions({ today, facts, gallery, business: null });
    assert.deepEqual(ask({ firstSeen: ago(90) }), ["Got a photo of recent work?"]);
    assert.deepEqual(ask({ firstSeen: ago(89) }), []);
    assert.deepEqual(ask({ firstSeen: ago(200), lastPhoto: ago(89) }), []);
    assert.deepEqual(ask({ firstSeen: ago(200), lastPhoto: ago(90) }), ["Got a photo of recent work?"]);
    assert.deepEqual(ask({ firstSeen: ago(200) }, null), []);
  });
});

describe("order and picking", () => {
  const today = "2026-12-18";
  const all = nudgesFor(
    input({
      today,
      notice: { text: "Closed Monday", endsOn: "2026-12-01" },
      events: [{ name: "Fair", end: "2026-12-05T12:00" }],
      texts: [text("Open house December 3, 2026")],
      draft: { count: 2, lastChange: "2026-12-01T00:00:00.000Z" },
      gallery: { page: "/work" },
      facts: { firstSeen: "2026-01-01" },
    }),
  );
  const ids = (list: { id: string }[]): string[] => list.map((nudge) => nudge.id);

  test("holidays, the draft, what ended, hours, photos", () => {
    assert.deepEqual(ids(all), ["holiday:christmas-day:2026", "holiday:new-years-day:2027", "draft", "ended:notice:2026-12-01", "ended:event:Fair:2026-12-05T12:00", "passed:/:/blocks/0/content/intro:2026-12-03", "hours", "photos"]);
  });

  test("the first two not hidden, through the last hidden day", () => {
    assert.deepEqual(ids(pickNudges(all, {}, today)), ["holiday:christmas-day:2026", "holiday:new-years-day:2027"]);
    assert.deepEqual(ids(pickNudges(all, { "holiday:christmas-day:2026": today }, today)), ["holiday:new-years-day:2027", "draft"]);
    assert.deepEqual(ids(pickNudges(all, { "holiday:christmas-day:2026": "2026-12-17" }, today)), ["holiday:christmas-day:2026", "holiday:new-years-day:2027"]);
  });

  test("at most one thing that ended or passed; hiding it lets the next one through", () => {
    const rest = all.slice(3);
    assert.deepEqual(ids(pickNudges(rest, {}, today)), ["ended:notice:2026-12-01", "hours"]);
    assert.deepEqual(ids(pickNudges(rest, { "ended:notice:2026-12-01": today }, today)), ["ended:event:Fair:2026-12-05T12:00", "hours"]);
  });

  test("no two nudges share an id", () => assert.equal(new Set(ids(all)).size, all.length));
});
