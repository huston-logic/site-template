# Edit mode build 12, PR 1: Tasks 2, 3 (part A) and 4

Status: DONE_WITH_CONCERNS
Worktree: /home/user/site-template/.claude/worktrees/agent-a1eaa8c188438a20f
Branch: worktree-agent-a1eaa8c188438a20f (base c6f565c, not pushed)

## Commits
- 826ad4a feat(edit-mode): the 33 owner jobs as data, with tiers and tap budgets
- 8e7e7aa test(edit-mode): count the taps each owner job takes (npm run report:taps)
- b07c568 feat(scripts): the first-time-owner rig (npm run sim:owner)

## What was built

### Task 2: jobs file
- `src/edit-mode/jobs.ts` (import-free: `Need`, `Job`, `JOBS`), `src/edit-mode/jobs.test.ts`.
- Test failed first (no module), then 4/4 passed.

### Task 3 part A: harness and report
- `tests/a11y/taps/driver.ts`: the counting driver.
- `scripts/tap-surface.mjs`: the in-page readers (see decisions).
- `tests/a11y/taps/scripts.ts`: `closed-day` (throws `CannotDo`), `fix-words`, `swap-photo`; `SENTENCES` for those three.
- `tests/a11y/taps/ceilings.ts`: all 33 ids, `ceiling: null, reason: "not measured yet"`.
- `tests/a11y/tap-budgets.spec.ts`: two driver tests, the ceilings test, one test per job, `trySentence`.
- `scripts/tap-report.mjs` (exports `parseLines`, `rows`, `formatTable`, `main`) and `scripts/tap-report.test.mjs`;
  `report:taps` in package.json; `out-taps/` in .gitignore.
- Results: tap-report test 4/4 (failed first). Spec on mobile: 3 passed, 33 skipped (no sample page yet). Desktop: 36
  skipped. `report:taps` prints 33 rows "not run", exit 0; `--json` prints the data; without a build, one line, exit 1.
- The example scripts and the sentence path were run once through a temporary copy of the spec (deleted, never committed)
  on an `openTryDemo` page (hero, photo-text, faq, closing-cta): closed-day CannotDo; fix-words 4 taps (screens Headline,
  Text, Headline; choices 12, 5, 3); swap-photo 4 taps (Photo, Image, Swap photo; 12, 7, 5); sentence false for all.
  Both then failed with "lower the ceiling from null", as designed. A tap that changes page was followed correctly. These
  are stand-in numbers: measure again on the sample page.

### Task 4: the rig
- `scripts/owner-sim.mjs` (exports `parseArgs`, `parseBody`, `describeHit`, `main`), `scripts/owner-sim.test.mjs` (5/5),
  `sim:owner` in package.json, `out-sim/` in .gitignore.
- Walked by curl on port 4834 against `/?try-it`: start; tap headline (h1, surface Headline, 13 choices); tap Text; tap
  Change the words; type "Warm bread at seven" with replace; tap Done (changes 1); scroll; tap a heading; scroll inside
  the sheet; tap Files; tap "Add a photo or file" (answer had `picked`); back; end done. summary.json: taps 7, backs 1,
  typed 1, changes 1; draft.json held the headline edit and the photo's data URL. Unknown id, duplicate open name and
  missing page each answered with an error. Two sessions ran in parallel.
- The walk found one bug, fixed before the commit: the demo-ready wait used `waitForFunction` with a string, which the
  page's CSP refuses; it now asks in a loop.

### Checks
`npm run check:fast` passed before each commit (2 lint warnings that predate this work, in
`scripts/owner-note-sources.test.mjs` and `scripts/showcase-record.mjs`). `npm run build` passed.

## Decisions
- `scripts/tap-surface.mjs` is new and not named in the briefs: `readSurface`, `readCount`, `readTyping`, `readHit`. Each
  is self-contained because `page.evaluate` sends only its source. The driver and the rig both use it, so what counts as
  a screen or a saved change cannot drift between them.
