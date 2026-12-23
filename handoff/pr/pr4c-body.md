Needs your eyes: none of AGENTS.md, CLAUDE.md, package.json or README changed. Two new owner sentences, under "Owner words to approve".

Owner note: none (upkeep: three small fixes to the hours and announcement screens that shipped earlier today).

## What changed

A follow-up to #132 (Edit mode build 12, PR 4), from the second round of first-time owners.

- **The closed-words offer reads each sentence.** "Closed Friday. Happy holidays!" now gets "Show Friday, December 25 as closed in your hours too?" (before, only an announcement that was one sentence did). It offers when exactly one sentence reads as a day off; two different days, a sentence saying the shop is open on one of those days, or a "closed" sentence it cannot read give no offer. A date with its year is read, and so is an ellipsis from a phone keyboard.
- **After Yes, the saved line says what happened:** "Friday, December 25 now shows as closed in your hours." then "Saved, not published." One owner could not tell that the hours had changed.
- **Hours keeps its place after Save.** The list no longer jumps back to Monday; the row that changed stays in view with "Saved, not published."

## Why

All nine sessions of the second owner round finished with no wrong tap; these are the three places where an owner still stopped to think.

## Checks

- [x] `npm run check` passes on the final commit (Worker tests 2,852, script tests 1,072)
- [ ] Required checks green on GitHub: `check`, `a11y`, `lighthouse`, `dependency-review`
- In the browser, in CI's font: both hours specs on the final commit (49 passed, 3 skipped by their own rules, 0 failed); the tap budgets and the words sweep on the commit before the review's fixes (89 passed with the hours specs). The whole suite was not run locally for this small change; CI runs it.
- A production build is the same as `main`'s, file by file (compared before the review's fixes, which touched the same files).
- No AI call and no credit: the offer is read by code. It saves only a day off, only after the owner taps Yes.
- One review pass (code, accessibility, security), each finding checked by a second reader: 5 findings, all minor, all fixed.

## Owner words to approve

- "Friday, December 25 now shows as closed in your hours." (several days: "... now show as closed in your hours."), followed by "Saved, not published."

## Placeholders and decisions

- No placeholders.
- The line after Yes stays 8 seconds (two sentences) where other saved lines stay 4.
- A second sentence with "closed" that cannot be read stops the offer, because it may name another day.
- A sentence saying the shop is open on a day inside the closed days stops the offer; so "Closed December 24 to January 2. Open again Monday!" gets none (a Monday falls inside those days).
- A date with its year is now read in the ask line too ("Closed December 24, 2026"), with no AI call and no credit, since it is the same reader.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01AZUwK2CC5U2KD1gi648JTW
