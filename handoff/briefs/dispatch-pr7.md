You are building the in-editor half of "the site asks, the owner says yes" (nudges) for the in-page owner editor ("Edit mode") in the repo huston-logic/site-template: Tasks 3 and 4 of one plan. The rules, the Worker routes, the owner home card, the monthly note's line, the demo's copy of the rules and most docs are finished on a local branch; you replay them and build the line in the editor.

A nudge is a quick question the site asks its owner, written by code, never by AI ("Thursday is Thanksgiving. Are you closed?"). At most two show; "Not now" hides one for 30 days.

## Read first, in this order

1. /tmp/claude-0/s/141306131677/scratchpad/briefs/screens-common.md: the rules every screen builder follows here. It binds you.
2. `docs/superpowers/plans/2026-12-22-edit-mode-build-12-pr7.md`: the header (Global constraints, Review focus) and Tasks 3 and 4. The exact owner words are there; use them verbatim.
3. `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md`, section 8.2.
4. Two reports: /tmp/claude-0/s/141306131677/scratchpad/reports/pr7-backend-report.md (its "Fix round 1" section replaces earlier sections where they differ, and its table "what the owner home emits" lists the job ids) and pr7-note-report.md (the note's line, `window.HLNudges`, the docs).

## Set up

You are in a fresh git worktree at the newest `main` (run `git fetch origin main` and `git merge --ff-only FETCH_HEAD` to be sure; main already holds the hours pull request, whose `saveClosure` the nudges call, and the Quick changes pull request, which reads `#hl-job=`). Then replay this work, in this order: `git cherry-pick 2bb9043 1b04ff8 c34314a 1151d5c d5e3c60 979ba7a d0d571f 443441e` (from the local branch worktree-agent-ad86c40fa1b87aaf6). Resolve conflicts keeping both sides' intent (`owner-page.ts` and `owner-routes.ts` now also hold the Quick changes card and a changed POST guard; `scripts/brand-judge.mjs` conflicts because main has ONE way for shared rules now, `scripts/shared-rules.mjs`: move the nudge rules to it as `HLNudges` and drop the older path). Then `npm ci`, `npm run sync:config`, `npm run check:fast`, and commit. List each conflict and its resolution in your report. Your port is 4845. Screenshots go to /tmp/claude-0/s/141306131677/scratchpad/pr7/shots/.

## What to build (the plan's Task 3, with these decisions)

- Your layer is `worker/editor/edit-mode/layers/nudges.ts` with its demo twin `try-it/layers/nudges.ts` (both exist, empty; the marker `/*HL_NUDGES*/` is already in the script).
- **The line**: one quiet line above the bar, a region named "A quick question" (polite): the first question and its answers as buttons; the second shows after the first is answered. Never while a sheet or the card is open; it does not cover the saved line (one at a time: the saved line first). It can be reached by Tab before the bar. An answer that makes a draft shows "Saved, not published." with **Undo**.
- **Answers that open something** use the editor's own way in: `changes` opens Your changes; `closure` (with its date) opens "Closed or different hours" with the day filled in, Closed chosen and the box ticked, through the function the hours layer exposes for it; `announcement`, `regular-hours` and `gallery-photos` open those jobs as the Quick changes screen does (go to the page first when it is another page).
- **On the owner home** the question card and the Quick changes card must share ONE read of the site (one snapshot per page load, inside the 25-call budget): find where each reads it and make it one. The card sits above "What do you want to do?" and below "Edit this site" on a phone.
- **Back-end items still open, yours to finish** (test first): (a) the Worker's rules must skip an offer whose last day has passed (visitors no longer see it); (b) the holiday window (14 days, a constant in `src/nudges/rules.ts`) becomes a parameter so the demo can use a year and always show one question; (c) the monthly note drops its "Worth a look" line rather than pass 250 words, and never refuses to save because of it.
- **The demo**: the rules run in the tab on the sample page's data through `HLNudges` (check it exists: it is absent with nudges off), with a holiday window of a year so one question always shows; answers change only the tab.
- Docs (the plan's Task 4): `docs/EDITING.md` "The site asks" gains the in-editor line and where each answer leads; `docs/EDITING-LANES.md`; AGENTS.md's Edit mode paragraph (already has the routes and the card: add the line and `HLNudges`).
- **Do not** run first-time-owner sessions and **do not** open the pull request or push: I do those. Stop after `npm run check`, the whole browser suite, the production comparison (with nudges off and Edit mode off nothing differs), and your own look at the pictures (the line with one question and with the second after an answer, "Saved, not published." with Undo, the owner home with both cards at 390 and 1280, the card with JavaScript off).

Report: /tmp/claude-0/s/141306131677/scratchpad/reports/pr7-screens-report.md.
