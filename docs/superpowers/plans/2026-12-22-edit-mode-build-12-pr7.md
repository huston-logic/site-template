# Edit mode build 12, PR 7: the site asks, the owner says yes

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]` boxes.

**Goal:** Nudges made by code, never AI: a question with a one-tap answer, on the owner home and as one quiet line when
Edit mode opens. At most two at a time. "Not now" hides one for 30 days. The monthly note gains "Worth a look".

**Architecture:** The rules and the holiday list are import-free modules under `src/nudges/`, run by the Worker (with
what it remembers in `EDITOR_KV`), by the demo (in the tab) and by the monthly note (on the site's files only). The
Worker gains one read route and one answer route. The line in the editor is one layer file with its demo twin; the
owner home's card is server-rendered.

**Spec:** `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md`, section 8.2 (and 6, 9), and the code map.

## Global constraints

- No AI call, no email, no Google API. A nudge never changes the site by itself: a one-tap answer makes a draft or only
  records the answer.
- At most two nudges at a time, in the order of spec 8.2. "Not now" hides that nudge for 30 days for that owner.
- Remembered in `EDITOR_KV`: `nudge:site` (one JSON value: `firstSeen`, `hoursOk`, `lastPhoto`, `openOn` (holiday ids
  with their year)) and `nudge:<ownerKey>` (snoozes: nudge id to a last hidden day). One write per key per request.
  Nothing personal is stored.
- Dates are the site's (`business.timeZone`) and worded the site's way ("Thursday, November 26").
- `editor.editMode.nudges` is `{ enabled: true, country: "US" }` by default; with `enabled: false` no route answers and
  no line shows. The 25-call budget holds. A production build with Edit mode off is unchanged.
- Exact owner words are in this plan; list them in the PR under "Needs your eyes".

## Review focus

- A holiday today, one 14 days out, one 15 days out; a holiday already covered by special hours; one answered "open".
- A site seen for the first time: the six-month and 90-day questions wait their full time from that day.
- A date in page words with no year: "March 3" read in December is next year's, not a passed date.
- Two owners of one site: one's "Not now" does not hide the nudge from the other; the site's answers are shared.
- The owner home with JavaScript off: the answers are plain forms and still work.

---

### Task 1: Holidays and rules

**Files:** Create `src/nudges/holidays.ts`, `holidays.test.ts`, `src/nudges/rules.ts`, `rules.test.ts`,
`src/nudges/dates-in-words.ts`, `dates-in-words.test.ts`. Modify `package.json` (`"src/nudges/*.test.ts"` in
`test:worker`).

**Interfaces (produces):**
- `HOLIDAYS: Record<string, readonly HolidayRule[]>`, `type HolidayRule = { id: string; name: string } & ({ month:
  number; day: number } | { month: number; weekday: number; nth: 1 | 2 | 3 | 4 | -1 })`. US: New Year's Day (1/1), Martin
  Luther King Jr. Day (3rd Monday of January), Presidents' Day (3rd Monday of February), Memorial Day (last Monday of
  May), Juneteenth (6/19), Independence Day (7/4), Labor Day (1st Monday of September), Columbus Day (2nd Monday of
  October), Veterans Day (11/11), Thanksgiving (4th Thursday of November), Christmas Day (12/25).
- `holidaysBetween(country: string, from: string, to: string): { id: string; name: string; date: string }[]`.
- `datesInWords(text: string, today: string): { words: string; date: string }[]` (a month name and a day, with or
  without a year, or `M/D/YYYY`; a date with no year is read as its nearest occurrence within 120 days back, else ahead).
- `type Nudge = { id: string; question: string; note: string; answers: { id: "closed" | "open" | "publish" | "show" |
  "hours-ok" | "change-hours" | "add-photos" | "not-now"; label: string }[]; data?: Record<string, string> }`.
- `nudgesFor(input: { today: string; country: string; business: unknown; notice: unknown; events: { name: string; end:
  string }[]; texts: { page: string; pageName: string; pointer: string; text: string }[]; gallery: { page: string } |
  null; draft?: { count: number; lastChange: string }; facts?: { firstSeen: string; hoursOk?: string; lastPhoto?:
  string; openOn?: string[] } }): Nudge[]` in order: holiday, waiting draft, ended or passed, hours, photo.
- `pickNudges(all: readonly Nudge[], snoozed: Record<string, string>, today: string): Nudge[]` (the first two not hidden).

**Words:** "Thursday is Thanksgiving. Are you closed?" (within 7 days the weekday alone; further out "Thursday,
November 26 is Thanksgiving. Are you closed?"): **Yes, closed**, **No, open as usual**, **Not now**. "You have 3 changes
waiting to be published.": **Publish them**, **Not now**. "Your announcement ended on December 26 and still shows.":
**Take it down**, **Not now**. "Your Home page says 'Open house March 3'. That date has passed.": **Show me**, **Not
now**. "Are these hours still right?" (with the hours under it): **Yes**, **Change them**, **Not now**. "Got a photo of
recent work?": **Add photos**, **Not now**. Each `note` is the same fact as a statement for the monthly note
("Thanksgiving is Thursday, November 26, and the site has no different hours for it.").

- [ ] Tests first: each holiday rule for 2026 to 2030; each nudge's trigger and its edges (Review focus); the order; the
  pick with snoozes. Then implement. Commit.

### Task 2: The Worker and the owner home

**Files:** Create `worker/editor/edit-mode/nudges.ts`, `worker/editor/nudges.test.ts`. Modify
`worker/editor/edit-mode/routes.ts` (`GET /owner/edit/nudges`, `POST /owner/edit/nudge { id, answer }`),
`worker/editor/owner-page.ts` and `owner-routes.ts` (a card "A quick question" above the tiles: each nudge's question
and its answers as form buttons posting to `/owner/nudge`, which answers and redirects to `/owner`, or to
`/owner/edit?job=...` for an answer that opens a screen), `worker/config.ts`, `site.config.ts`,
`scripts/config-rules.mjs` (+ `config-rules-nudges.test.mjs`), `worker/editor/call-budget-routes.ts`, the rig.

**Behaviour:** the read builds the input from the snapshot the editor already caches (pages' text fields, business,
notice, events), the owner's draft and the two KV values; it sets `firstSeen` the first time. Answers: `closed` calls
`saveClosure` (PR 4) for the holiday's date with its name as the label, and the announcement when the site shows no
hours; `open` adds the holiday and year to `openOn`; `hours-ok` sets `hoursOk` to today; `not-now` writes the snooze;
`publish`, `show`, `change-hours`, `add-photos` and `Take it down` are for the browser to carry out (the answer route
only says where: a screen, a page and pointer, or a job id). A photo saved in a gallery sets `lastPhoto` (in the draft
save path, same request, same single write).

- [ ] Tests first (Worker tests on the rig with a fixed clock): each answer; two owners; the first-seen clocks; the
  budget scenario; `enabled: false` gives 404. Then implement. Commit.

### Task 3: The line in the editor, the demo, the note

**Files:** Create `worker/editor/edit-mode/layers/nudges.ts` (spliced at `/*HL_NUDGES*/`),
`worker/editor/edit-mode/try-it/layers/nudges.ts`, `tests/a11y/edit-mode-nudges.spec.ts`, `try-it-nudges.spec.ts`.
Modify `script.ts` (the marker; `begin` asks for nudges once per page load after the first paint), `routes.ts`,
`try-it/editor-js.ts`, `scripts/brand-judge.mjs` (flatten `src/nudges/` for the demo), `scripts/owner-note.mjs`,
`scripts/owner-note/sources.mjs`, `rules.mjs`, `render.mjs` (+ tests: a "Worth a look" line from the first file-based
nudge's `note`; `ownerCopyOf` keeps it; the note stays under 250 words).

**Behaviour:** one quiet line above the bar (a region named "A quick question", polite): the first nudge's question and
its answers as buttons; the second shows after the first is answered. It never shows while a sheet or the card is open,
goes when answered, and can be reached by Tab before the bar. Answers that make a draft show "Saved, not published."
with **Undo**. In the demo the rules run in the tab on the sample data with a window of a year for holidays, so one
question always shows; answers change only the tab.

- [ ] Specs first (owner rig with a fixed clock, and the demo; phone, and 1280 by keyboard): the holiday question, Yes
  makes one change and the page shows the closure; Not now hides it after a reload; two at most; the owner home's card
  with JavaScript off; axe clean. Then implement. Commit.

### Task 4: Docs and the pull request

- [ ] `docs/EDITING.md` (a new part "The site asks": each nudge, its answers, what is remembered, how to turn it off,
  how to add a country's holidays), `docs/EDITING-LANES.md`, `docs/TRACKING.md` or the note's part of `docs/EDITING.md`
  ("Worth a look"), AGENTS.md's Edit mode paragraph.
- [ ] First-time owners: each nudge shown cold to three personas ("What would you tap, and what do you expect?"); fix
  words they misread. `npm run check`, the whole a11y suite, the production-build proof, one review pass and a design
  critique at 390 and 1440, then the PR ("Needs your eyes": every question and answer above, the holiday list;
  `Owner note:` "Your site now asks a quick question when something needs you, such as a coming holiday."),
  auto-merge, the required checks.
