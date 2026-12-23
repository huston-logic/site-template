# PR 4 back end (Tasks 1 to 5): report

Status: DONE_WITH_CONCERNS (section 9)
Worktree: /home/user/site-template/.claude/worktrees/agent-a5021aa1adc461d61
Branch: worktree-agent-a5021aa1adc461d61 (6 commits on top of 6af7f7a, not pushed). Task 6 not started.

## 1. Built, per task

1. Rules: `src/settings/special-hours.ts`. business.json takes optional `specialHours`; the business details section, the search data, the
   chat change list, docs/BLOCKS.md and docs/blocks.json know it. The /blocks example business has one entry (2099-12-24 to 26).
2. Sentence: `src/settings/closure-sentence.ts`, `parseClosure(sentence, today)`; 68-sentence table test.
3. Announcement: `NOTICE_KEY`, fields `/text` and `/endsOn`, marks in Notice.tsx, draft rules, change rows, the demo's docs.json.
4. Coming down: `src/timed/moments.ts`, `worker/timed.ts`, `out/_timed.json`, `timed: { rebuild: false }`, cron and zone check,
   Connections row, docs/SECRETS.md, `src/timed/*.test.ts` in test:worker.
5. `saveClosure`, `POST /owner/edit/closure`, state keys, the `special_hours` tool, budget scenarios, the rig's fake reply.

## 2. Tests

- `npm run check` on the last commit: exit 0. Worker tests 2,695 pass, 0 fail; script tests 1,052 pass, 0 fail.
- Browser suite, port 4826. The one full run hit the config's own 13-minute `globalTimeout` (shared machine): 516 passed, 0 failed, 304 not
  run. I ran the rest in pieces (mobile in two, desktop-dark, and site.a11y again on desktop). Together: 864 tests listed, 780 passed, 84
  skipped by their own rules, none failed.
