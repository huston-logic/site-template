# PR 7 back end (Tasks 1 and 2): report

Status: DONE_WITH_CONCERNS (section 9). Task 3 not started.
Worktree: /home/user/site-template/.claude/worktrees/agent-a9d64baa2cab99f44
Branch: worktree-agent-a9d64baa2cab99f44 (not pushed)

## 1. Commits
- `70f339f` merge of the hours back end. **It had conflicts** in five files (package.json, scripts/finish-build.mjs and its test,
  BusinessDetailsBlock.tsx, try-it/contract.ts), because this branch now also holds PR 1's work. All were "both sides added something";
  I kept both. The coordinator's own merge will meet the same five. The sample page's own `docs` carries no announcement or
  hours extras (`trySamplePage` calls `tryItDocs` without the new `hours` argument): that is for the hours UI task.
- `2bb9043` Task 1: the holiday list, dates in words, the rules.
- `1b04ff8` Task 2: routes, memory, the owner home's card, the setting.
- last commit: a question that cannot be worked out never breaks a page.

## 2. Built
**Task 1** (`src/nudges/`): `holidays.ts` (`HOLIDAYS`, `holidaysBetween`), `dates-in-words.ts` (`datesInWords`), `rules.ts` (`nudgesFor`,
`pickNudges`, types `Nudge`, `NudgeAnswer`, `NudgeFacts`, `NudgeInput`). Pure; today is passed in; no lookbehind regex (old Safari). Top-level names
start with `holiday`/`words`/`nudge`, so they should flatten into one scope with business-facts.ts and special-hours.ts. I did not try the flattening.
**Task 2**: `worker/editor/edit-mode/nudges.ts` (`createNudges`: `list`, `answer`), `nudgeSite` on the draft methods (one read of site and draft),
`GET /owner/edit/nudges`, `POST /owner/edit/nudge`, `POST /owner/nudge`, the card, `lastPhoto` in the draft save path, the setting and its check, budget
scenarios, rig options `nudges: { country? }` and `now: "<ISO>"`.

## 3. Tests
- Written before the code and seen failing: all three `src/nudges/*.test.ts`, `worker/editor/nudges.test.ts`, `scripts/config-rules-nudges.test.mjs`.
  After seeing results I corrected some of those tests' own set-up (holidays filling the slots, pages missing from the rig).
  Written after the code: the owner-page spec's two additions, the budget scenarios, and the two "never breaks" tests in the last commit.
- `npm run check` on the last commit: exit 0 (see the numbers in the hand-off message).
- Full browser suite, port 4826, one run: 838 passed, 120 skipped by their own rules, 0 failed, 15.8 minutes. It ran on `1b04ff8`; the small last edit
  (owner-routes.ts, nudges.ts, one test) landed while it ran, so owner-page.spec.ts was run again afterwards.
- Call budget, cold: GET nudges 5, POST nudge (closed) 7, POST /owner/nudge 7, GET /owner with the card 10. Limit 25.

## 4. Production-build proof
Both builds with `WORKERS_CI=1 WORKERS_CI_BRANCH=main`; build id and chunk names normalised.
- Against my merge commit `70f339f` (what my work sits on): same 75 non-chunk files, all 10 html equal, all 29 scripts and the style sheet equal in content. Only
  `site-version.json` differs (build time).
- Against `c00f0af` (the hours branch): the same, except the style sheet LOSES the no-wrap rule that branch's plan file caused. That comes from the merged main branch, not from this work.
- `npm run check:config` passes; wrangler.jsonc, public/_headers, package-lock.json, both `script.ts` files unchanged.

## 5. For Task 3: exact shapes
### GET /owner/edit/nudges
`{ ok: true, nudges: Nudge[] }` (0 to 2). GitHub down: 400 `{ ok: false, message }`. Switch off: 404. First run on a site writes `nudge:site`.
```ts
type Nudge = { id: string; question: string; note: string; answers: { id: NudgeAnswer; label: string }[]; data?: Record<string, string> }
```
| id | data | answer ids |
|---|---|---|
| `holiday:<holiday>:<year>` | `holiday, date, name` | closed, open, not-now |
| `draft` | `count` | publish, not-now |
| `ended:notice:<endsOn>` | `endsOn` | show ("Take it down"), not-now |
| `ended:event:events/<slug>:<end>` | `name, item ("events/<slug>"), page` | show ("Take it down"), not-now |
| `passed:<page>:<pointer>:<date>` | `page, pointer, date` | show ("Show me"), not-now |
| `hours` | `hours` (lines joined with `\n`, to show under the question) | hours-ok, change-hours, not-now |
| `photos` | `page` | add-photos, not-now |

