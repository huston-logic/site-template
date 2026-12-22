# Edit mode build 12, PR 4: hours, closures and announcements

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]` boxes.

**Goal:** "Closed or different hours" as one flow; regular hours and the announcement editable where they show; special
hours on the page and in the search data; and things that end on a date come down on their own through a scheduled
rebuild.

**Architecture:** Rules live in import-free modules under `src/settings/` and `src/timed/`, shared by the content
check, the build, the Worker and the demo. The Worker gains two document targets (`/specialHours` on the business,
`settings:notice`) on the existing draft route and `set` operation, and a timer that posts to a deploy hook. The
screens are one editor layer file with its demo twin. Tasks 1 to 5 need nothing from PR 2 and are built beside it; Task
6 (the screens) is built on PR 2.

**Spec:** `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md`, section 6 (and 9, 11), and the code map.

## Global constraints

- Dates are `YYYY-MM-DD` in the site's time zone (`business.timeZone` in `site.config.ts`); a last day is inclusive.
  Dates are worded the site's way: "Thursday, November 26", times as `formatHours` does ("9 am to 1 pm", "closed").
- A site with no special hours, no announcement and `timed.rebuild` off builds byte for byte as `main` does.
- No Google API; no email; the secret `REBUILD_HOOK_URL` is optional and never in `secrets.required`; its value is never
  logged, shown or put in a file. Logs hold fixed event names and status numbers only.
- Every new route or changed request stays inside 25 outgoing calls (a scenario in `worker/editor/call-budget-routes.ts`).
- One KV write per key per request (`tracked()` in drafts.ts). No new AI call: special hours is a tool of the first call.
- Exact owner words are in this plan and spec section 6; list them in the PR under "Needs your eyes".

## Review focus

- A closure that starts today, one that ended yesterday (ignored and dropped), one 400 days out, and one day past that.
- Two closures that touch the same day; a range typed backwards.
- A site whose time zone is "UTC" with `timed.rebuild: true` (refused by `check:config`).
- An announcement with a link: new words keep the link; Take it down removes the words, the link and the last day.
- The timer on a preview, with the secret missing, with a hook address that is not Cloudflare's, and with a failed post.

---

### Task 1: Special hours, the rules

**Files:** Create `src/settings/special-hours.ts`, `special-hours.test.ts`. Modify `src/settings/business.ts` (`KEYS`,
the type, the validator), `src/settings/business-facts.ts` (`FACT_POINTERS` or its equal gains `/specialHours`),
`src/lib/chrome-view.ts`, `src/blocks/library/business-details/BusinessDetailsBlock.tsx`,
`src/lib/organization-jsonld.ts` and its test, `src/content/showcase.ts` (the example business gains one entry far ahead).

**Interfaces (produces):** `type SpecialHours = { from: string; to: string; label?: string } & ({ closed: true } | {
opens: string; closes: string })`; `SPECIAL_HOURS_MAX = 30`; `specialHoursProblems(list: unknown, today: string):
string[]` (owner words; "You already have different hours for December 24. Change that one."; "Thursday closes at or
before it opens. Pick a later closing time."; "Pick a day no more than a year ahead."); `currentSpecialHours(list,
today): SpecialHours[]` (not ended, soonest first); `formatSpecialHours(entry): { days: string; time: string }`
("Thursday, November 26" / "closed"; a range "Thursday, December 24 to Saturday, December 26"); `specialHoursLd(list,
today): object[]` (`OpeningHoursSpecification` with `validFrom`, `validThrough`, `opens`, `closes`; `00:00` and `00:00`
when closed); `withSpecialHours(list, entry, today): SpecialHours[]` (drops ended ones, replaces an entry with the same
`from` and `to`, keeps the list sorted).

- [ ] Tests first for each function and the edge cases in Review focus; the validator refuses an unknown key inside an
  entry; JSON-LD carries `specialOpeningHoursSpecification` only where it carries opening hours today.
- [ ] The business details section shows the rows under the weekly rows (same `<dl>` style, a thin divider above),
  marked `field("/specialHours")` on their own element; no rows, no element. Commit.

### Task 2: A closure in a sentence

**Files:** Create `src/settings/closure-sentence.ts`, `closure-sentence.test.ts`.

**Interfaces (produces):** `parseClosure(sentence: string, today: string): { entry: SpecialHours } | { ask: string } |
null`, import-free and flattenable into the editor script. Reads, ignoring case, "please", "we're", "we are", "the
shop is" and an ending "for the holiday" or "for <words>": "closed friday", "closed on december 24", "closed dec 24",
"closed 12/24", "closed tomorrow", "closed today", "closed december 24 to 26", "closed monday and tuesday" (a range of
two days), "open friday 10 to 2", "open friday 10am to 2:30pm". A weekday means its next date from today (today itself
when it is that weekday). A month and day already past this year means next year. Anything else is `null` (it goes on
as an ordinary ask). `{ ask }` only for a date that does not exist ("closed february 30": "That date doesn't exist.").

- [ ] Tests first (a table of at least 30 sentences with a fixed `today`), then the parser. Commit.

### Task 3: The announcement as a document

**Files:** Modify `src/edit-mode/doc-keys.ts` (`NOTICE_KEY = "settings:notice"`), `src/edit-mode/doc-fields.ts`
(`/text` text max 120, `/endsOn` date), `src/components/layout/Notice.tsx` (`docMark(NOTICE_KEY)`, `field("/text")` on
the words' own element), `worker/editor/edit-mode/drafts.ts` (`locate`, the state answer's `docs`, rows: "Announcement:
<words>", "Announcement: last day December 26", "Announcement taken down"), `src/edit-mode/try-it-docs.ts`,
`scripts/finish-build.mjs` (the sample's and the site's notice in the demo's docs), their tests.

- [ ] Tests first: a draft edit on `settings:notice` `/text` becomes a `set` on the notice settings; `/endsOn` takes a
  date or null and refuses a day before today ("Pick today or a later day."); emptying `/text` becomes one change that
  sets text "", link removed and `endsOn` null; new words keep an existing link. Then implement. Commit.

### Task 4: Coming down on its own

**Files:** Create `src/timed/moments.ts`, `moments.test.ts`, `worker/timed.ts`, `worker/timed.test.ts`. Modify
`scripts/finish-build.mjs` (+ test; writes `out/_timed.json`), `site.config.ts` (`timed: { rebuild: false }`),
`scripts/config-rules.mjs` (+ `scripts/config-rules-timed.test.mjs`: the cron when `timed.rebuild`; refused with zone
unset or "UTC"), `worker/config.ts`, `worker/contact.ts` (`scheduled` runs each job on its own: payments, booking,
timed), `worker/editor/connections.ts` (a row "Comes down on its own": set or not set), `docs/SECRETS.md`,
`package.json` (`"src/timed/*.test.ts"` in `test:worker`).

**Interfaces (produces):** `endOfDay(date: string, timeZone: string): number` (the instant the day ends there, in ms);
`moments(input: { notice; specialHours; events; pages; registry; timeZone }, now: number): number[]` (sorted, only
ahead of `now`: the announcement's last day, each special-hours `to`, each event's end or start, each block whose
definition has `endsOn`); `out/_timed.json` = `{ v: 1, zone, next: number[] }`; `rebuildDue(next: number[],
scheduledTime: number): boolean` (a moment in the 15 minutes before the tick, or in the same window six hours later);
`runTimed(deps: { config; env; assets; fetch; log; scheduledTime }): Promise<void>` posts once to `REBUILD_HOOK_URL`
when due, only in production, only for an address matching
`^https://api\.cloudflare\.com/client/v4/workers/builds/deploy_hooks/[0-9a-f-]{16,64}$`; logs `rebuild_started`,
`rebuild_failed` (status), `rebuild_bad_hook`, never the address.

