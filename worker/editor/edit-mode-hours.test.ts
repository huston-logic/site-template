// Edit mode, build 12, PR 4: days off and different hours, the announcement as a document, and the closure route. The browser side is
// Task 6's (tests/a11y); these run the real routes over the editor's fakes.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { BUSINESS_KEY, NOTICE_KEY } from "../../src/edit-mode/doc-keys.ts";
import { formatDates, shortDate, type SpecialHours } from "../../src/settings/special-hours.ts";
import { operationsFor, type ClosureSaveData, type EditStateData } from "./edit-mode/drafts.ts";
import { makeTestEditor, seedSite, TEST_NOW } from "./test-support.ts";
import { OWNER, makeUploadsEditor, type UploadsEditor } from "./uploads-test-support.ts";

const owner = { email: OWNER };
/** Today on the test clock, and days counted from it, so no date here goes stale. */
const day = (n: number): string => new Date(Date.parse(TEST_NOW) + n * 86_400_000).toISOString().slice(0, 10);
const TODAY = day(0);
const closed = (from: string, to = from): SpecialHours => ({ from, to, closed: true });
const open = { opens: "09:00", closes: "17:00" };
const week = { monday: open, tuesday: open, wednesday: open, thursday: open, friday: open, saturday: "closed", sunday: "closed" };
const business = { name: "Ridgeline", phone: "555 0142", email: "", address: [], hours: week, social: [], listings: ["https://www.yelp.com/biz/ridgeline", "https://g.page/ridgeline"], staffedLocation: false };
const visit = { path: "/visit", title: "Visit the shop", description: "Where the shop is and when it is open, all in one place.", status: "live", blocks: [{ type: "hero", content: { title: "Visit" } }, { type: "business-details", content: { heading: "Find us" } }] };
const file = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

interface Site {
  business?: unknown;
  notice?: unknown;
  /** The page with the business details section; null leaves it out. */
  page?: unknown;
}
const make = (site: Site = {}): UploadsEditor => {
  const t = makeUploadsEditor({
    github: seedSite({
      "src/content/business.json": file(site.business ?? business),
      "src/content/notice.json": file(site.notice ?? { text: "", endsOn: null }),
      ...(site.page === null ? {} : { "src/content/pages/visit.json": file(site.page ?? visit) }),
    }),
    config: { editMode: true },
  });
  t.kv.strict = true;
  return t;
};
const save = async (t: UploadsEditor, page: string, pointer: string, value: unknown) => {
  t.kv.resetRequest();
  return t.editor.editSave(owner, { page, pointer, value });
};
const closure = async (t: UploadsEditor, input: Parameters<UploadsEditor["editor"]["saveClosure"]>[1]) => {
  t.kv.resetRequest();
  return t.editor.saveClosure(owner, input);
};
const state = async (t: UploadsEditor, path = "/", docs: string[] = []): Promise<EditStateData> => {
  t.kv.resetRequest();
  const result = await t.editor.editState(owner, path, docs);
  assert.ok(result.data, result.text);
  return result.data;
};
const ok = (result: { isError?: boolean; text: string }): void => assert.equal(result.isError, undefined, result.text);
const problems = (result: { data: unknown }): string[] => (result.data as { problems: string[] }).problems;
const operations = async (t: UploadsEditor): Promise<unknown[]> => operationsFor({ edits: (await state(t)).draft.edits, layouts: {}, pages: {} });
const rows = async (t: UploadsEditor): Promise<string[]> => ((await state(t)).draft.changes ?? []).map((row) => row.text);
const noticeSet = (pointer: string, value: unknown) => ({ op: "set", settings: "notice", pointer, value });

describe("the announcement in the state answer", () => {
  test("is there while it is empty, on a page that did not ask for it, with its words and its last day", async () => {
    const doc = (await state(make())).docs?.find((entry) => entry.key === NOTICE_KEY);
    assert.deepEqual(doc, { key: NOTICE_KEY, fields: [
      { pointer: "/text", kind: "text", label: "Announcement", max: 120, min: 0, required: false, word: "Announcement", value: "" },
      { pointer: "/endsOn", kind: "date", label: "Last day", required: false, word: "Date", row: "Last day", value: null },
    ] });
  });

  test("an address that has no page still says nothing can be edited there, unless the page shows the announcement", async () => {
    assert.deepEqual((await state(make(), "/nowhere")).docs, []);
    assert.deepEqual((await state(make(), "/nowhere", [NOTICE_KEY])).docs?.map((doc) => doc.key), [NOTICE_KEY]);
    assert.equal((await state(make(), "/", [NOTICE_KEY, NOTICE_KEY])).docs?.length, 1);
  });
});

