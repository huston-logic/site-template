# Edit mode build 12: where the run stands (so another session can carry on)

> Working notes for the run itself, kept on the session branch only. Delete this file before PR 9 opens; the record
> that stays is `docs/STATUS.md`. Last written 22 December 2026, 22:20 UTC. Spec and plans: the files beside this one.

## Done and on `main`

- PR 1 (#126): the design, the sample page `/blocks/sample`, tap budgets, `npm run report:taps`, the owner rig.
- PR 4b (#127): four sections (price list, special offer, before and after, We're hiring).
- #130: the owner page's plain forms work from a real browser (`Origin: null` with `Sec-Fetch-Site: same-origin`).
- PR 2 (#131): tap it, change it. A tap acts at once; owner words; limits that help; the hint and the calmer bar; the
  layer markers and the shared rules (`scripts/shared-rules.mjs`). Its first CI run found two real faults, both fixed
  there: the editor depended on one font's widths (the suite now lays text out in CI's font on Linux,
  `tests/a11y/ci-fonts.conf`), and a Space typed in a question (inside a `<summary>`) ended the edit in a newer Chromium.

## Being built now (started 22:16 UTC, each in its own worktree on this machine, nothing pushed yet)

PR 3 screens (Quick changes), PR 4 screens (hours, closures, announcements) and PR 5 screens (lists, price, dates,
reviews). Each builder replays its back end from the branch in the table below onto `main` and builds its editor layer
and demo twin. If this machine is lost, start each again from its back-end branch.

## Built, pushed as work-in-progress branches, not yet in a pull request

Each branch holds finished, reviewed back-end work with passing checks. Replay a branch's own commits onto the newest
`main` with `git cherry-pick`, in the order given. Do not `git merge` them: several were cut before earlier pull requests
were squashed. Where two back ends meet, the named merge commit shows how conflicts were resolved the first time.

| For | Remote branch | Own commits, in order |
| --- | --- | --- |
| PR 3, Quick changes: data, state, owner home card, `?job=` | `feat/b12-pr3-backend` | 4ba7adc 16bbb28 |
| PR 4, hours, closures, announcements, the timer | `feat/b12-pr4-backend` | 8c849bd 9e2fa23 efeb839 cd01492 5346ad0 c00f0af 1dda70a 91a2141 30e2c01 |
| PR 5, lists: whole-item add, change-doc, dates, reviews switch, price | `feat/b12-pr5-backend` | a1b6c7b 8d41686 db496b4 3f9d821 03588df c1ae029 c49129d |
| PR 6, photos, post body, describe, tidy, batch add, files cap | `feat/b12-pr6-backend` (holds PR 5's too; merge f39a014) | 5b18b45 9701792 1836122 e6ffa52 debf1ec 1e4c84f b23ec8a f0a040b 589a470 |
| PR 7, nudges, the note's "Worth a look", demo rules, docs | `feat/b12-pr7-backend` (holds PR 4's too) | 2bb9043 1b04ff8 c34314a 1151d5c d5e3c60 979ba7a d0d571f 443441e |
| PR 8, pristine: words, fit, links, the looks route | `feat/b12-pr8-backend` | 6f69c64 fb73f8a 15224d6 d654170 b972086 cf3f4c8 284d2c8 2054b80 b881ade |

## Order from here

PR 3, 4, 5, then 6, 7, 8 (each: replay its back end on `main`, build its screens as an editor layer with a demo twin,
`npm run check`, the browser suite, the production-build comparison, first-time owners on its jobs, one review pass,
a design critique at 390 and 1440, the PR with "Needs your eyes" and an `Owner note:`, auto-merge queued after the last
push). Then PR 9 from the session branch (plan `...-pr9.md`). PR 6 needs PR 5 on `main`; PR 7 needs PR 4.

## Rulings made during the run that the code does not hold yet

PR 3 screens: the job arrives as `#hl-job=<id>[&date=YYYY-MM-DD]`; the editor reads and removes it. Reserved ids from
the questions card: `changes` (opens Your changes) and `closure` (opens the closure screen with the date). The demo's
`trySite()` drops `jobs`: read them from the site file. The cross-site "Open Edit mode" page must keep a checked `job`
and `date`. Judge from a 390 px picture whether the owner home's card pushes "Edit this site" too far down.

PR 4 screens: the owner's editor gets `parseClosure` through the shared rules; the demo applies the same Take back rule
(words taken back take the last day that came with them); a closure that replaces an announcement clears the old
announcement's link, and Take back restores it.

PR 5 screens: the review form sends `consent` with every save; an offer with no last day needs a row "Give it a last
day"; the event form's Day and Time are date and time boxes; the demo's edit sender passes `null` for a day taken out
(done in PR 2); the four PR 4b sections join the sample page.

PR 6 screens: a draft holds at most 12 new uploaded files (`NEW_FILES_PER_PUBLISH`); a batch cut short prints "One
publish can carry 12 new photos. The first 4 were added. Publish, then add the rest."; a batch where nothing fits is a
refusal, never `added: 0`; a review that also previews a logo or color change must keep its leftover-branch clean-up
inside the 25-call budget (add the scenario); the post screen has Title, Summary, Photo, body; the cut-words line in
the review must not point at a preview Edit mode does not make; the chat tools are not capped (say so in the PR).

PR 7 screens: skip an offer whose last day has passed; the demo needs the holiday window as a parameter; the note
drops its "Worth a look" line rather than pass 250 words; the two owner-home cards share one read of the site; wire
`changes` and `closure`; docs need a sentence on the in-editor line.

PR 8 screens: the looks answer has warnings with no fix: show them without a fix button; the phone refusal reads "That
doesn't look like a phone number. Use numbers, like 555 0142."; a headline or a section with a zero price placeholder
("$00") gets a warning before Publish.

## Things only this run found (write up in PR 9)

- A build in the main checkout reads into every agent worktree under `.claude/worktrees` (15 worktrees: over 12 GB and
  killed). The pre-push hook always builds the main checkout. Remove a worktree when its builder is done; keep four at
  most; one heavy job at a time. Goes into `docs/CLOUD-RUNS.md`.
- The Tailwind compiler scans `docs/` and `tests/`: a class name written there, even inside a test's selector, reaches
  visitors' CSS. The production-build comparison catches it.
- Auto-merge fires the moment the checks pass: push every follow-up before queuing it.
- This session's git access takes branches only (a tag push is refused).
- GitHub lists 3 Dependabot alerts on `main` (1 high) and `npm ci` reports 7 high audit findings: for Grant.
- The usage limit stopped every builder for about four and a half hours (12:00 to 16:38 UTC). For the timing record: the run
  started 07:39 UTC; use `date -u` and GitHub's times, never an estimate.

## For STATUS "Needs Grant" at the end

The deploy hook and `REBUILD_HOOK_URL` per site, then `timed.rebuild: true`; the reviews switch; nudges on and the
holiday country; the design's section 13 calls; real-AI checks for Shorten, Describe and Tidy; the iPhone walk (plan
PR 9, Task 4), including Publish on `/owner` in Safari; the Dependabot alerts; delete the `feat/b12-*-backend` branches
once their pull requests have merged.
