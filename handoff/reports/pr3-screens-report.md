# PR 3 (Quick changes), Tasks 3 and 4: the screen

Status: done, with one design deviation to approve (the first item under Decisions). Not pushed, no pull request.
Worktree: /home/user/site-template/.claude/worktrees/agent-a04449c4f9b7c17dd
Branch: worktree-agent-a04449c4f9b7c17dd (on main e97f84d)
Commits:
- c080e80 feat(edit-mode): what a site can do, and where each job goes (replay of 4ba7adc)
- c5cacd3 feat(edit-mode): Quick changes in the state answer, the demo's files and the owner page (replay of 16bbb28)
- e8c3c87 feat(edit-mode): the Quick changes screen, the job from the owner home, and the demo
- 7152ce6 fix(edit-mode): the bar stays one row with no change, the sheet's stacking says what is painted, specs match the new names

## Replay
One conflict, `tests/a11y/owner-page.spec.ts`: main added the real-server form tests where Task 2 added the Quick changes card tests. Kept both. `npm ci`, `sync:config` (nothing changed), `check:fast` passed.

## Built
- `layers/quick.ts` and its demo twin; in `script.ts`: the bar button, `openSheet(ctx, "quick")`, `ingest` keeps `jobs`, More's tiles moved into `moreTiles(ctx, body)` (used by More and Quick changes), a `z-index` on the sheet.
- The screen; every kind of `go`, also across pages; `#hl-job=` (job ids, `list`, `changes`, `closure` with `date`); More from a thing starts with Quick changes; the demo gets `jobs` through a wrapper on its `api`.
- The cross-site page keeps a checked `job` and `date` (Worker test added).
- Owner home: "Edit this site" first and full width, the card with four jobs and More (`CARD_JOBS` 6 to 4), then the other three tiles (three across at 1280).
- Specs `edit-mode-quick.spec.ts`, `try-it-quick.spec.ts`; a Quick changes case in the words sweep; job scripts 19, 23, 24, 25, 32, 33.
- Docs: EDITING.md (new part "Quick changes"), EDITING-LANES.md, AGENTS.md, spec section 11 column "After PR 3".

## Owner-facing words (new or changed, word for word)
- Bar button: "Quick changes" (was "More"). Also the first row of More.
- Screen title: "What do you want to do?"
- Ask box placeholder: "Say it in a sentence…"
- "More things you can do"
- "Everything else"
- "Tap the words you want to change."
- "Tap the photo you want to change."
- "Tap the price you want to change."
- "Tap the button you want to change."
- "Tap the part of the page you want to hide."
- From Task 2: the card heading "What do you want to do?", its link "More"; ask fill-ins (trailing space) "Put an announcement at the top that says ", "Stop bookings on these days: ", "Change the gift card amounts to "
- Job words, shown as buttons for the first time (verbatim from jobs.ts):
  "We're closed or have different hours for a day"; "Change our regular hours"; "Put an announcement at the top of the site"; "Fix or change some words"; "Swap a photo"; "Change a price"; "Change our phone, email or address"; "Add photos of recent work"; "Add a review"; "Add, change or remove a service"; "Add or remove a team member, or change a bio or photo"; "Run a special offer with a last day"; "Add a question and answer"; "Write a post or some news"; "Add an event"; "Change something on our menu or price list"; "Change a button's words or where it goes"; "Change where \"Book now\" goes"; "Change our social media links"; "Add a video by its link"; "Replace a PDF, such as a menu or a form"; "Hide part of a page for the season, then show it again"; "Change the towns or areas we serve"; "Rename, add or reorder a menu link"; "Make a new page"; "Change the story about us"; "Turn \"We're hiring\" on or off"; "Add a before and after pair of photos"; "Stop bookings on some days"; "Change a piece for sale or its price"; "Change the gift card amounts"; "Change our logo, colors or look"; "Change how a page shows in search results"

## Tap numbers (after PR 2 → now)
19: 4→4. 23: 4→4. 24: 4→4. 25: 6→6 (budget 4). 32: 3→3. 33: 4→4. All others unchanged. 13 of 33 within budget. No ceiling lowered (none got shorter), none raised. The "over" reason text for new-page was updated to its new path.

## Decisions where the plan and the code disagreed
1. **"Everything else" is a heading with today's tiles (and Send this to Huston Logic) under it, not a plain row that opens More.** With a row, Style is Quick changes, Everything else, Style, a look = 4 taps against a ceiling of 3, and raising a ceiling is not allowed. With the tiles on the screen it stays 3, and nothing from the bar is further away. Picture: shots/390-04-list-end.png. To go back to a row is a few lines in quick.ts, but the logo-colors ceiling would then have to be 4.
2. Menu and search-text jobs open the "This page" form at "Name in the menu" / "Title for search" (3 to 4 taps). Via Switch page's list, menu would be 5 (ceiling 4). A page that is not in the menu gets Switch page instead.
3. Add for a list opens the New screen focused on the list's row (as the plan says). Add for a team member, post, event or video opens its short form. Add a review opens the reviews' part of the page (nothing can be added yet).
4. Phone only (max 430 px): the bar's buttons have 8 px side padding, so "Quick changes", "No changes yet", "Exit" stay one row at 375 and 390. At 320 it is two rows.
5. `dialog.sheet` got `z-index:2147483002`. It changes nothing on screen (a modal dialog is already on top), but axe judges stacking by z-index and read the wider bar button as covering an ask chip.
6. Specs that matched the count with `/changes$/` now match `/\d+ changes?/` ("Quick changes" matched too). The owner card test tabs from "Edit this site" into the card.

