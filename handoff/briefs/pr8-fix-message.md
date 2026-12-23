Your "pristine" screens are accepted in shape: I read the report and looked at the pictures, and thank you for proving and fixing the review's double draft write. One fix round before the pull request: the review's findings (four readers, each finding confirmed by a second; the security reader found nothing), what nine first-time-owner sessions showed, and the merge of `main`. Test first, same branch, same worktree. Do not push and do not open the pull request.

## First: bring the branch up to date

`git fetch origin main`, then `git merge --no-edit FETCH_HEAD` (main is 96d1f7c or newer: it now holds the hours, closures and announcement screens in `layers/hours.ts`, a state answer with `timed` and `today`, rows in Your changes that fold what was saved together (`src/edit-mode/day-off.ts`), a changed Business screen, and `_timed.json` in every build). Resolve conflicts keeping both sides' intent, `npm run sync:config`, `npm run check:fast`, commit the merge. Then: the hours pull request's review tests turned the strict one-write check OFF for the review call because of the double write you fixed (`t.kv.strict = false` at three places in `worker/editor/edit-mode-hours.test.ts`): turn it back on and see them pass. Your "Ready to publish" rows must show the folded rows the way Your changes does (one change with its parts under it).

## The first-time owners (9 sessions on your build; all finished; no wrong tap)

A headline then publish: 4, 4, 4 taps. A long headline then publish: 5, 5, 4 (all pressed Publish anyway). An all-capitals button then publish: 5, 5, 5 (all kept their capitals, which is their right). What they said:

A. **"I had to press Publish three times"** (6 of 6 who got a warning: Publish, Publish anyway, Publish), and "I thought I had already published". Make it ONE screen before publishing: the bar's Publish runs the check and the review together and opens one screen. With warnings it is titled "Before you publish": the warnings on top (as you built them), then the changes under a small heading "Your changes", then ONE button **Publish anyway** (it publishes) beside **Keep editing**. With no warning it is titled "Ready to publish" with "Looks good." and the one button **Publish**. When a one-tap fix clears the last warning, the title and button change in place. Never more than two presses of a publish button. The review request and the looks request each stay inside 25 calls; say in the report how they run (together or one after the other) and why.

B. **The demo has no end.** After the last Publish in the demo "the panel looked almost the same, with the Publish button still there" (9 of 9). In the demo, the last Publish replaces the screen with a clear end: the title "This is a demo", the line "On your own site, this is where your changes go live, in about five minutes.", and one button **Keep trying things** that closes it. No Publish button on that screen.

C. In the demo the note under **Shorten it for me** read "Sample", which meant nothing to two owners: it reads "shows a sample answer here".

D. **A first-time hint on Publish.** One owner did not know the word ("'Publish' is not a word I use"). When the first change of a session is saved, the bar's Publish button gets a small label above it, in the style of "Tap to change": "Publish puts it on your site". It goes at the next tap, takes no tap, is never read twice by a screen reader (it is the button's description), and never shows again once this owner has published (a flag in the browser's storage). The demo shows it the same way.

## The review

Read /tmp/claude-0/s/141306131677/scratchpad/review/pr8-findings.md (14 findings with scenarios, suggested fixes and the second reader's trace). My rulings where a finding leaves a choice:

- 5: while a one-tap fix is saving and re-checking, the publish button and the other fixes are off and the row says "Checking…"; an answer from an older run never draws over a newer screen.
- 6: "Looks good." shows only when every changed thing was measured. Otherwise no "Looks good." and one quiet line: "Not everything could be checked from this page."
- 7: after **Skip the check** the screen says "You skipped the check." where "Looks good." would be.
- 8: after **Show me**, a quiet line above the bar, "Back to the list" (a button), reopens the screen where it was; it goes at the next tap elsewhere.
- 11 and 12: each warning is a list item; its buttons are described by its sentence and named for their thing ("Show me: Headline “Slow bread…”"); when the screen opens, and after each fix, the count is said ("3 things to look at before you publish", "2 left", "Looks good.").
- 1, 2, 3, 4, 9, 10, 13, 14: as suggested.

## Then

- `npm run check:fast` before each commit. On the final code: `npm run check`, the whole browser suite once (port 4846; `npm run build` first), the production comparison with /tmp/claude-0/s/141306131677/scratchpad/ctl/prodcmp.sh (its base for today's main is already built; every list must be empty), `npm run report:taps`, and fresh pictures (prefix `f1-`, at 390 and 320) of: the one screen with warnings and changes, the same after a fix cleared the last warning, "You skipped the check.", "Back to the list", the demo's end, the hint on Publish. Look at each yourself.
- Keep the CodeQL rule (no host name as a substring, in code or tests): grep your whole diff once more.
- New or changed owner words go in your report's list, word for word.
- One heavy thing at a time; other builders share the machine. End commit messages with the attribution lines your own session's instructions give. Usage is limited: as few turns as the work allows.

Report: append "Fix round 1" to /tmp/claude-0/s/141306131677/scratchpad/reports/pr8-screens-report.md (the merge's conflicts and resolutions; per finding and per item what changed and the test that pins it; the words list; test summary lines). Reply as before: status, commits, a one-line test summary, concerns, the report path.