### POST /owner/edit/nudge
Body `{ id, answer }`. `data` may be sent and is ignored: the Worker works the question out again and uses its own date.
- 200 `{ ok: true, nudges, history, go? }`. For `closed` also the closure route's keys: `count, closure, announced, text, showsHours, changed`.
- 409 `{ ok: false, settled: true, message: "That question is already settled.", nudges }`: not asked now, or not one of its answers. Nothing changed. Draw `nudges`.
- 400 `{ ok: false, message, problems }`: the closure was refused (its own words), or GitHub is down.

`go`: `{ screen?: "changes" | "announcement" | "hours", page?, pointer?, job? }`
| answer | go |
|---|---|
| publish | `{ screen: "changes" }` |
| show, announcement | `{ screen: "announcement", pointer: "settings:notice/text", job: "announcement" }` |
| show, event | `{ page: "/events", pointer: "item:events/<slug>/name" }` |
| show, passed date | `{ page, pointer }` (pointer in the page file) |
| change-hours | `{ screen: "hours", job: "regular-hours" }` |
| add-photos | `{ page, job: "gallery-photos" }` |

An answer with a `go` does not hide its question; it goes when the thing is done.

### POST /owner/nudge (form: `nudge`, `answer`)
303 to `/owner` (done, or already settled), `/owner/edit?job=<job>`, `/owner/edit?to=<page>`, or `/owner/edit` (publish). 400 page "Could not save".
**`?job=` does nothing until PR 3**: today it opens Edit mode on the home page.

### EDITOR_KV
- `nudge:site`: `{ firstSeen, hoursOk?, lastPhoto?, openOn?: ["thanksgiving:2026"] }`, days YYYY-MM-DD, no expiry.
- `nudge:<ownerKey>`: `{ "<nudge id>": "<last hidden day>" }`, 32-day expiry, run-out entries dropped at the next "Not now".

### Rules for the demo and the note
`pickNudges(nudgesFor(input), snoozed, today)`. Leave out `draft` and `facts` for the note. `now` is only for the draft question. The 14-day window is the constant
`NUDGE_HOLIDAY_DAYS`; Task 3's "window of a year" in the demo needs a way in (an optional input field is the small change).
`events` for the note must hold only live events; the note cannot see `_timed.json`, so it should skip events or word them with care (section 6).

## 6. Decisions
- **check:config never refuses `nudges.enabled: true`** because the editor or Edit mode is off. The catalog switch does refuse, but nudges are on by default, so following it
  would make the template itself fail. It follows Edit mode's own rule instead: on by default, does nothing where it cannot run. A country with no list is refused, on or off.
- A site config with no `nudges` key means on, US.
- **Events ask only while the live build still lists them**: a build drops ended events, so "still shows" would be false for ever after for every past event. The Worker checks `/_timed.json` (its own file, no
  outside call); if it cannot read it, it asks. Only events listed on a live page, from the day after they end.
- "One ended or passed at a time" is in `pickNudges`, not `nudgesFor`, so hiding one does not block the others. `nudgesFor` returns all, in order.
- Passed dates left alone: more than a year gone; after "since", "updated", "effective", "opened" and similar; anything in a policy section. A run of days counts as its last day.
  "&"/"and" joins days of one month only. "Sept" is read too.