- [ ] Tests first: daylight-saving days for `endOfDay`; `rebuildDue` at the tick after, 15 minutes later, six hours
  later and a day later; `runTimed` on a preview, with no secret, with a bad address, on a 500; `finish-build` writes the
  file with a sample notice and an ended one. Then implement. Commit.

### Task 5: The draft route and the ask tool

**Files:** Modify `worker/editor/edit-mode/drafts.ts` (`/specialHours` as a whole-value fact, checked by
`specialHoursProblems`; rows "Closed Thursday, November 26", "Different hours Thursday, December 31: 9 am to 1 pm",
"Took off the different hours for ..."; a new tracked method `saveClosure(owner, { entry, announce?: { text } })` that
lands the entry and, when asked, the announcement with `endsOn = entry.to`, as one history step named "closed Thursday,
November 26"), `worker/editor/edit-mode/routes.ts` (`POST /owner/edit/closure`), the state answer (`timed: { auto:
boolean }`, `google: string` (the first `listings` entry on google.com or g.page, else `https://business.google.com/`),
`showsHours: boolean`), `worker/editor/edit-mode/ask/contract.ts`, `prompt` and `service.ts` (a strict tool
`special_hours` on the first call: `{ from, to, closed | opens, closes, announce?: boolean }`, applied through
`saveClosure`), `worker/editor/call-budget-routes.ts`, the fake AI in `worker/editor/edit-mode-rig.ts`, tests.