- After that full run I changed one class pair (the special hours' divider). `site.a11y` was re-run on desktop, mobile and dark after it.
- Test order, honestly: tests were written alongside each module, not watched failing first. For the draft code (Tasks 3 and 5) the tests
  were written after the code. The existing suite did fail where behaviour changed on purpose, and I updated those tests (section 5).
- Call budget: closure route 5 outgoing calls, an announcement draft edit 5, an ask that sets a closure 16 (limit 25).
- By hand: a build with hours, two closures, an ended one and an announcement: rows, marks, search data and `_timed.json` were right, and
  the current demo opens its sheet on the announcement with no page error.

## 3. Production-build proof

main (b20826d) against this branch, both `WORKERS_CI=1 WORKERS_CI_BRANCH=main`: all 10 html files and every other file equal after
replacing the build id and chunk names; all 30 chunk files equal in content. New file: `_timed.json`
(`{"v":1,"zone":"UTC","next":[]}`). `site-version.json` differs by its build time. wrangler.jsonc and public/_headers unchanged.
**One exception, not from this code:** the style sheet gains `.whitespace-nowrap`, because Tailwind scans docs/ and the plan file
`2026-12-22-edit-mode-build-12-pr4b.md` writes that class name. The equality above was measured with that one plan file moved aside. Any PR
that carries the plan will show the same extra rule.

## 4. What Task 6 needs

### State answer (GET state), new keys
```json
{
  "docs": [ { "key": "settings:notice", "fields": [
    { "pointer": "/text", "kind": "text", "label": "Announcement", "max": 120, "min": 0, "required": false, "value": "" },
    { "pointer": "/endsOn", "kind": "date", "label": "Last day", "required": false, "value": null } ] } ],
  "business": { "facts": { "specialHours": [ { "from": "2026-12-24", "to": "2026-12-26", "closed": true } ] },
                "specialRows": [ { "days": "Thursday, December 24 to Saturday, December 26", "time": "closed" } ] },
  "showsHours": true,
  "google": "https://business.google.com/",
  "timed": { "auto": false }
}
```
- `business` has the draft applied and leaves out ended entries; `specialRows` matches `facts.specialHours` index by index.
- `docs` values are LIVE values, as for every document: lay `draft.edits` on top. An announcement past its last day still has its words here.
- `timed` is in status answers too; `showsHours` and `google` are not. `ingest` in script.ts carries over a fixed list of keys: add those two.
- The announcement is left out on an address with no page and no other document, because script.ts says "This page can't be edited here."
  only when both are missing.

### POST /owner/edit/closure
Body: `{ "entry": {from, to, closed:true} | {from, to, opens, closes} (optional label), "announce": true | {"text": "..."} (optional),
"replaces": {from, to} (optional) }`. `announce: true`, or empty text, uses the standard words. `replaces` is my addition, for Change when the
dates move: it takes the old entry out in the same step.
Answer 200:
```json
{ "ok": true, "count": 3, "closure": "closed Thursday, November 26", "announced": true, "text": "Closed Thursday, November 26.",
  "showsHours": false,
  "changed": [ { "page": "settings:business", "pointer": "/specialHours", "label": "Closed Thursday, November 26" } ],
  "history": { "undo": "closed Thursday, November 26", "redo": null, "undoAt": "...", "redoAt": null } }
```
`changed` is empty when all of it was already so (no step is made). A refusal is 400 `{ ok:false, message, problems }`.

### Draft route
- Special hours, whole list (Remove = the list without it, `[]` = none): `{page:"settings:business", pointer:"/specialHours", value:[...]}`
- Words: `{page:"settings:notice", pointer:"/text", value:"..."}`. Take it down: value `""` or `null`.
- Last day: `{page:"settings:notice", pointer:"/endsOn", value:"2026-12-26" | null}`. **Save the words before the last day** on an empty
  announcement, or the date is refused. Two posts are two Undo steps.

### Ask answer
`outcome:"done"`, `changed[].pointer` is the full key (`settings:business/specialHours`, `settings:notice/text`) with NO `page`: the present
tour leaves the page for any other `page` value.

### For the demo
- docs.json has the `settings:notice` entry, and the `facts:business` entry gains `site: { showsHours, google, timed: { auto } }`.
- Flatten in this order in brand-judge.mjs: business-facts.ts, special-hours.ts, closure-sentence.ts (checked: they share one scope, also with
  ai-context.ts). Names: `parseClosure`, `specialHoursProblems`, `currentSpecialHours`, `withSpecialHours`, `formatSpecialHours`,
  `formatDates`, `shortDate`, `closureName`, `closureNotice`, `specialHoursChanges`, `isDay`, `dayAfter`, `SPECIAL_HOURS_MAX`,
  `SPECIAL_LABEL_MAX`.
- The sample page is not in this tree; only the site's own announcement is in docs.json.

### Rig
"closed" = closed a week from today; with "week" = seven days; with "top" = announce too; "open late" = different hours with no times (asks
back). The old two-field reply moved from "closed" to "away".

## 5. Existing tests changed on purpose
edit-mode-docs, edit-mode-docs-acceptance, edit-mode-catalog (the announcement is now always in `docs`); connections (seventh row);
sections-ask (eighth tool); ask-acceptance and edit-mode-ask.spec.ts ("closed" became "away"); blocks-catalog, chrome-view,
showcase-example, try-it-docs, finish-build (new fields).

## 6. Decisions
- Special rows show only when the site shows weekly hours and has a current entry. No hours, no rows.
- Search data carries them only beside `openingHoursSpecification`.
- The file check knows no date (no 400-day or ended rule), so a file that was fine at save never fails a later build or another time zone.
- `formatSpecialHours(entry, today?)`: the year shows only with `today`, when it is another year.
- `EditableDate` is a new kind for documents only (`EditableDocField`); page fields keep their type.
- New words over an announcement whose last day has passed also clear that day, or they would never show. Taking back the first words of a
  new announcement takes its last day back. While a take-down publishes, a new announcement starts from no last day.
- One change row per edit: several closures in one draft share a row, joined with "; ". Take back takes them all back.
- An event leaves the page one minute after its end (event-time.ts keeps it through that minute), so its moment is end + 1 minute.
- finish-build counts "ahead of now" from when Next finished compiling (`.next/build-manifest.json`), so an end that passes mid-build is listed.
- `_timed.json` lists only live content: draft events and hidden sections give nothing away.
- `rebuild_bad_hook` is logged only when a rebuild is due. `timed.auto` needs a usable hook address, not just a set secret; the Connections row
  goes by presence, as asked. The hook is posted without following redirects.
- `endsOn?: string` added to the block definition type in src/blocks/schema.ts; PR 4b adds the same line.
- Sentences: "Monday to Friday" (may mean every week), "next Friday", "until", a part of a day, "7 to 11pm" and ranges over 60 days are not
  guessed: they go on as ordinary asks. "1 to 5" means afternoon. Feb 29 with none this year or next: "That date doesn't exist."
- Spec 6.3 says a day that could mean two dates asks. The plan limits `{ ask }` to dates that do not exist; I followed the plan.
- Commits are co-authored as Claude Opus 5.6, not Fable 5.2: Opus 5.6 is the model that wrote them, and the session's attribution rule says so.

## 7. New owner-facing words
Refusals: "Pick a real day." / "Pick today or a later day." / "Pick a day no more than a year ahead." / "The last day is before the first day.
Pick a later last day." / "You already have different hours for December 24. Change that one." / "Thursday closes at or before it opens. Pick
a later closing time." / "Thursday needs real times, like 09:00 and 17:00." / "Thursday must be closed, or have an opening and a closing
time." / "You can have at most 30 days off or different hours at a time. Remove one first." / "The name for these days takes up to 40 letters,
in plain words." / "Each entry needs a day, and closed or an opening and a closing time." / "\"x\" is not part of a day off or different
hours." / "The days off and different hours must be a list." / "Write the announcement first, then pick its last day." / "That date doesn't
exist."
Labels and rows: "Announcement", "Last day", "Days off and different hours"; "Closed <days>", "Different hours <days>: <time>", "Took off the
different hours for <days>", "Announcement: <words>", "Announcement: last day <day>", "Announcement: no last day", "Announcement taken down",
"Back to what the site has: different hours / the announcement"; where: "The top of every page"; in a stale message: "your announcement".
Undo names: "closed <days>", "open <days>, <time>", "your days off and different hours", "the announcement", "the announcement's last day",
"took the announcement down", "different hours".
Standard announcements: "Closed <days>.", "Open <days>, <time>."
Ask box: "Done: closed <days>, not yet published." / "The announcement at the top of your site says so too." / "Your site doesn't show opening
hours, so the announcement at the top says it." / "Your site already says that, so nothing changed." / "What time do you open and close on
<days>?"
Connections: "Comes down on its own"; "Announcements, days off, different hours and events leave your site after their last day."

## 8. Not proven here
That the deploy hook starts a build with no Authorization header, that the timer fires, how long a rebuild takes, and how well the real AI
picks dates (everything ran on the fake AI).

## 9. Concerns
1. **The owner's editor cannot flatten TypeScript at run time.** brand-judge.mjs serves only the demo. For the owner's script Task 6 needs
   another way to get `parseClosure` into the browser: a generated, committed string file, or a Worker answer to the sentence.
2. A closure that replaces an announcement with a link keeps that link, by the rule "new words keep the link", so "Closed Thursday" could sit
   beside "See the spring sale". Grant may want a closure to drop it.
3. The review text still says an announcement "comes down at the first publish after that date", which is wrong on a site with the rebuild on.
4. AGENTS.md's import list and architecture lines, docs/EDITING.md and docs/EDITING-LANES.md are not updated (the plan puts them in Task 6).
   The Worker now also reads `settings/special-hours.ts` (allowed by `settings/*.ts`) and `src/timed/moments.ts` (not yet listed).
5. The announcement's mark is an inline span, so on a phone its outline breaks over two lines.
6. The full browser suite passes the 13-minute cap on this busy machine; run it in pieces here.

# Fix round 1

Commits: 1dda70a (findings 2, 3), 91a2141 (finding 4), 30e2c01 (findings 1, 5, 6, 7).
Every new test was run before its fix. All failed for the reason in the finding except the review-text test (5), which first failed because my
test passed an option its helper does not take; I corrected the test and applied the fix together, so it was not seen failing on the old words.

| Finding | Change | Test |
| --- | --- | --- |
| 1 and 7, Take back on the words | The `/endsOn` edit made by the save that set the words (a closure's day, or a passed day cleared) carries `withWords` in the draft, written when it is made and kept through Undo and Redo. Taking back `/text` drops it. A last day the owner set alone stays. If a closure had replaced the owner's own last day, that day comes back. Where there was no announcement before, any last day still goes with the words, as before. | `edit-mode-hours.test.ts`, "taking back the announcement's words" (4 tests: both scenarios, the owner's own day in three orders, Undo and Redo) |
| 2, period words | The listed words and "autumn" are in `CLOSURE_NOT_A_REASON`. An ending of exactly "for the holiday" or "for the holidays" stays a reason. | `closure-sentence.test.ts`, 10 new rows |
| 3, New Year | A run that ends earlier in the year than it starts is tried from last year and from this year. This also fixes the same sentence said on December 31, which the finding did not list. | "a run across New Year that is under way started last year; ..." (today = Dec 31, Jan 1, 2 and 3) |
| 4, demo docs | An announcement past its last day is written to docs.json with empty words and a null last day. | `try-it-docs.test.ts`, "an announcement whose last day has passed is served empty ..." |
| 5, review text | `timedAuto` reaches the change list, and the line follows it. | `edit-mode-hours.test.ts`, "the review says how an announcement comes down ..." |
| 6, Connections | The row uses `comesDownOnItsOwn(config, env)`, passed as a yes or no. `REBUILD_HOOK_URL` is no longer in the watched names. docs/SECRETS.md says so. | `connections.test.ts`, "comes down on its own ..." (trailing slash, query string, other host, empty, missing) |

New owner-facing sentence (review, rebuild on): "The notice shows above the header on every page. Shows through 2026-12-26; it comes down on its
own after that day." With it off the line is unchanged: "... it comes down at the first publish after that date."
Existing sentence, new case (Connections, secret set but not a deploy hook address): "Not set up yet. Huston Logic connects it."

This replaces two statements above: section 6 (the Connections row goes by presence) and concern 3 in section 9 (fixed).

For Task 6: a `settings:notice` `/endsOn` edit in `draft.edits` may carry `withWords`; the browser can ignore it. The demo keeps its own draft,
so its Take back needs the same rule.
