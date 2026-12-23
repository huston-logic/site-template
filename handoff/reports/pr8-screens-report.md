# PR 8 screens: report

Status: done; not pushed, no PR.
Worktree: `/home/user/site-template/.claude/worktrees/agent-ac07b23dc0644ec9d`, branch `worktree-agent-ac07b23dc0644ec9d`, based on `main` e97f84d. `main` has since moved to 85fb412 (#132, hours); that is not merged here.

Commits after the nine replayed ones (ca540ad to 4a56810):
- 408e406 shared rules as `HLPristine`, one phone sentence, a review writes the draft once
- 22124b5 the check, Before you publish, Ready to publish, demo, specs, docs
- fd00b0d the link-check test reads addresses with `URL`

## Replay: conflicts and how each was resolved
1. 6f69c64, `drafts.ts` `checkShape`: main's owner words kept, the tidying added.
2. 284d2c8, `drafts.ts` imports: main's import block kept, `isPhone` added (removed again later, see Decisions).
3. 2054b80, `AGENTS.md`: main's paragraph kept, `pristine/words.ts` and `pristine/links.ts` added to the import list.
4. b881ade, `drafts.ts`: main's `EditorField` kept, the new `draftWords` code added. It now uses a field's owner word, not its definition label.
- `script.ts`, `routes.ts`, `call-budget-routes.ts` and `brand-judge.mjs` merged by themselves.
- `pristineScript` is gone from `brand-judge.mjs`. `src/pristine/browser.ts` is the shared entry, registered in `scripts/shared-rules.mjs`.

## What was built
- `worker/editor/edit-mode/layers/looks.ts`: the measure pass, the warnings, the three screens. `reviewDraft` and `openReview` moved here from `script.ts`.
- `try-it/layers/looks.ts`: the demo's answers from the tab's memory.
- `script.ts`: only `commitText` (shows the tidied words), `celebrate`, the "It's live." note and undo's intro line changed.
- **Frames proven** on the preview server with the site's real headers, in Chromium: both come up, run no script, and request only the site's own style sheets, fonts and images. The spec asserts this. The copy goes in as nodes, never as an HTML string, because an existing test bans HTML strings in the script.
- All three screens are in the sheet (the side panel on a computer), not the old centred dialog.

## The review's draft writes
The other builder is right: it was true on `main`. `editReview` wrote `editdraft:<ownerKey>` once after dropping the old proposal and again after storing the new one. With the strict fake KV the new test failed first:

    KV PUT failed: 429 Too Many Requests (a second write to editdraft:... in one request)
      write (drafts.ts:1719) <- editReview (drafts.ts:3043) <- postRoute (routes.ts:192)

`edithist:` is not written by a review. Now the draft is written once, in a `finally`, however the review ends. Test: `worker/editor/edit-mode-review-writes.test.ts` (a text change plus a layout change; a second review; a proposal that cannot be stored).

## Owner-facing words, new or changed (for approval)
New:
- "Checking how it looks…", "Skip the check"
- "Before you publish", "Show me", "Publish anyway" ("Keep editing" existed)
- "Fix the link", "Change the description", "Use normal capitals"
- "This headline runs to 5 lines on a phone. Shorter reads better." / "... on a wide screen. ..."
- "This button's words don't fit on a phone." / "... on a wide screen."
- "This button's address doesn't answer: example.com/menu" / "This link's address doesn't answer: ..."
- "This is all capitals. It reads as shouting."
- "This still says [[Hero headline]]."
- "This price is still the example's. Type the real one."
- "New photo, old description. Still right?"
- "Measured at this screen's width only."
- "Looks good.", and read aloud "Looks good. Ready to publish."
- "See the old and new words"; inside it "Headline, old", "Headline, new", "Removed"
- "It takes about five minutes. You can close this."
- Demo: "On your own site, outside links are checked too."

Changed:
- "Review your changes" is now "Ready to publish".
- "Live! Change 1 is on your site." is now "It's live."
- "That doesn't look like a phone number." is now "That doesn't look like a phone number. Use numbers, like 555 0142."
- Undo's intro is now "This takes back your last published change." (its second sentence is gone).
- The review's "N changes. Nothing is live until you publish." line and its Keep editing button are gone; Close is there.

Reused: "Shorten it for me", "uses 1 ask", "Sample", "Working on it", "No shorter version fit. Shorten it yourself, or try again.", and the demo's publish sentence. `docs/EDITING-LANES.md` gained a short paragraph owners may read.

## Decisions where the plan and the code disagreed
- **Shorten it for me is two taps.** It offers up to three versions and the owner picks one, because AGENTS.md says nothing from the AI is saved until the owner picks. The pick is one Undo step.
- **Fix the link** and **Change the description** open the screen that makes the change; only the owner knows the right value. On another page they open that page first. Use normal capitals is truly one tap.
- **Publish anyway** goes to Ready to publish, not straight to a publish: a brand change needs its preview, and the change list is always seen first.
- After a one-tap fix everything is looked at again. If all is quiet, the review opens by itself.
- "Looks good." shows only when everything was really checked, not after a skip, a timeout or a failed check.
- `main` already refused bad phone numbers in `own-rules.ts`, so the back end's second check was removed. `looksLikePhone` and `looksLikeEmail` are gone; `isPhone` and `isEmail` moved to `business-facts.ts`.
- The saved line ("It goes on your site when you tap Publish") is cleared once Publish is tapped.

## Tests
- `npm run check`: exit 0 at 22124b5 (worker 2693 pass, scripts 1062 pass, 0 fail).
- `npm run check:fast`: exit 0 at fd00b0d, same counts. That commit changes one Worker test file only, so the build and the browser suite were not run again after it.
- Whole browser suite at 22124b5: 943 passed, 135 skipped, 0 failed (21.9 min).
- New specs: `edit-mode-looks-good.spec.ts` and `try-it-looks-good.spec.ts`, phone and 1280 by keyboard.
- **Existing tests I changed:** specs that named the old review title, the old "Live!" line and the demo's note in the bar; three Worker assertions for the phone and empty-line sentences. The demo's `HLPristine` test and the two `looksLike` tests went with the code they tested.
- Call budget: the check 23 of 25 (the heaviest route), the review after it 5, the publish after it 13.
- Taps: no job's script includes Publish; `report:taps` passed its 39 tests with every job at or under its ceiling. No ceiling changed. I did not take a separate "before" run.

## Production comparison
Run at 22124b5 against `main` 85fb412:

    { "files": { "base": 105, "head": 104 }, "onlyBase": ["_timed.json"], "onlyHead": [], "differ": [], "staticDiff": {} }

`onlyBase` is not empty. `_timed.json` is a file the design gives to the hours work, and #132 landed on `main` after this branch was cut, so I take it as `main` being ahead. I did not prove that with a run on the merged branch: run it again after the merge.

## Pictures
`/tmp/claude-0/s/141306131677/scratchpad/pr8/shots/`, at 390 by 844, 320 by 700 and 1280 by 800. I looked at montages of every screen: no wrapped button, nothing cut off. The placeholder warning was seen in an earlier set, not the final one. In the last picture run the temporary "It's live." shot at 1280 failed because its made-up page reloads without the editor; that picture is from the run before, and the committed spec for it passes. The broken photo in some pictures is the test's fake upload.

## Concerns
1. Only Chromium was tested. Safari's frames and fonts are unproven; phone-check steps 35 to 37 in `docs/EDITING.md` cover it.
2. Not measured: words in a new part, or a new item, on a page other than the open one. Their words are still checked for capitals, placeholders and prices.
3. The check route sits at 23 of 25 calls. Do not add a call to it.
4. From the back-end report, still unproven on real Cloudflare: a dead full address on the owner's own domain may count as answering.
5. My logs in the shared scratchpad root used plain names (`all.log`, `cf.log`, `p.log`) that another builder could overwrite. The suite's result above is from its own exit code and final summary.
6. fd00b0d was first committed with `check:fast` failing (a misplaced line in the test); I fixed it and amended the local commit after the check passed.

## For the next step
- Merge `main`: expect conflicts in `script.ts` (where `openReview` and `reviewDraft` were removed), `docs/EDITING.md`, `AGENTS.md`, `call-budget-routes.ts` and `shared.generated.ts` (run `npm run sync:config`, do not hand-merge). The review draws its rows with `renderChangeList`, so rows folded there follow. The old and new words match a row by its id `e:<page>|<pointer>`; a folded row shows its `was` and its own text instead.
- Specs: use `toReview(page, touch)` from `edit-sheet-support.ts` to get from Publish to the review.
- Needs your eyes: AGENTS.md (the import list and the Edit mode paragraph), `package.json` (the `src/pristine` tests in `test:worker`), and every word above.