- [ ] Tests first (Worker tests with the rig): the route makes one step and Undo takes both parts back; a closure on a
  site that shows no hours sets the announcement even when not asked and says so in its answer (`announced: true`); the
  ask tool's entry is validated like the route's and costs the ask's one credit; the budget scenario passes. Commit.

### Task 6: The screens (after PR 2)

**Files:** Create `worker/editor/edit-mode/layers/hours.ts` (spliced at a marker `/*HL_HOURS*/` beside `/*HL_FREE*/`),
`worker/editor/edit-mode/try-it/layers/hours.ts`, `tests/a11y/edit-mode-hours.spec.ts`, `try-it-hours.spec.ts`. Modify
`script.ts` (the marker; a tap on `/hours` or `/specialHours` opens Hours, a tap on the announcement types in it with
actions **Done**, **Last day**, **Take it down**; free commands call `parseClosure`), `routes.ts` and `editor-js.ts`
(the splice), `scripts/brand-judge.mjs` (flatten `special-hours.ts` and `closure-sentence.ts` for the demo),
`tests/a11y/taps/scripts.ts` and `ceilings.ts` (jobs 1, 2, 3).

**Screens and words:** **Hours**: "A day off or different hours" (button), each entry not ended with **Change** and
**Remove**, then "Every week" with today's rows, **Same as the day above** per row, **Save**. **Closed or different
hours**: "Which day?" (date), "to" (date, optional, "Last day, if more than one"), **Closed** / **Open different
hours** with "Opens" and "Closes", the box "Also say so at the top of the site" with its line ("Closed Thursday,
November 26."; when an announcement is showing: "This replaces: <its words>"), **Save**; after it "Saved, not
published.", the comes-down line (spec 6.4) and "Also update your Google profile" (a link, new tab). **Announcement**:
the words (120 letters), "Last day" (date; empty says "It stays up until you take it down."), **Save**, **Take it
down**. A sentence that parses says "Done: closed Friday, December 25. That one didn't use a credit." with **Undo**.

- [ ] Specs first (owner rig and demo; phone and 1280 by keyboard): each screen; one Save, one Undo step; the rows show
  on the page at once; the sentence path in the demo; axe clean. Then implement; lower the ceilings; `report:taps`.
- [ ] First-time owners on jobs 1, 2 and 3; docs (`docs/EDITING.md`: a new part "Hours, closures and announcements",
  "Known limits"; `docs/EDITING-LANES.md`; `docs/SECRETS.md`; AGENTS.md's Worker and architecture lines; STATUS Needs
  Grant: the deploy hook steps); `npm run check`; the suite; the production-build proof; review; the PR.