## Tests (on the last commit)
- `npm run check`: exit 0 (lint: 0 errors, 2 warnings in files not touched here).
- Whole browser suite, `PW_PORT=4841 PW_CHROME=/usr/bin/google-chrome PW_NO_CAP=1 npx playwright test --trace off`: 945 passed, 137 skipped, exit 0. (The first run had 21 failures; decisions 4 to 6 are the fixes.)
- `npm run report:taps`: the numbers above (run before the last padding and z-index fix; the tap budget specs passed in the final suite).

## Production comparison (`prodcmp.sh <worktree> pr3screens`, at 7152ce6)
```
{ "files": { "base": 104, "head": 104 }, "onlyBase": [], "onlyHead": [], "differ": [], "staticDiff": {} }
```
(The script leaves a production build in out/; run `npm run build` before any browser spec.)

## Screenshots
/tmp/claude-0/s/141306131677/scratchpad/pr3/shots/ (390, 320, 1280). I looked at the bar, the list, the job screens and the owner home. The demo shots of the bar were taken before the padding fix; `*-owner-bar-*.png` show the final bar.

## Concerns (for the first-time-owner runs and Grant)
1. **Long job buttons take two lines** at 390 and 320, which breaks the "no label wraps" rule. The words are fixed; the sweep allows wrapping for job words only.
2. "Add photos of recent work", services and questions land on the New screen, where the row reads "Item in this list" (or "New ..."), next to "Section" and "Page". Likely to trip a first-time owner until PR 5.
3. The menu job changes this page's menu name only. Another page's name means going there first; adding or reordering links has no screen.
4. Announcement, booking days and gift card amounts go to the ask line. With the ask box off (the template's default), Send answers "That needs the ask box, which isn't on for this site." and offers Send this to Huston Logic: two more taps, and not what the owner asked for.
5. "Add a review" opens a part of the page with no way to add one there.
6. "Change the story about us" rings the words of the current page; it does not go to About.
7. Not done, as instructed: first-time-owner runs, review pass, design critique, push, PR. PR text: "Needs your eyes" includes AGENTS.md and the words above; Owner note: "A Quick changes list takes you straight to the things owners change most."

## For the next builder
- A screen opened from the list gets Back to it through `sh.quickChild` (set by the `showView` wrapper; `quickAdd` sets it by hand after `openSheet`).
- `quickScreen`'s last branch sends `closure`, `hours`, `announcement` and `business` to the Business screen. PR 4 changes it there and in `quickArrive` (`closure`; the date is on `ctx.date`), and changes the jobs' `go`.
- PR 5 replaces the New-screen step in `quickAdd`.
- Layers and the demo script share one scope: a `var` name used in both silently overwrites (a `FACT_LABELS` of mine broke the demo's hours save). Prefix layer names.
- `trySite()` still drops `jobs`; the demo twin adds them to the state answer.

## Fix round, part 1 (the review's 9 findings)

1. Ask-only jobs are not listed: `Capabilities.asks` is false and `jobsFor` leaves out a `go.ask` job (announcement, booking-days, gift-card-amounts). "Add a review" also needs `REVIEW_ADD` (false: no Add exists) as well as the switch. The screen's `quickAsk` is removed (no listed job reaches it). Tests: capabilities.test.ts "a job that could only fill in the ask line...", the sample and starter cases; edit-mode-quick.test.ts; finish-build.test.mjs; both browser specs.
2. A job the order file leaves out is not `doable`; its link opens Edit mode plainly. Test: edit-mode-quick.test.ts "an unknown job, one the site cannot do...".
3. special-offer and price-list-item (and hiring) point only inside their own section and go to its page. Tests: edit-mode-quick.spec.ts "a job about one kind of part rings only that part" and "...goes to the page that has it...". price-list-item has no spec of its own (same table, `QUICK_PARTS`).
4. An add with nothing to add to shows "This part of the page" with one line ("That can't be added here.", or the collection's own reason), "Send this to Huston Logic" and Back. `where` for video prefers a video list. Tests: capabilities.test.ts "a video job goes to a video list..."; spec "an add with nothing to add to says so...".
5. A tile used after a job is where Back returns (`quick.tile` replaces `sh.tile`). Spec "after a tile is used...".
6. catalog-piece is now `go: { screen: "catalog" }` and opens the Catalog screen ("Your pieces"). This also covers the catalog part of finding 3 (nothing is ringed). Test: edit-mode-catalog.spec.ts "Quick changes' piece job opens the Catalog screen...".
7. While the pointing line shows, the page's scroll padding includes it (`fitBody` wrapper). Spec "the pointing line never hides what the keyboard scrolls to" (checks the padding, at 320).
8. The box's name on this screen is "Say it in a sentence". The spec finds it by that name. The same wrapper no longer overwrites an answer's placeholder on other screens.
9. The owner home card's last link reads "More things you can do". Tests: owner-page.test.ts, edit-mode-quick.test.ts, owner-page.spec.ts.

Owner words changed: card link "More" to "More things you can do"; ask box name "Say it in a sentence"; "That can't be added here." (existing words, now also on this screen). No longer shown to an owner for now: the three ask fill-ins, the job words of the announcement, booking days, gift card amounts and Add a review. The owner home's four are now closed-day, regular-hours, fix-words, then the next the site can do.

Tests: `npm run check` exit 0. Touched browser specs (tap-budgets, edit-mode-quick, try-it-quick, owner-page, words-sweep, edit-mode-catalog): 172 passed, 46 skipped, 0 failed. The whole suite, the production comparison and new screenshots wait for part 2.

Part 2 note: the announcement returns by giving its job a `screen` go; `closed-day` and `regular-hours` are wired in `quickScreen` / `quickArrive`.