- Long words are cut to about 60 letters around the date. A page's name is its menu name, "Home", or else its search title, which can be long.
- A question's answer is accepted if the question is true now, even if hidden or below the top two.
- One change reads "Publish it", not the plan's "Publish them".
- "Within 7 days" is literal: on a Thursday, next Thursday's holiday reads "Thursday is ...".
- `lastPhoto` counts an upload put into a photo of a `gallery` section by any path (tap, everywhere, ask, plan). It looks at draft edits only: if PR 6 adds photos inside a new list item's own content, that path must call it too.
- `placesHolding` ("Everywhere") was split so both read the page words through one function, `shownSections`; its answers are unchanged.
- Commits are co-authored as Claude Opus 5.6, not Fable 5.2 as the task said: that is the model that wrote them and what the session's attribution rule says.
- The rig and the test config have questions OFF by default, because the test clock is New Year's Day.

## 7. Owner-facing words (all of them)
Questions: "Today is Thanksgiving. Are you closed?" / "Tomorrow is ..." / "Thursday is ..." / "Thursday, November 26 is Thanksgiving. Are you closed?" / "You have 1 change waiting to be published." /
"You have 3 changes waiting to be published." / "Your announcement ended on December 26 and still shows." / "Your event 'Open house' is over and still shows." /
"Your Home page says 'Open house March 3'. That date has passed." / "Are these hours still right?" / "Got a photo of recent work?"
Answers: "Yes, closed", "No, open as usual", "Not now", "Publish them", "Publish it", "Take it down", "Show me", "Yes", "Change them", "Add photos".
Card heading: "A quick question". Refusals: "That question is already settled."; page title "Could not save".
Notes (for the monthly note): "Thanksgiving is Thursday, November 26, and the site has no different hours for it." / "1 change is waiting to be published." / "3 changes are waiting to be published." /
"The announcement ended on December 26 and still shows." / "The event 'Open house' is over and still shows." / "The Home page says 'Open house March 3'. That date has passed." /
"Nobody has checked the opening hours in six months." / "The gallery has had no new photo in 90 days."
Holidays: New Year's Day, Martin Luther King Jr. Day, Presidents' Day, Memorial Day, Juneteenth, Independence Day, Labor Day, Columbus Day, Veterans Day, Thanksgiving, Christmas Day.

## 8. Files
New: src/nudges/{holidays,dates-in-words,rules}.ts and tests; worker/editor/edit-mode/nudges.ts; worker/editor/nudges.test.ts; scripts/config-rules-nudges.test.mjs.
Changed: package.json (test:worker), site.config.ts, scripts/config-rules.mjs, worker/config.ts, worker/timed.ts (`readMoments` exported), worker/editor/{service,owner-page,owner-routes,test-support,edit-mode-rig,
call-budget-support,call-budget-routes}.ts, worker/editor/edit-mode/{drafts,routes}.ts, tests/a11y/owner-page.spec.ts.

## 9. Concerns
1. **"Yes, closed" on the owner home saves a draft and says nothing.** The card just goes; nobody tells the owner it is not published until the waiting-draft question a day later. The closure could miss the
   holiday. I kept the 303 to `/owner` as asked; I recommend a line there ("Saved, not published.") with a link to publish.