- `trySentence(page, sentence)` (in the spec) runs in a fresh tab after the taps script. It reads the count, taps the
  first `main [data-hl-f]` to open the sheet, finds the textbox named "Ask for a change" in the dialog, returns false if it
  is not editable (today's demo greys it out), else fills it, taps Send and waits up to 8 s for the count to rise.
- Photo trigger in scripts: `main [data-hl-photo]`. The field mark sits on the box around the `img`, so
  `img[data-hl-f]` finds nothing.
- A screen's title is not counted again while it equals the last one recorded, even if the surface closed in between.
- Choices also count `select` elements.
- `type` waits for a focused box and throws without one; it refuses new lines (the keyboard's return key would be an
  uncounted tap). `pickFile` also accepts a list of files.
- A script that finishes without a saved change fails the test ("script failed"); it is not "cannot be done".
- Table results: "done", "over budget", "cannot be done: ...", "script failed: ...", "not run". A tier 1 job saved by
  one sentence counts as within budget ("; by one sentence").
- The report exits 1 if Playwright failed and wrote no result at all.
- Rig: outside web addresses are blocked; new tabs are closed and logged; the sample photo is the first `.jpg` in
  `public/images/examples/`; `/type` with no box focused types nothing and logs `nothingToTypeInto`; `/scroll` takes
  optional `x`, `y`; `--out` must start with `out-`.

## Exports of tests/a11y/taps/driver.ts
```ts
export type TapResult = { taps: number; screens: string[]; choices: number[]; done: boolean; why?: string; sentence?: boolean };
export class CannotDo extends Error { constructor(reason: string) }
export type FilePayload = { name: string; mimeType: string; buffer: Buffer };
export function samplePhoto(name?: string): FilePayload;            // default "bowl-and-lemons.jpg" from public/images/examples/
export const SAMPLE_PAGE: "/blocks/sample";
export async function demoReady(page: Page): Promise<void>;
export async function openSample(page: Page, browserName: string): Promise<void>;   // goes to /blocks/sample?try-it, waits
export class TapDriver {
  constructor(page: Page);
  tap(target: Locator): Promise<void>;                                             // the only verb that counts, with pickFile
  type(text: string, opts?: { replace?: boolean }): Promise<void>;                 // into the focused box; free
  pickFile(trigger: Locator, file: FilePayload | FilePayload[]): Promise<void>;    // counts the tap on the trigger only
  setDate(input: Locator, value: string): Promise<void>;                           // free ("2026-12-24", "14:30")
  scrollTo(target: Locator): Promise<void>;                                        // free
  saved(): Promise<boolean>;                                                       // count rose since the first verb (waits 5 s)
  result(): TapResult;                                                             // `done` is what the last saved() said
}
```
`tests/a11y/taps/scripts.ts` exports `SCRIPTS: Record<string, JobScript>`, `SENTENCES: Record<string, string>`,
`type JobScript = (d: TapDriver, page: Page) => Promise<void>` and re-exports `CannotDo`. Inside it, `press(page, name)`
is a local helper: a button of the open dialog by exact name.

## How a job script is written
Add it to `SCRIPTS` under the job's id. Use driver verbs for every action, locators rather than page words, and do not
call `saved()` (the spec does). Where today's editor has no way, throw `CannotDo` with the reason.
```ts
"fix-words": async (d, page) => {
  await d.tap(page.locator('[data-block="hero"] [data-hl-f="/title"]').first());
  await d.tap(press(page, "Text"));
  await d.tap(press(page, "Change the words"));
  await d.type("Fresh bread, every morning", { replace: true });
  await d.tap(press(page, "Done"));
},
"closed-day": async () => {
  throw new CannotDo("Opening hours are weekly only: there is nowhere to give one day's hours.");
},
```

## Commands in this container (from the repo root)
Build first (also after any source change; not needed for edits under tests/):

    npm run build

The tap spec, all or one job:

    PW_PORT=4824 PW_CHROME=/usr/bin/google-chrome npx playwright test tests/a11y/tap-budgets.spec.ts --project mobile --trace off
    PW_PORT=4824 PW_CHROME=/usr/bin/google-chrome npx playwright test tests/a11y/tap-budgets.spec.ts --project mobile --trace off -g "job 6,"

The table (PW_CHROME defaults to /usr/bin/google-chrome; results also land in out-taps/results.jsonl):

    PW_PORT=4824 npm run report:taps
    PW_PORT=4824 npm run report:taps -- --json

The rig (run in the background; stop that task when done):

    npm run sim:owner -- --port 4834

    curl -s --noproxy '*' -X POST http://127.0.0.1:4834/start -d '{"name":"hurried-1"}'
    curl -s --noproxy '*' -X POST http://127.0.0.1:4834/tap -d '{"id":"hurried-1-1","x":160,"y":190}'
    curl -s --noproxy '*' -X POST http://127.0.0.1:4834/type -d '{"id":"hurried-1-1","text":"Hello","replace":true}'
    curl -s --noproxy '*' -X POST http://127.0.0.1:4834/scroll -d '{"id":"hurried-1-1","dy":300}'
    curl -s --noproxy '*' -X POST http://127.0.0.1:4834/back -d '{"id":"hurried-1-1"}'
    curl -s --noproxy '*' "http://127.0.0.1:4834/shot?id=hurried-1-1"
    curl -s --noproxy '*' -X POST http://127.0.0.1:4834/end -d '{"id":"hurried-1-1","outcome":"done","note":"..."}'

Use the `id` that `/start` returns (it is the name plus a run counter). `page` in `/start` defaults to
`/blocks/sample?try-it`.

After measuring: set each number in `tests/a11y/taps/ceilings.ts` (a reason beside every `null` and every ceiling above
budget, none left as "not measured yet"), write the table into spec section 11, run `npm run check:fast`.

## Concerns
1. As soon as `/blocks/sample` exists, the three example jobs run, and fix-words and swap-photo FAIL ("lower the
   ceiling") until ceilings are set. The measuring task must land in the same PR, or CI's `a11y` is red.
2. `trySentence` reaches the ask line by tapping a marked thing. When a tap on words opens the typing card directly
   (PR 2), it must change how it reaches the ask line.
3. `fix-words` assumes the sample hero marks its headline `/title`; `swap-photo` takes the first photo in `main`.
4. `test:worker` in package.json was not touched; I changed only two script lines there.
5. An ignored `out-sim/` with my manual sessions is left in the worktree (a hook blocks `rm -r` there).
6. My first attempt to write this report into the main checkout's `.superpowers/` folder was refused (worktree
   isolation); this file replaces it.

## Fix round 1

Merged `claude/eloquent-gauss-4hb3bn` (fast forward to 3a7cdd4: sample page, 33 scripts, ceilings), `npm run build`.

Fixes (items as numbered by the controller):
1. Driver `expectShown(target, text)`, `expectPhoto(target)` (the last picked file, by its data URL) and, added by me,
   `expectDrafted(text)` (the demo's draft, any `hl-try-draft*` key). The last is needed because new posts, events,
   videos and team members, search text, menu names, new pages, social links and service area draw nothing on the page
   before publishing. `words()`, `photo()` and every typing or picking script assert after the final tap; so does
   regular-hours (the hours show 7:30). A failed proof fails the job ("not done: ..."). Not proven: book-now and
   logo-colors (no typing or picking); hide-and-show already checks its save. A future script that forgets its proof is
   not caught automatically. team-member types "Pastry cook" now ("Baker" was too common to prove anything).
2. `Object.keys(SCRIPTS)` must equal the job ids; the "no script" skip is gone.
3. 404 on `/blocks/sample` fails in one line (`requireSamplePage`); no skip.
4. `sentence: true` on a ceiling entry (none today). The probe runs for such a job or, for every tier 1 job, with
   TAP_REPORT set; a probe that breaks records false. The requirement is asserted even with TAP_REPORT set. The pass or
   fail rules are now pure functions in the new `tests/a11y/taps/judge.ts`, tested in the spec.
5. `lastTitle` is reset when no surface is open (test: close and reopen counts 2). The rig's `summary.screens` still
   lists a reopened screen once (not asked for).
6. `setDate` refuses anything but date, time, datetime-local.
7. Rig: `commandServer` is exported; an `Origin` header or a Host other than `127.0.0.1:<port>` / `localhost:<port>` gets
   403 JSON (test for both, and that no session starts).
Also: four lines of docs/EDITING.md ("Tap budgets") brought up to date ("A job with no script is not run" was now wrong).

Results:
- Tap spec, mobile: first run after fix 1 failed 9 jobs because `expectDrafted` read the wrong key (the sample page has
  its own draft key); fixed. Then three runs in a row after the last change to the scripts: 39 passed, 0 skipped, each.
- `report:taps`: every number equals its ceiling; 7 of 33 within budget, 12 cannot be done. No job only looked done.
  Taps, screens and most choices are the same as spec section 11, so the spec is unchanged. Table:
  `/tmp/claude-0/s/141306131677/scratchpad/table.txt`.
- owner-sim tests 6/6; `npm run check:fast` passed. Runs used PW_NO_CAP=1.
