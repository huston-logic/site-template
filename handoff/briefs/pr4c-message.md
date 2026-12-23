Your hours pull request is merged: #132 is on `main`. One small follow-up pull request from the same worktree, from three things the second round of first-time owners showed (all nine sessions finished with no wrong tap; job 1 was done properly by all three through your **Yes** offer, in 4 taps).

## Set up

`git fetch origin main`, then `git switch -c fix/hours-follow-up FETCH_HEAD` (a new branch at the new `main`; your old branch's commits are in `main` as one squashed commit). `npm run sync:config`, `npm run check:fast`.

## What to change (test first)

1. **The offer reads each sentence.** "Closed Friday. Happy holidays!" and "Happy holidays! We are closed this Friday, December 25." get the offer; split the announcement into sentences and offer when exactly ONE of them reads as a day off (two different days off in one announcement: no offer). Table rows for both shapes and for the no-offer cases, in the Worker's sentence tests and the demo.
2. **After Yes, say what happened.** The saved line reads "Friday, December 25 now shows as closed in your hours. Saved, not published." (in the demo: the same first sentence, then the demo's own saved words). One owner could not tell that the hours had changed.
3. **Hours keeps its place after Save.** After Save on the Hours screen, the list stays where it was (the row that changed stays in view) with "Saved, not published." showing; today it jumps back to Monday.

Do NOT change the sentences about what happens after a last day ("It comes down on its own after ...", "After ... it stops showing the next time you publish."): the lists pull request replaces them everywhere with one helper.

## Then

`npm run check:fast` before the commit; then `npm run check`, the hours specs and the tap specs (not the whole suite: say which you ran), and the production comparison (the lists must be empty now, `_timed.json` included, since `main` writes it). One heavy thing at a time; other builders share the machine. End the commit message with the attribution lines your own session's instructions give. Do not push and do not open the pull request.

Report: append "Follow-up (PR 4c)" to /tmp/claude-0/s/141306131677/scratchpad/reports/pr4-screens-report.md with the changes, the tests that pin them, the owner words that changed and the test summary lines. Reply: status, branch, commits, a one-line test summary, concerns.