2. An ended announcement is asked about even after a rebuild has taken it off the page, as instructed; "still shows" is then untrue. The events' check would fix it in a few lines.
3. A site with two holidays within 14 days (Christmas and New Year's) uses both places, so a waiting draft is not asked about in those days.
4. AGENTS.md's Worker import list needs `nudges/*.ts` (and `timed/moments.ts`), and its Edit mode paragraph the two routes and keys: Task 4.
5. Not proven: real Workers KV timing, and the card in a browser against the live routes with JavaScript off (the forms are plain HTML and the routes are tested; Task 3's spec covers it).

# Fix round 1

Two commits on the same branch. The new tests in `src/nudges/*.test.ts` and `worker/editor/nudges.test.ts` were written first and seen failing (11 failures), then the code.
The owner-page browser spec's two additions were written after the code. This section replaces sections 5 to 9 above where they differ.

| Finding | Change | Pinned by |
|---|---|---|
| 1 backwards ranges | With no second month, a second number not after the first is no range: the first day stands alone, and only its words are quoted | dates-in-words.test.ts, "a second number that is not after the first is no run" |
| 2 silent replacement | On a site that shows no hours, with an announcement showing (live or in the draft), "Yes, closed" saves nothing and answers `go: { screen: "closure", job: "closure", date }`. The question stays. None showing, or an ended one: one tap saves as before | nudges.test.ts, "where an announcement is showing..." and "an announcement still in the draft counts as showing" |
| 3 redirect targets | `/owner/edit?to=<page>&job=<id>&date=<day>`, each only when the go has it; publish goes to `?job=changes` | "photos: the gallery's page and the job", "an answer that opens something...", "a draft left for a day", and the finding 2 test |
| 4 no word after Yes | 303 to `/owner?saved=draft`; the home shows the line above the questions | "an answer that is done comes back...", "the saved line needs something waiting...", owner-page.spec.ts "the saved line..." |
| 5, 10 ended announcement | `nudgeSite` passes no notice once it has ended unless `/_timed.json` still lists its end; unreadable: not asked | "an ended announcement, only while the live build still shows it..." |
| 6, 11 yearly dates | `datesInWords` also returns `hasYear`; the rule skips a date with no written year | rules.test.ts, "a date with no year is never passed" (both findings' sentences) |
| 7, 8 Origin: null | Not touched, as ruled: `pageHeaders` and the POST guard are as they were. **Until that other branch lands, every answer on the card is a 403 in a real browser** | |
| 9 KV writes | After a saved closure a refused first-day write (or a failed second look at the site) is ignored; a refused "Not now", "open" or "hours-ok" write is a 400 with the sentence below | "a write KV refuses..." |

My own calls in this round:
- **Events follow the same rule as the announcement**: with `/_timed.json` unreadable they are not asked about either (before, they were), because the reason you gave holds for both.
- The saved line shows only when the flag is there AND the draft holds a change, so a kept address never says it falsely. "Once" is done by the page's own script (uploads.js, now also loaded with the line), which takes
  the flag out of the address. With JavaScript off, a reload repeats the line for as long as the draft still has a change, which is still true.
- An offer's last day is not asked about: the offer section (PR 4b) is not on this branch.
- `NudgeSite` gains `showsHours`; the desk's `list` now returns `{ nudges, waiting }`. The JSON of `GET /owner/edit/nudges` is unchanged.

## For PR 3 and Task 3: what the owner home emits
`GET /owner/edit` ignores `job` and `date` today, so until PR 3 these open the page in `to`, or the home page.

| Location | Must open |
|---|---|
| `/owner/edit?job=changes` | the change list, where the owner publishes |
| `/owner/edit?job=closure&date=YYYY-MM-DD` | Closed or different hours, Closed chosen, that day filled in, "say so at the top" on, with "This replaces it." and the words now showing |
| `/owner/edit?job=announcement` | the Announcement screen, at Take it down |
| `/owner/edit?job=regular-hours` | the Hours screen |
| `/owner/edit?to=<page>&job=gallery-photos` | that page, at its gallery's Add photos |
| `/owner/edit?to=<page>` | that page (a passed date, or the events list for an ended event) |

- `changes` and `closure` are NOT in `src/edit-mode/jobs.ts` (its own closure job is `closed-day`), so a check against that file alone would drop them. `date` has to be carried beside the job, or the day is lost.
- The JSON `go` is now: publish `{ screen: "changes", job: "changes" }`; closed over an announcement `{ screen: "closure", job: "closure", date }`; the others as in section 5.
- For `closed`, tell the two outcomes apart by `closure` (saved) or `go` (not saved, open the screen).
- The monthly note cannot read the live build's list, so it should leave out ended announcements and events: pass `notice: null, events: []`.

## Owner-facing words, new or changed
- New, owner home: "Saved, not published. Choose Edit this site to publish it."
- New, refusal: "That wasn't saved. Try again in a moment." (on the owner home under the title "Could not save")
- Changed by the year rule: "Your Home page says 'Open house March 3, 2026'. That date has passed." The plan's example with no year ("Open house March 3") is never asked now. Its note: "The Home page says 'Open house March 3, 2026'. That date has passed."

## Checks
`npm run check` exit 0 on the last commit (2,781 worker and 1,068 script tests). Browser: owner-page.spec.ts only, 76 passed, port 4834. The production-build comparison was not repeated.