describe("a draft edit on the announcement", () => {
  test("new words become one set, and keep a link that is there", async () => {
    const t = make({ notice: { text: "Spring sale", link: { label: "See the services", href: "/services" }, endsOn: null } });
    ok(await save(t, NOTICE_KEY, "/text", "  Closed Monday.  "));
    assert.deepEqual(await operations(t), [noticeSet("/text", "Closed Monday.")]);
    assert.deepEqual(await rows(t), ["Announcement: Closed Monday."]);
    assert.equal((await state(t)).draft.count, 1);
  });

  test("the last day takes today or later, or nothing; a past day, a day that is not real and a day with no words are refused", async () => {
    const t = make({ notice: { text: "Closed soon.", endsOn: null } });
    ok(await save(t, NOTICE_KEY, "/endsOn", TODAY));
    ok(await save(t, NOTICE_KEY, "/endsOn", day(3)));
    assert.deepEqual(await operations(t), [noticeSet("/endsOn", day(3))]);
    assert.match((await rows(t))[0], /^Announcement: shows until [A-Z][a-z]+ \d+$/);
    assert.deepEqual(problems(await save(t, NOTICE_KEY, "/endsOn", day(-1))), ["Pick today or a later day."]);
    assert.deepEqual(problems(await save(t, NOTICE_KEY, "/endsOn", "2027-02-30")), ["Pick a real day."]);
    ok(await save(t, NOTICE_KEY, "/endsOn", null));
    assert.equal((await state(t)).draft.count, 0);
    assert.deepEqual(problems(await save(make(), NOTICE_KEY, "/endsOn", day(3))), ["Write the announcement first, then pick its last day."]);
  });

  test("the words and the last day saved together are one step, checked together", async () => {
    const t = make({ notice: { text: "Spring sale", endsOn: day(-2) } });
    const both = async (value: unknown, endsOn: unknown) => {
      t.kv.resetRequest();
      return t.editor.editSave(owner, { page: NOTICE_KEY, pointer: "/text", value, endsOn });
    };
    assert.deepEqual(problems(await both("Closed Monday.", day(-1))), ["Pick today or a later day."]);
    assert.equal((await state(t)).draft.count, 0, "neither part is kept when one is refused");
    ok(await both("Closed Monday.", day(6)));
    assert.deepEqual((await state(t)).draft.edits.map((edit) => [edit.pointer, edit.value]), [["/text", "Closed Monday."], ["/endsOn", day(6)]]);
    assert.equal((await state(t)).history.undo, "the announcement");
    ok(await both("Closed Monday and Tuesday.", null));
    assert.deepEqual((await state(t)).draft.edits.map((edit) => edit.value), ["Closed Monday and Tuesday.", null]);
    t.kv.resetRequest();
    ok(await t.editor.editHistory(owner, "undo"));
    assert.deepEqual((await state(t)).draft.edits.map((edit) => edit.value), ["Closed Monday.", day(6)]);
    // Empty words take it down, whatever day came with them.
    ok(await both("", day(9)));
    assert.deepEqual((await state(t)).draft.edits.map((edit) => [edit.pointer, edit.value]), [["/text", ""]]);
  });

  test("a link taken down with its words stays off under the next ones", async () => {
    const t = make({ notice: { text: "Spring sale", link: { label: "See the spring sale", href: "/services" }, endsOn: null } });
    ok(await save(t, NOTICE_KEY, "/text", ""));
    ok(await save(t, NOTICE_KEY, "/text", "Closed Monday."));
    assert.deepEqual(await operations(t), [noticeSet("/text", "Closed Monday."), noticeSet("/link", null)]);
  });

  test("emptying the words is one change that takes down the words, the link and the last day, and it publishes", async () => {
    const t = make({ notice: { text: "Spring sale", link: { label: "See the services", href: "/services" }, endsOn: day(9) } });
    ok(await save(t, NOTICE_KEY, "/endsOn", day(5)));
    ok(await save(t, NOTICE_KEY, "/text", ""));
    assert.deepEqual(await rows(t), ["Announcement taken down"]);
    assert.equal((await state(t)).draft.count, 1);
    assert.deepEqual(await operations(t), [noticeSet("/text", ""), noticeSet("/link", null), noticeSet("/endsOn", null)]);
    assert.deepEqual(problems(await save(t, NOTICE_KEY, "/endsOn", day(5))), ["Write the announcement first, then pick its last day."]);
    t.kv.resetRequest();
    const review = await t.editor.editReview(owner);
    ok(review);
    t.kv.resetRequest();
    const proposal = (review.data as { proposal: string }).proposal;
    const published = await t.editor.publish(proposal, "Yes", owner);
    ok(published);
    const change = (published.data as { change: number }).change;
    await t.editor.editPublished(owner, proposal, change);
    const pull = t.github.pulls.find((entry) => entry.number === change);
    assert.ok(pull);
    assert.deepEqual(JSON.parse((await t.github.fileAt(pull.headSha, "src/content/notice.json")) ?? "null"), { text: "", endsOn: null });
    // While it publishes, a new announcement starts from none, and nothing is called stale.
    ok(await save(t, NOTICE_KEY, "/text", "Open again."));
    ok(await save(t, NOTICE_KEY, "/endsOn", day(4)));
    ok(await save(t, "/", "/blocks/0/content/title", "A headline"));
  });

  test("taking down null works too, and Undo brings the announcement back", async () => {
    const t = make({ notice: { text: "Spring sale", endsOn: null } });
    ok(await save(t, NOTICE_KEY, "/text", null));
    assert.equal((await state(t)).history.undo, "took the announcement down");
    t.kv.resetRequest();
    ok(await t.editor.editHistory(owner, "undo"));
    assert.equal((await state(t)).draft.count, 0);
  });

  test("new words over an announcement whose last day has passed drop that day, or they would never show", async () => {
    const t = make({ notice: { text: "Closed for the storm", endsOn: day(-20) } });
    ok(await save(t, NOTICE_KEY, "/text", "Open again."));
    assert.deepEqual(await operations(t), [noticeSet("/text", "Open again."), noticeSet("/endsOn", null)]);
  });

  test("words over 120 letters, or with < or [[ are refused in plain words", async () => {
    const t = make();
    assert.match(problems(await save(t, NOTICE_KEY, "/text", "x".repeat(121)))[0], /It fits 120/);
    assert.match(problems(await save(t, NOTICE_KEY, "/text", "<b>Hi</b>"))[0], /can't have </);
    assert.match(problems(await save(t, NOTICE_KEY, "/text", "[[Holiday]]"))[0], /placeholder/);
    assert.equal(problems(await save(t, NOTICE_KEY, "/link", null)).length, 1);
    assert.equal((await state(t)).draft.count, 0);
  });

  test("words pasted on two lines are kept on one", async () => {
    const t = make();
    ok(await save(t, NOTICE_KEY, "/text", "Closed\nMonday."));
    assert.deepEqual((await state(t)).draft.edits.map((edit) => edit.value), ["Closed Monday."]);
  });

  test("taking back the first words of an announcement takes its last day back with them", async () => {
    const t = make();
    ok(await save(t, NOTICE_KEY, "/text", "Closed Monday."));
    ok(await save(t, NOTICE_KEY, "/endsOn", day(2)));
    t.kv.resetRequest();
    ok(await t.editor.editRevert(owner, { page: NOTICE_KEY, pointer: "/text" }));
    assert.equal((await state(t)).draft.count, 0);
  });
});

describe("taking back the announcement's words", () => {
  const takeBack = async (t: UploadsEditor): Promise<void> => {
    t.kv.resetRequest();
    ok(await t.editor.editRevert(owner, { page: NOTICE_KEY, pointer: "/text" }));
  };
  const left = async (t: UploadsEditor): Promise<unknown[]> => (await state(t)).draft.edits.filter((edit) => edit.page === NOTICE_KEY).map((edit) => [edit.pointer, edit.value]);

  test("over an announcement whose day has passed: the cleared day goes too, so the old words stay hidden", async () => {
    const t = make({ notice: { text: "Closed July 4.", endsOn: day(-20) } });
    ok(await save(t, NOTICE_KEY, "/text", "Open again."));
    assert.equal((await left(t)).length, 2);
    await takeBack(t);
    assert.deepEqual(await left(t), []);
  });

  test("after a closure that announced itself: the closure's day goes too, and the closure stays", async () => {
    const t = make({ notice: { text: "Spring sale", endsOn: null } });
    ok(await closure(t, { entry: closed(day(3)), announce: {} }));
    // Words typed over the closure's are still the same row.
    ok(await save(t, NOTICE_KEY, "/text", "Closed for a day."));
    await takeBack(t);
    assert.deepEqual(await left(t), []);
    assert.deepEqual((await state(t)).draft.edits.map((edit) => edit.pointer), ["/specialHours"]);
  });

  test("a last day the owner set alone stays, before new words, after a closure's, and back from under a closure's", async () => {
    const before = make({ notice: { text: "Spring sale", endsOn: null } });
    ok(await save(before, NOTICE_KEY, "/endsOn", day(9)));
    ok(await save(before, NOTICE_KEY, "/text", "Summer sale"));
    await takeBack(before);
    assert.deepEqual(await left(before), [["/endsOn", day(9)]]);

    const after = make({ notice: { text: "Spring sale", endsOn: null } });
    ok(await closure(after, { entry: closed(day(3)), announce: {} }));
    ok(await save(after, NOTICE_KEY, "/endsOn", day(8)));
    await takeBack(after);
    assert.deepEqual(await left(after), [["/endsOn", day(8)]]);

    const under = make({ notice: { text: "Spring sale", endsOn: null } });
    ok(await save(under, NOTICE_KEY, "/endsOn", day(9)));
    ok(await closure(under, { entry: closed(day(3)), announce: {} }));
    ok(await closure(under, { entry: closed(day(5)), announce: {} }));
    await takeBack(under);
    assert.deepEqual(await left(under), [["/endsOn", day(9)]]);
  });

  test("a closure over an announcement with a link takes the link off, and taking the words back brings it back", async () => {
    const link = { label: "See the spring sale", href: "/services" };
    const t = make({ notice: { text: "Spring sale", link, endsOn: null } });
    ok(await closure(t, { entry: closed(day(3)), announce: {} }));
    const words = (await state(t)).draft.edits.find((edit) => edit.pointer === "/text")?.value;
    const [, ...said] = await operations(t);
    assert.deepEqual(said, [noticeSet("/text", words), noticeSet("/link", null), noticeSet("/endsOn", day(3))]);
    assert.equal((await rows(t)).length, 1, "the link is part of the words' row, not a row of its own");

    // The owner's own words over the closure's: the old link stays off, through Undo and Redo too.
    ok(await save(t, NOTICE_KEY, "/text", "Closed for a day."));
    for (const step of ["undo", "redo"]) {
      t.kv.resetRequest();
      ok(await t.editor.editHistory(owner, step));
    }
    assert.ok((await operations(t)).some((op) => JSON.stringify(op) === JSON.stringify(noticeSet("/link", null))));

    await takeBack(t);
    assert.deepEqual(await left(t), []);
    ok(await save(t, NOTICE_KEY, "/text", "Summer sale"));
    assert.deepEqual((await operations(t)).slice(1), [noticeSet("/text", "Summer sale")], "words of the owner's own keep the link");
  });

  test("a closure over an announcement with no link says nothing about one", async () => {
    const t = make({ notice: { text: "Spring sale", endsOn: null } });
    ok(await closure(t, { entry: closed(day(3)), announce: {} }));
    assert.ok(!JSON.stringify(await operations(t)).includes("/link"));
  });

  test("the link is kept through Undo and Redo", async () => {
    const t = make({ notice: { text: "Spring sale", endsOn: null } });
    ok(await closure(t, { entry: closed(day(3)), announce: {} }));
    for (const step of ["undo", "redo"]) {
      t.kv.resetRequest();
      ok(await t.editor.editHistory(owner, step));
    }
    await takeBack(t);
    assert.deepEqual(await left(t), []);
  });
});

test("the review says how an announcement comes down: at the next publish, or on its own where the site rebuilds itself", async () => {
  const review = async (timedAuto: boolean): Promise<string> => {
    const t = makeTestEditor({ config: { editMode: true }, deps: { timedAuto } });
    ok(await t.editor.editSave(owner, { page: NOTICE_KEY, pointer: "/text", value: "Closed Monday." }));
    ok(await t.editor.editSave(owner, { page: NOTICE_KEY, pointer: "/endsOn", value: day(4) }));
    const done = await t.editor.editReview(owner);
    ok(done);
    return (done.data as { changeList: string }).changeList;
  };
  assert.ok((await review(false)).includes(`Shows through ${day(4)}; it comes down at the first publish after that date.`));
  const auto = await review(true);
  assert.ok(auto.includes(`Shows through ${day(4)}; it comes down on its own after that day.`), auto);
  assert.ok(!auto.includes("first publish"));
});

describe("days off and different hours on the draft route", () => {
  test("the whole list is saved, sorted, without the ended ones, and removed when it is empty", async () => {
    const ended = closed(day(-9), day(-8));
    const t = make({ business: { ...business, specialHours: [ended, closed(day(20))] } });
    ok(await save(t, BUSINESS_KEY, "/specialHours", [closed(day(20)), ended]));
    assert.equal((await state(t)).draft.count, 0, "dropping an ended entry alone is no change");
    ok(await save(t, BUSINESS_KEY, "/specialHours", [closed(day(20)), { from: day(6), to: day(6), opens: "09:00", closes: "13:00" }]));
    assert.deepEqual(await operations(t), [{ op: "set", settings: "business", pointer: "/specialHours", value: [{ from: day(6), to: day(6), opens: "09:00", closes: "13:00" }, closed(day(20))] }]);
    const s = await state(t);
    assert.deepEqual(s.business?.facts.specialHours.map((entry) => entry.from), [day(6), day(20)]);
    assert.equal(s.business?.specialRows[0].time, "9 am to 1 pm");
    assert.match((await rows(t))[0], /^Different hours [A-Z][a-z]+, [A-Z][a-z]+ \d+: 9 am to 1 pm$/);
    ok(await save(t, BUSINESS_KEY, "/specialHours", []));
    assert.deepEqual(await operations(t), [{ op: "set", settings: "business", pointer: "/specialHours", value: null }]);
    assert.match((await rows(t))[0], /^Took off the different hours for /);
  });

  test("a list that breaks the rules is refused in the owner's words", async () => {
    const t = make();
    for (const [bad, words] of [
      [[closed(day(5)), closed(day(5))], /You already have different hours for/],
      [[closed(day(5), day(4))], /last day is before the first/],
      [[{ from: day(5), to: day(5), opens: "13:00", closes: "09:00" }], /closes at or before it opens/],
      [[closed(day(401))], /no more than a year ahead/],
      ["closed", /must be a list/],
    ] as const) assert.match(problems(await save(t, BUSINESS_KEY, "/specialHours", bad))[0], words);
    ok(await save(t, BUSINESS_KEY, "/specialHours", [closed(day(400))]));
  });
});

describe("saveClosure", () => {
  const good = (result: Awaited<ReturnType<typeof closure>>): ClosureSaveData => {
    ok(result);
    return result.data as ClosureSaveData;
  };

  test("a site that shows its hours: the closure alone, unless the owner asks to say so; one step each", async () => {
    const t = make();
    const plain = good(await closure(t, { entry: closed(day(3)) }));
    assert.equal(plain.announced, false);
    assert.equal(plain.text, null);
    assert.equal(plain.showsHours, true);
    assert.equal(plain.count, 1);
    assert.match(plain.closure, /^closed [A-Z][a-z]+, /);
    assert.equal((await state(t)).history.undo, plain.closure);
    const said = good(await closure(t, { entry: { from: day(8), to: day(9), opens: "10:00", closes: "14:00" }, announce: { text: "Short days next week." } }));
    assert.equal(said.text, "Short days next week.");
    const s = await state(t);
    assert.deepEqual(s.draft.edits.map((edit) => [edit.page, edit.pointer]), [[BUSINESS_KEY, "/specialHours"], [NOTICE_KEY, "/text"], [NOTICE_KEY, "/endsOn"]]);
    assert.equal(s.draft.edits[2].value, day(9));
    t.kv.resetRequest();
    ok(await t.editor.editHistory(owner, "undo"));
    const back = await state(t);
    assert.deepEqual(back.draft.edits.map((edit) => edit.pointer), ["/specialHours"]);
    assert.deepEqual(back.draft.edits[0].value, [closed(day(3))]);
  });

  test("a site that shows no hours always announces it, in the standard words, and Undo takes both parts back", async () => {
    for (const site of [{ page: null }, { business: { ...business, hours: null } }, { page: { ...visit, blocks: [visit.blocks[0], { ...visit.blocks[1], hidden: true }] } }]) {
      const t = make(site);
      const done = good(await closure(t, { entry: closed(day(3)) }));
      assert.equal(done.announced, true);
      assert.equal(done.showsHours, false);
      assert.match(done.text ?? "", /^Closed [A-Z][a-z]+, [A-Z][a-z]+ \d+\.$/);
      assert.equal((await state(t)).showsHours, false);
      t.kv.resetRequest();
      ok(await t.editor.editHistory(owner, "undo"));
      assert.equal((await state(t)).draft.count, 0);
    }
  });

  test("changing an entry's dates replaces it; the same days replace themselves; an overlap is refused and nothing is saved", async () => {
    const t = make({ business: { ...business, specialHours: [closed(day(3), day(5)), closed(day(9))] } });
    good(await closure(t, { entry: closed(day(4), day(6)), replaces: { from: day(3), to: day(5) } }));
    assert.deepEqual((await state(t)).business?.facts.specialHours, [closed(day(4), day(6)), closed(day(9))]);
    good(await closure(t, { entry: { from: day(9), to: day(9), opens: "09:00", closes: "12:00" } }));
    assert.equal((await state(t)).business?.facts.specialHours.length, 2);
    assert.match(problems(await closure(t, { entry: closed(day(6), day(7)) }))[0], /You already have different hours for/);
    assert.equal((await state(t)).business?.facts.specialHours.length, 2);
  });

  test("a closure that has ended, a broken one and announcement words that cannot be saved change nothing at all", async () => {
    const t = make();
    assert.deepEqual(problems(await closure(t, { entry: closed(day(-3), day(-1)) })), ["Pick today or a later day."]);
    assert.equal(problems(await closure(t, { entry: "closed friday" })).length, 1);
    assert.match(problems(await closure(t, { entry: closed(day(3)), announce: { text: "x".repeat(121) } }))[0], /It fits 120/);
    assert.equal((await state(t)).draft.count, 0);
    good(await closure(t, { entry: closed(TODAY) }));
  });

  test("the same closure again changes nothing and makes no step", async () => {
    const t = make();
    good(await closure(t, { entry: closed(day(3)) }));
    const at = (await state(t)).history.undoAt;
    assert.deepEqual(good(await closure(t, { entry: closed(day(3)) })).changed, []);
    assert.equal((await state(t)).history.undoAt, at);
  });
});

test("the state says whether hours show, where the Google profile is, and whether things come down on their own", async () => {
  const s = await state(make());
  assert.equal(s.showsHours, true);
  assert.equal(s.google, "https://g.page/ridgeline");
  assert.deepEqual(s.timed, { auto: false });
  assert.equal(s.today, TODAY);
  assert.equal((await state(make({ business: { ...business, listings: ["https://notgoogle.com/x"] } }))).google, "https://business.google.com/");
});

describe("one thing done is one change", () => {
  const list = async (t: UploadsEditor) => {
    const draft = (await state(t)).draft;
    assert.equal(draft.count, draft.changes?.length, "the bar counts what the list shows");
    return (draft.changes ?? []).map((row) => [row.text, ...(row.parts ?? [])]);
  };
  const back = async (t: UploadsEditor, page: string, pointer: string) => {
    t.kv.resetRequest();
    ok(await t.editor.editRevert(owner, { page, pointer }));
  };
  const both = async (t: UploadsEditor, value: string, endsOn: unknown) => {
    t.kv.resetRequest();
    ok(await t.editor.editSave(owner, { page: NOTICE_KEY, pointer: "/text", value, endsOn }));
  };
  const until = (date: string): string => `Shows until ${shortDate(date, TODAY)}`;
  const sale = { text: "Spring sale", endsOn: null };

  test("words and a last day saved together: one row, and Take back takes both", async () => {
    const t = make({ notice: sale });
    await both(t, "Closed Monday.", day(6));
    assert.deepEqual(await list(t), [["Announcement: Closed Monday.", until(day(6))]]);
    await back(t, NOTICE_KEY, "/text");
    assert.deepEqual((await state(t)).draft.edits, []);
  });

  test("a last day changed on its own is a change of its own, and stays when the words go", async () => {
    const t = make({ notice: sale });
    await both(t, "Closed Monday.", day(6));
    ok(await save(t, NOTICE_KEY, "/endsOn", day(8)));
    assert.equal((await list(t)).length, 2);
    await back(t, NOTICE_KEY, "/text");
    assert.deepEqual(await list(t), [[`Announcement: shows until ${shortDate(day(8), TODAY)}`]]);
  });

  test("a passed last day the editor clears has no row of its own", async () => {
    const t = make({ notice: { text: "Closed July 4.", endsOn: day(-20) } });
    ok(await save(t, NOTICE_KEY, "/text", "Open again."));
    assert.deepEqual(await list(t), [["Announcement: Open again.", "No last day"]]);
  });

  test("a day off that says so at the top: one row with its parts, one Take back, through Undo and Redo", async () => {
    const t = make({ notice: sale });
    ok(await closure(t, { entry: closed(day(3)), announce: {} }));
    for (const step of ["undo", "redo"]) {
      t.kv.resetRequest();
      ok(await t.editor.editHistory(owner, step));
    }
    assert.deepEqual(await list(t), [[`Closed ${formatDates(day(3), day(3), TODAY)}`, "Also says so at the top of the site", until(day(3))]]);
    t.kv.resetRequest();
    const review = await t.editor.editReview(owner);
    ok(review);
    assert.equal((review.data as { changes: unknown[] }).changes.length, 1);
    await back(t, BUSINESS_KEY, "/specialHours");
    assert.deepEqual((await state(t)).draft.edits, []);
  });

  test("a part changed on its own leaves: new words, or another day off", async () => {
    const words = make({ notice: sale });
    ok(await closure(words, { entry: closed(day(3)), announce: {} }));
    ok(await save(words, NOTICE_KEY, "/text", "Closed for a day."));
    assert.deepEqual((await list(words)).sort(), [["Announcement: Closed for a day.", until(day(3))], [`Closed ${formatDates(day(3), day(3), TODAY)}`]].sort());
    await back(words, BUSINESS_KEY, "/specialHours");
    assert.deepEqual(await list(words), [["Announcement: Closed for a day.", until(day(3))]]);

    const other = make({ notice: sale });
    ok(await closure(other, { entry: closed(day(3)), announce: {} }));
    ok(await closure(other, { entry: closed(day(9)) }));
    assert.equal((await list(other)).length, 2);
  });

  test("the day off offered after closed words: the entry, and the last day when there is none, as one step and one change", async () => {
    const t = make({ notice: sale });
    ok(await save(t, NOTICE_KEY, "/text", "We are closed for the holiday."));
    ok(await closure(t, { entry: closed(day(3)), until: true }));
    assert.deepEqual((await list(t)).sort(), [["Announcement: We are closed for the holiday."], [`Closed ${formatDates(day(3), day(3), TODAY)}`, until(day(3))]].sort());
    t.kv.resetRequest();
    ok(await t.editor.editHistory(owner, "undo"));
    assert.deepEqual(await list(t), [["Announcement: We are closed for the holiday."]]);
    t.kv.resetRequest();
    ok(await t.editor.editHistory(owner, "redo"));
    // The day belongs to the closed words too: it never lands on the old announcement.
    await back(t, NOTICE_KEY, "/text");
    assert.deepEqual((await state(t)).draft.edits.map((edit) => edit.pointer), ["/specialHours"]);

    const own = make({ notice: { text: "Closed soon", endsOn: day(9) } });
    ok(await closure(own, { entry: closed(day(3)), until: true }));
    assert.deepEqual((await state(own)).draft.edits.map((edit) => edit.pointer), ["/specialHours"], "a last day that is there stays");
  });

  test("a day off's own name shows in its row and in the review", async () => {
    const t = make();
    ok(await save(t, BUSINESS_KEY, "/specialHours", [{ ...closed(day(3)), label: "Christmas" }]));
    assert.deepEqual(await list(t), [[`Closed ${formatDates(day(3), day(3), TODAY)} (Christmas)`]]);
    t.kv.resetRequest();
    const review = await t.editor.editReview(owner);
    ok(review);
    assert.ok((review.data as { changeList: string }).changeList.includes(`${formatDates(day(3), day(3), TODAY)}: closed (Christmas)`));
  });
});
