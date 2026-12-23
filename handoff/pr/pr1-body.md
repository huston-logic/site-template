Needs your eyes: AGENTS.md (the sample page; three scripts; where the owner jobs live), package.json (two scripts, `report:taps` and `sim:owner`, and one test folder; no dependency), playwright.config.ts (reads `PW_CHROME`, `PW_PORT`, `PW_NO_CAP`; CI sets none). The design for the whole build is in `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md`: please read section 13, "Calls made here, for Grant to check".

Owner note: none

## What changed

Edit mode build 12, "zero learning curve", PR 1 of 9: measure first. No editor screen changes.

- **The design** for the whole build, a code map for builders, and a plan per pull request (`docs/superpowers/`).
- **A sample page**, `/blocks/sample`: one page of a made-up bakery, built from the library's sections with its own header, footer and announcement. `/blocks/sample?try-it` is a full demo of a small business site. It is built and removed with `/blocks` (never in a production build), noindex, and scanned by the a11y run.
- **The 33 owner jobs** as data (`src/edit-mode/jobs.ts`), each with a tier and a tap budget.
- **A tap counter** and `npm run report:taps`: does each job on the sample page at 390 px with touch and counts taps, screens and choices.
- **Budget tests** (`tests/a11y/tap-budgets.spec.ts`): each job has a ceiling (today's number). A later change cannot make a common job slower, and a job that becomes possible must be given its ceiling.
- **A first-time-owner rig**, `npm run sim:owner`: a simulated owner gets one sentence and screenshots, and taps by picture alone.

## Why

Grant's brief of 22 December: an owner who has never seen the editor should make the common changes on a phone without one wrong tap. This PR records where the editor stands today, so every later PR can be held to a number.

**Today (measured on `main`):** 21 of the 33 jobs can be done; 7 meet their budget; none of those is a tier 1 job. Changing a headline takes 4 taps, a photo 4, the phone number 3; a closure, an announcement and a price cannot be done.

**First-time owners on today's editor** (three personas, eight jobs, 24 sessions): nobody could change the hours (0 of 3); all three tapped the announcement first for a closure and were told Huston Logic changes it; adding a team member took 13 to 18 taps and a question 8 to 21. The table is in the spec, section 10.1.

**The faults of 21 December:** 2, 3 and 6 reproduce here as described. 1 is partly here (a pill that points at nothing). 4 and 5 are this repo's code, though the words seen were the port's. Details in the spec, section 2.

## Checks

- [x] `npm run check` passes
- [ ] Required checks green on GitHub: `check`, `a11y`, `lighthouse`, `dependency-review`
- A production build is unchanged: every page, script and style file is the same as `main`'s (the sample page is not in it).
- The tap spec gave the same numbers three runs in a row.
- One review pass (code, accessibility, security) on the whole branch; findings fixed.

## Placeholders and decisions

- Calls made in the design are listed in the spec, section 13 (for example: a scheduled rebuild through a deploy hook, not the edge; typing past a limit is allowed and Done explains).
- The sample page's two posts link to post pages that do not exist (it is never in a production build).
- On the sample page a tap on the hours still says they cannot be changed; PR 4 opens them.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01AZUwK2CC5U2KD1gi648JTW
