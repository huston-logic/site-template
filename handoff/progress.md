# SDD ledger — plan: docs/superpowers/plans/2026-12-22-edit-mode-build-12-pr1.md

Run: Edit mode build 12 (autonomous process run, cloud session, started 2026-12-22 07:39 UTC).
Spec: docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md. Code map beside it.
Branch for PR 1: claude/eloquent-gauss-4hb3bn (session branch). Spec commit c6f565c pushed.

## Rulings
- Ruling: implementers for independent tasks run side by side in separate worktrees (Agent isolation: worktree) —
  docs/CLOUD-RUNS.md allows it and Grant's brief asks for worktrees — cost if wrong: a merge conflict, fixed at merge.
- Ruling: one whole-branch review at the end of each PR (CLAUDE.md "Autonomous runs", PROCESS rule 5); a task review only
  for the risky tasks (PR 1: Task 1 sample page, Task 3 harness) — Grant: spend on review — cost: more agent time.
- Ruling: parallel Playwright runs use PW_PORT (4823 worktree A, 4824 worktree B, 4822 main checkout) and PW_CHROME.
- Ruling: implementer B owns package.json scripts and .gitignore in PR 1 (Tasks 2, 3 scaffolding, 4) so two worktrees
  do not both add lines there; A may add one glob to test:worker.

## Preflight
| Tasks | Produces / consumes | Found |
| --- | --- | --- |
| 1 -> 3 | /blocks/sample?try-it page and marks -> job scripts | scripts written after Task 1 merges (Task 3b) |
| 2 -> 3 | JOBS ids -> SCRIPTS and CEILINGS keys | same worktree, in order |
| 3, 4 | both add package.json scripts and .gitignore lines | one implementer owns both |
| 1 | test in src/content needs a glob in test:worker | allowed in the task text |
| 5 | docs after 1 to 4 | none |

## Tasks
- Task 1 (sample page): dispatched to implementer A (opus), worktree
- Task 2, 4, 3a (jobs file, owner rig, driver + report + spec skeleton): dispatched to implementer B (sonnet), worktree
- Task 3b (33 job scripts, ceilings, baseline into spec section 11): after A and B merge
- Task 5 (docs, review, PR)

## State at 08:30 UTC (22 Dec)
- Session branch claude/eloquent-gauss-4hb3bn at 3ee9014 (pushed): spec, code map, plans pr1, pr2, pr3, pr4, pr4b; playwright.config.ts reads PW_CHROME and PW_PORT.
- Running (background agents, each in its own worktree, do not re-dispatch):
  - A (opus) aca6dcdd1b684b894: PR 1 Task 1 sample page; report -> task-1-report.md; port 4823
  - B (sonnet) a1eaa8c188438a20f: PR 1 Tasks 2, 3a, 4; report -> task-2-3a-4-report.md; port 4824
  - 4b (opus) a434c399ba38225a7: PR 4b four sections (plan pr4b); report -> pr4b-report.md; port 4825; told: dates US style ("Ends December 26")
- Next: merge A and B into the session branch; dispatch Task 3b (33 job scripts, ceilings, baseline into spec section 11);
  Task 5 docs; review; PR 1. Then PR 2 (plan pr2) on a new branch from main after PR 1 merges.
- PR 4 Tasks 1 to 5 (back end) can start in a worktree when a builder slot frees (4 cores; keep at most 3 builders).
- Plans still to write: pr5 (lists on the page, prices, dates, events, reviews switch), pr6 (many photos, whole post),
  pr7 (nudges), pr8 (pristine, Looks good), pr9 (final owners run, critique, a11y review, STATUS, port list).
- Branch naming: PR 1 uses the session branch; later PRs use claude/b12-<name>-<ts> or feat/<name> (CLAUDE.md) from main.
- Sim owners: scripts/owner-sim.mjs (built by B); personas hurried, cautious, not technical; judge from logs.
- Timing: run started 07:39 UTC.

## 08:50 UTC
- Tasks 2, 3a, 4: complete (commits 826ad4a, 8e7e7aa, b07c568; merged into the session branch as 6fda68a; pushed). Report: /tmp/claude-0/s/141306131677/scratchpad/reports/task-2-3a-4-report.md. Concerns to carry: ceilings must be set in the same PR as the sample page; trySentence reaches the ask line by tapping a marked thing (PR 2 changes it); scripts/tap-surface.mjs is shared by driver and rig.
- Reports: agents in worktrees cannot write into the main checkout's .superpowers; reports go to /tmp/claude-0/s/141306131677/scratchpad/reports/.
- Dispatched: PR 4 back end Tasks 1 to 5 (opus) a5021aa1adc461d61, port 4826, report pr4-backend-report.md. Plans written and pushed: pr1, pr2, pr3, pr4, pr4b, pr5, pr7. Still to write: pr6, pr8, pr9.

## 09:20 UTC
- Task 1 (sample page): merged as 7641e7a; fix round 1 sent to A (aca6dcdd1b684b894): sample frame (tagline, owner, region, menu "Home"), sample posts always, no "[[" on the page. Report: scratchpad/reports/task-1-report.md.
- Task 3b dispatched (sonnet) ab760a2eb7ed624d1, port 4827: 33 job scripts on today's editor, ceilings, baseline into spec section 11. Report: scratchpad/reports/task-3b-report.md.
- Session branch at 1b7664b (pushed): + PW_NO_CAP in playwright.config.ts. Plans pr1 to pr8 (and pr4b) are all written and pushed; pr9 (final) still to write.
- Sim owners workflow script: /tmp/claude-0/s/141306131677/scratchpad/sim/owners-workflow.js (args: port, round, sessions[{persona: hurried|cautious|plain, job, task}]); rig: npm run sim:owner -- --port 4830 (background), curl --noproxy '*'.
- Plan: after A's fix merges, run a BASELINE first-time-owner round on today's editor (jobs 2, 4, 5, 7, 11, 13, 17 x 3 personas) for the before/after table, then Task 5 (docs, review, PR 1).
- My preview server: task bilcfuw2l on port 4822 (main checkout out/).

## 09:40 UTC
- Task 1 fix round 1 merged (ce02d8c): sample frame and posts are its own. Session branch at 9d563c1 (pushed). Trap found: Tailwind scans docs/, a class name in a plan leaked a rule into production CSS; reworded; noted in the code map.
- Baseline first-time-owner round running: workflow wf_3a0f21f1-f0a (task wg0da3qcl), round "base", 24 sessions (jobs 1, 2, 4, 5, 7, 11, 13, 17 x hurried, cautious, plain) on today's editor; rig task b2f16qbap on port 4830; logs under /home/user/site-template/out-sim/base-j<job>-<persona>/.
- PR 1 docs writer (sonnet, docs-writer agent, main checkout, uncommitted edits to docs/EDITING.md, docs/CLOUD-RUNS.md, AGENTS.md): a719487a5d95c7e84. Commit its changes after reading them.
- Still running: 3b ab760a2eb7ed624d1 (baseline taps), 4b a434c399ba38225a7, PR 4 back end a5021aa1adc461d61.

## 10:20 UTC
- Task 3b: complete (commits a04ff27, 6cc1bc3; merged 4e1feb2). Baseline: 21 of 33 jobs doable today, 7 in budget (19, 22, 23, 24, 26, 32, 33), none tier 1. In spec section 11.
- Baseline first-time-owner round done (24 sessions; results /tmp/claude-0/s/141306131677/scratchpad/sim/base-results.json; table in spec 10.1). Sim prompt now says a swipe takes x,y. Rig still running: task b2f16qbap, port 4830 (serves main checkout's out/; rebuild + restart before the next round).
- PR 1 docs committed (34623ec); spec/plan updates 3a7cdd4 (pushed). `npm run check` passes on the branch.
- PR 1 review (code, a11y, security) done; fix round sent: B a1eaa8c188438a20f (harness + rig: fixes 1 to 9) and A aca6dcdd1b684b894 (sample page: fix round 2). After both merge: rerun tap spec + sample spec + full suite, production proof, then open PR 1.
- PR 4b: built (worktree-agent-a434c399ba38225a7); design critique passed (I looked at all shots); review done; fix round 1 sent to a434c399ba38225a7 (zero-amount example prices, no /endsOn mark, words in chrome.ts, nested figures, 320 px, ended stand-in gap, docs, renderer test). Open its PR after PR 1 merges (merge main into its branch first).
- PR 4 back end still running: a5021aa1adc461d61.
- PR 2 briefs written: /tmp/claude-0/s/141306131677/scratchpad/briefs/task-<n>-brief.md (copy of .superpowers/sdd/...-pr2/). PR 2 plan updated with baseline learnings (saved line, Menu button passes through, handle tap, sheet scroll).

## 10:40 UTC
- PR 4b fix round 1 done: ed60f47 on worktree-agent-a434c399ba38225a7 (new: src/blocks/sequence.ts pageSequence; tests/a11y/new-sections.spec.ts; ended stand-in is `hidden`). Ready; open its PR after PR 1 merges.
- PR 2 Task 1 (owner words) dispatched: opus a3a11bbb640c38638, port 4828, report pr2-task-1-report.md. Its worktree branch becomes the PR 2 branch base; later PR 2 tasks start from it (git merge --ff-only worktree-agent-a3a11bbb640c38638).
- PR 1 body drafted: /tmp/claude-0/s/141306131677/scratchpad/pr/pr1-body.md.

## 10:55 UTC
- Sample page fix round 2 merged (f253c70, ff). Production build re-proven identical incl. style sheet.
- PR 4 back end Tasks 1 to 5: complete on worktree-agent-a5021aa1adc461d61 (commits 8c849bd, 9e2fa23, efeb839, cd01492, 5346ad0, c00f0af). Report: scratchpad/reports/pr4-backend-report.md (has the shapes Task 6 needs). Not merged anywhere yet: PR 4 branch = that branch + main after PR 2 merges, then Task 6 (screens).
  - Ruling: a closure that also says so at the top REMOVES the old announcement's link (the plan's "new words keep the link" is for rewording only) — a closure line with an unrelated link would mislead — cost if wrong: one line to flip. Task 6 does it.
  - Task 6 must also: flatten parseClosure into the owner's script (like FREE_SCRIPT), fix the review text "comes down at the first publish after that date" when timed.auto is true.
- Waiting: B a1eaa8c188438a20f (harness fix round), PR 2 Task 1 a3a11bbb640c38638.
- 11:00 UTC: dispatched PR 7 back end Tasks 1+2 (opus) a9d64baa2cab99f44, worktree based on session branch + worktree-agent-a5021aa1adc461d61 (hours back end), port 4826, report pr7-backend-report.md.

## 11:35 UTC
- PR 1 opened: #126 (https://github.com/huston-logic/site-template/pull/126), head 1becebe on claude/eloquent-gauss-4hb3bn; auto-merge (squash) queued; subscribed to its activity. Final local proof: npm run check exit 0; 156 passed / 44 skipped / 0 failed on the affected specs; production build identical to main (104 files; tool: /tmp/claude-0/s/141306131677/scratchpad/ctl/prodcmp.sh <checkout> <label>, base build cached per main sha).
- Tasks 1 to 5 of plan pr1: complete. After #126 merges: `git fetch origin main`, start the next PR branches from origin/main (do not reuse the session branch without restarting it from main).
- Branches waiting for their PRs (each: merge origin/main, rerun check, open PR):
  - PR 4b: worktree-agent-a434c399ba38225a7 (ed60f47), reviewed and fixed. Body to write.
  - PR 4 back end: worktree-agent-a5021aa1adc461d61 (needs Task 6 after PR 2).
  - PR 7 back end: a9d64baa2cab99f44 running (based on PR 4 back end).
  - PR 2: Task 1 running a3a11bbb640c38638; Tasks 2 to 4 go to the SAME agent by SendMessage (keeps script.ts context), then Task 5.
- CLOCK NOTE: the times written above after 08:30 were my estimates and ran ahead. Real time by `date -u`: PR #126 opened at about 09:59 UTC; it is 10:00 UTC now. Use `date -u` for the timing table. CI on #126 started (check, a11y x3, lighthouse, codeql running; dependency-review and change-scope green).

## 10:20 UTC (real clock)
- #126 first CI run: all green except a11y shard 1: sample-page.spec.ts:120 (desktop) pressed Enter before the editor had started. Root cause reproduced locally (hold **/_try-it/pages/*.json two seconds); fix 6d0990d (startDemo waits) pushed; CI re-running. Auto-merge still queued.
- PR 4b branch merged with PR 1 content: head 9c7850d on worktree-agent-a434c399ba38225a7; check passes; production build: pages and scripts identical, CSS +33 rules (all the four sections'). After #126 merges: in that worktree `git fetch origin main && git merge origin/main`, push as branch feat/four-sections (or claude/b12-four-sections-<ts> if refused), open PR with /tmp/claude-0/s/141306131677/scratchpad/pr/pr4b-body.md, add the CSS rules list as a comment (report "Merge with PR 1" section), queue auto-merge.

## 10:35 UTC (real clock)
- PR 1 = #126 MERGED (squash 84d3b64), all required checks green on 6d0990d. Unsubscribed.
- PR 4b = #127 opened from feat/four-sections (head f2bfc0b; local branch worktree-agent-a434c399ba38225a7 tracks it), auto-merge queued, subscribed, CSS rules comment posted. Pushing feat/<name> branches works.
- Repo hook note: guard-bash cannot read shell variables in git commands (it runs `git -C <literal>`): use literal paths, one plain command per call for commits and pushes.
- Next for PR 2: its branch must be based on origin/main (84d3b64). Task 1 agent a3a11bbb640c38638 started from the session branch at 3a7cdd4: when it reports, merge origin/main into its branch (first merge claude/eloquent-gauss-4hb3bn to avoid add/add conflicts, then origin/main; resolve with --ours where the file already holds both).
- 10:40 UTC: dispatched in worktrees from origin/main (84d3b64):
  - PR 8 back end (sonnet) a76f19b61a99f819a: src/pristine/words.ts, fit.ts, links.ts, Worker /owner/edit/looks, draft-route tidy; port 4827; report pr8-backend-report.md.
  - PR 6 back end (opus) a64358127f9248aea: src/pristine/photo.ts, focus.ts, src/edit-mode/post-body.ts, /body document field, JSON 429, ask/describe + ask/tidy routes; port 4829; report pr6-backend-report.md. (Batch add-item waits for PR 5.)
- Running also: PR 2 Task 1 a3a11bbb640c38638 (port 4828), PR 7 back end a9d64baa2cab99f44 (port 4826). #127 CI running (subscribed).
- Back-end branches to merge into their PRs later: PR 4 worktree-agent-a5021aa1adc461d61; PR 7 (a9d64...); PR 8 (a76f...); PR 6 (a643...). All touch drafts.ts/routes.ts/call-budget-routes.ts in different places: expect small merge conflicts when each PR branch merges main.
- 10:50 UTC: PR 7 back end Tasks 1+2 complete on worktree-agent-a9d64baa2cab99f44 (commits 70f339f merge, 2bb9043, 1b04ff8, c34314a). Report: scratchpad/reports/pr7-backend-report.md. For its Task 3 dispatch:
  - Ruling: the owner home shows "Saved, not published. Choose Edit this site to publish it." after an answer that made a draft.
  - Ruling: the "ended and still shows" nudges (announcement, event) are asked only while the site has no automatic rebuild (timed.rebuild off or the secret missing); with it on they are skipped — the thing is already gone from the page — cost if wrong: one condition.
  - `?job=` needs PR 3. check:config does not refuse nudges with the editor off (the template would fail its own check): accepted.
- PR 2 Task 1 complete on worktree-agent-a3a11bbb640c38638 (a72df43, 578c13e, f8cc169, 39cf6ed). Report: scratchpad/reports/pr2-task-1-report.md. Same agent resumed with: (A) merge work branch then origin/main, (B) fix round 1 (owner-worded refusals for button words, photo description, phone, email, missing page, repeated search text, non-https; Undo last change uses owner rows; rows carry `was`), (C) Task 2 the tap flow. Report: pr2-task-2-report.md; shots: scratchpad/pr2/shots/. Then Tasks 3 and 4 go to the same agent (briefs in scratchpad/briefs/).
- 10:40 UTC: dispatched PR 5 back end (opus) ab6ebcd94cb145cf5: worktree = origin/main + 39cf6ed (owner words); plan pr5 Task 1 + src/pristine/price.ts; port 4826; report pr5-backend-report.md.
- Active builders now: PR 2 (a3a11bb..., fix round + Task 2), PR 8 BE (a76f19b...), PR 6 BE (a643581...), PR 5 BE (ab6ebcd...). #127 CI running.

## 10:40 UTC (real clock)
- PR 4b = #127 MERGED (squash 42397e9); all required checks green on f2bfc0b, first run. main = 42397e9.
- Merged so far: #126 (PR 1), #127 (PR 4b). CI time: #126 two runs (about 6 min each), #127 one run (about 6 min).
- Every later PR branch must merge origin/main before its PR (BlockRenderer.tsx now has pageSequence; contrast pair added; chrome.ts has endsWord/endedWord).
- 10:50 UTC: PR 8 back end complete on worktree-agent-a76f19b61a99f819a (6f69c64, fb73f8a, 15224d6, d654170; rebased on main 42397e9). Report: scratchpad/reports/pr8-backend-report.md. For its screens task:
  - Ruling: the owner's editor does not get a copy of the word rules; POST /owner/edit/looks also returns the draft's word warnings (computed in the Worker from the draft's edits); the browser adds only what it measures (fit). The demo uses window.HLPristine.
  - Ruling: no "Save it anyway?" for a phone number (the validator refuses it); the owner-worded refusal stands.
  - The capitals fix must keep a standalone "I" and the business's own name as written (pass the name in).
- PR 6 back end complete on worktree-agent-a64358127f9248aea (5b18b45, 9701792, 1836122, e6ffa52; base 84d3b64, needs main merged). Report: scratchpad/reports/pr6-backend-report.md. For its screens task:
  - Ruling: the post screen has a Summary box (a post needs one): Title, Summary, Photo, body.
  - The body is at docs[n].body in the state answer (not in fields). add-doc for a post takes a whole body and a photo.
- CROSS-CUTTING for every screens task (PR 4 T6, PR 5, PR 6, PR 8): import-free rule modules must reach the OWNER's editor.js too, not only the demo (window.HLPristine etc. come from scripts/brand-judge.mjs at build time). Look at how free-commands.ts gets into EDIT_SCRIPT (FREE_SCRIPT) and build ONE small general way (first screens task to need it: PR 4 Task 6 for parseClosure), then reuse it. Watch minification: a function embedded by toString must not call a renamed module-level helper.

## 11:25 UTC (real clock, approx)
- PR 5 back end complete on worktree-agent-ab6ebcd94cb145cf5 (735caf7 merge, a1b6c7b price, 8d41686 reviews switch, db496b4 Worker, 3f9d821 specs/docs). Report: scratchpad/reports/pr5-backend-report.md (7 owner sentences to check there). For its screens task: an offer with no last day needs a row "Give it a last day" (an empty optional field cannot be tapped); the event form's Day and Time need date and time boxes; "Add a review" must send the tick (consent: true).
- ALL back ends are built: PR 4 (a5021aa...), PR 5 (ab6ebcd...), PR 6 (a643581...), PR 7 (a9d64ba...), PR 8 (a76f19b...). Each on its worktree branch `worktree-agent-<id>`; none pushed.
- Critical path: PR 2 (agent a3a11bbb640c38638: fix round + Task 2 running; then Task 3, Task 4, Task 5).
- PLAN after PR 2 merges: screens tasks in parallel worktrees, at most 3 at once, each = main + its back-end branch: wave 1: PR 4 Task 6 (hours), PR 5 Tasks 3+4 (lists), PR 3 (Quick changes, all tasks); wave 2: PR 7 Task 3, PR 8 Tasks 2 (measure) + 4, PR 6 Tasks 3+4. PRs open and merge in order 3, 4, 5, 6, 7, 8 (each merges main first). Sim-owner round per PR before its PR opens.
- 11:20 UTC: back-end review workflow running (task wp84e5gwl, run wf_b8e5a675-dea): code + security reviewer per back-end branch (pr4be, pr5be, pr6be, pr7be, pr8be), each finding verified by an opus refuter. File lists: scratchpad/review/<key>-files.txt. When it returns: adjudicate, then send confirmed findings to each back-end agent as a fix round (resume by SendMessage: pr4be a5021aa1adc461d61, pr5be ab6ebcd94cb145cf5, pr6be a64358127f9248aea, pr7be a9d64baa2cab99f44, pr8be a76f19b61a99f819a).

## 11:35 UTC (real clock, `date -u`; earlier headings after 10:40 ran ahead of the clock)
- Back-end review workflow returned: 31 findings, all confirmed by the second reader. Lists: scratchpad/review/<key>-findings.md.
- Fix round 1 SENT (SendMessage, same agents, same worktrees/branches), ports 4831-4835: pr4be a5021aa1adc461d61, pr5be ab6ebcd94cb145cf5, pr6be a64358127f9248aea (also told to merge main first), pr7be a9d64baa2cab99f44, pr8be a76f19b61a99f819a. Each appends "Fix round 1" to its report in scratchpad/reports/.
- Rulings in those messages:
  - pr4be: Take back on the announcement's words also takes back the /endsOn that came in with them (link recorded in the draft, not guessed); parser returns null rather than guess; Connections row uses comesDownOnItsOwn; change list words by timedAuto.
  - pr5be: demo ask accepts date fields; change-doc on a review needs consent again when quote or name differs; parsePrice ".50" null.
  - pr6be: body change list shows only the parts that differ AND pullBody capped at 60,000 chars with a "shortened" line; tidy checks the finished post's links against the notes; credits back when tidy's answer is refused (or say why not); AGENTS.md import list.
  - pr7be: backwards "range" = first day only; "Yes, closed" never replaces a showing announcement in one tap (returns go to job `closure`); nudgeTarget = /owner/edit?to=<page>&job=<id>, publish = job `changes` (PR 3 reads ?job=; PR 7 Task 3 wires `changes` and `closure`); owner home line "Saved, not published. Choose Edit this site to publish it."; ended announcement asked only while the live build still shows it (builtMoments; unreadable = do not ask) — REPLACES the earlier timed.rebuild ruling; a date without a year is never "passed"; KV write guards. Findings 7/8 (Origin null) NOT theirs.
  - pr8be: capitals fix keeps "I" and the business name; link checks pool of 5; looks route returns the draft's word warnings; no "Save it anyway?" for phones; AGENTS.md import list.
- Origin-null bug (pre-existing, proven in Chromium with scratchpad/ctl/origin-check.cjs): own fix agent ab7b219815a0d7dc6 (sonnet, worktree from main, port 4827), report scratchpad/reports/fix-origin-report.md. Ships as its own small PR ("fix(editor): the owner page's plain forms are accepted from a real browser") BEFORE PR 7. "Needs your eyes" + STATUS: every plain form on /owner was refused on a real site (Publish/Discard confirm, Withdraw, Undo, Rename/Remove upload); the test rig hid it.
- For the PR 3 dispatch: reserved job ids `changes` (opens the change list) and `closure` (opens the closure screen with a date) come from nudges; GET /owner/edit must carry `to` and `job` together.
- Still running: PR 2 agent a3a11bbb640c38638 (merge onto main, fix round 1, Task 2).

## 17:00 UTC (real clock)
- USAGE LIMIT: every builder (7 at once) and the main session stopped at about 12:00 UTC ("5-hour limit, resets 13:30 UTC"). The user said "Continue" at 16:38 UTC. If a builder fails with a 429 again: note the reset time from the message and schedule a wake with send_later for reset + 5 min, then resume the stopped agents by SendMessage. Keep at most 4 builders at once from here; prefer sonnet for implementers unless the task is the tap flow (script.ts).
- Session branch: merged origin/main (tree = main 42397e9), added docs/superpowers/plans/2026-12-22-edit-mode-build-12-pr9.md (d02b707), pushed. PR 9 opens from the session branch.
- Fix round 1 state:
  - pr5be DONE: 03588df, c1ae029, c49129d; check exit 0; report has "Fix round 1". Notes for the lists screens: demo `tryEditsToSend` reads v.alt on a non-text value, so a day taken out (null) would throw: send null as is; the review form sends `consent` with change-doc every time.
  - pr7be DONE: 1151d5c, d5e3c60; check exit 0; owner-page.spec 76 passed. Report "Fix round 1" has the table "what the owner home emits" (job ids changes, closure&date, announcement, regular-hours, gallery-photos with to=) for PR 3 / PR 7 Task 3. New words: "Saved, not published. Choose Edit this site to publish it."; "That wasn't saved. Try again in a moment." (title "Could not save"). Events also not asked when /_timed.json is unreadable. Monthly note passes notice null, events [].
  - pr6be DONE: b098d7e (merge main), debf1ec, 1e4c84f, b23ec8a; check passes; edit-docs.spec 10/10. Tidy's credits go back when its answer is withheld (readPost returns "stray-address"). For the PR 6 screens task: the cut-words line in Edit mode's review must not point at a preview that Edit mode does not make (check the wording there); AGENTS.md and package.json go on "Needs your eyes"; production-build comparison to repeat on the PR branch.
  - pr4be: commits 1dda70a, 91a2141, 30e2c01 saved; resumed 16:50 to run check + specs + write its report section.
  - pr8be: commits b972086, cf3f4c8, 284d2c8, 2054b80 saved; resumed 16:50 for ruling (a) (looks returns the draft's word warnings) + check + report.
- PR 2 agent a3a11bbb640c38638 resumed 16:50 (Task 2 uncommitted work was intact in its worktree).
- Origin fix: commit 4b07a3d on worktree-agent-ab7b219815a0d7dc6 (agent died after the suite: 840 passed, 126 skipped, 0 failed). I am finishing it: `npm run check` running (log scratchpad/reports/fix-origin-check.log), review-security + review-code dispatched on scratchpad/review/origin-fix.diff. Then push as fix/owner-forms-origin, PR, auto-merge. Other Origin checks (contact, visit, booking, gift cards, try-it ask, /owner/edit/*) are fetch posts from pages with strict-origin-when-cross-origin: not affected.
- GitHub says main has 3 Dependabot alerts (1 high, 1 moderate, 1 low): not this run's to change (upgrades need Grant); list under Needs Grant.
- 17:05 UTC: dispatched PR 3 Tasks 1+2 (sonnet, worktree from main, port 4836): agent a06a8576a46f3420c; report scratchpad/reports/pr3-backend-report.md. Rulings: no script.ts edits; GET /owner/edit carries the job in the fragment `#hl-job=<id>[&date=YYYY-MM-DD]`; accepted ids = doable jobs + `list` + reserved `changes`, `closure`; owner home card `quickCard(jobs)`; reviews switch read through one accessor (false until PR 5's branch merges). Task 3 (the screen) waits for PR 2.
- 17:25 UTC: pr4be fix round DONE: 1dda70a, 91a2141, 30e2c01; check exit 0; 5 touched specs 94/94. Report has "Fix round 1". For PR 4 Task 6 (screens): (1) the owner's editor.js needs parseClosure (build the ONE general way to flatten import-free modules into EDIT_SCRIPT); (2) the demo keeps its own draft: apply the same Take back rule there (words taken back take the last day that came with them); (3) STILL OPEN back-end item: a closure that replaces an announcement must clear the old announcement's link, and Take back restores it; (4) review text for timed auto is done.
- Origin fix: `npm run check` exit 0 on 4b07a3d. Reviews (code + security): nothing important. Review round on a fresh sonnet agent ad324a3aeafca307e (worktree from main + ff-merge of worktree-agent-ab7b219815a0d7dc6; port 4837): doc sentence, test rename, serveOwner catch + status, two hostile-page real-browser tests (no-referrer page on 127.0.0.1; sandboxed frame), rig passes real origins. PR body ready: scratchpad/pr/fix-origin-body.md. When it reports: push its branch as fix/owner-forms-origin, open the PR, queue auto-merge, subscribe.
- 17:40 UTC: pr8be fix round DONE: b972086, cf3f4c8, 284d2c8, 2054b80, b881ade; check passes; 32 specs pass. ALL FIVE back-end fix rounds are done (pr4be, pr5be, pr6be, pr7be, pr8be), each with "Fix round 1" in its report. For the PR 8 screens task: AGENTS.md on "Needs your eyes"; the looks answer has warnings with no fix (address lines, added non-catalog items, business name unreadable): the screen must show a warning without a fix button; ruling: shorten the phone refusal to "That doesn't look like a phone number. Use numbers, like 555 0142." (plain words; list it under Needs your eyes); production-build comparison to repeat on the PR branch.
- 17:55 UTC: PR 3 Tasks 1+2 DONE on worktree-agent-a06a8576a46f3420c: 4ba7adc (capabilities, go), 16bbb28 (state jobs, demo files, owner home card, ?job=). check passes; owner-page spec 72 passed; prodcmp empty. Report scratchpad/reports/pr3-backend-report.md. For PR 3 Task 3/4 (after PR 2 merges; same branch + main):
  - the job reaches the page as `#hl-job=<id>[&date=]` (fragment); the editor reads and removes it;
  - demo: trySite() drops `jobs`: read them from the raw site file / the sample page's own `site`;
  - no Add yet for a testimonial or a single video section: fallback until PR 5;
  - FIX: the cross-site "Open Edit mode" page keeps only `to`: it must keep a checked `job` and `date` too;
  - the owner home reads the site from GitHub on each load (10 of 25 calls): when PR 7's question card merges, both cards must share ONE read (PR 7 Task 3);
  - DESIGN to judge from a 390 px screenshot in PR 3's critique: the card pushes "Edit this site" near the bottom of the first screen (options: Edit this site first, or 4 jobs + More);
  - AGENTS.md import list gains jobs.ts and capabilities.ts (Task 4).
- 18:00 UTC: two PR-2-free tasks dispatched (sonnet, worktrees):
  - PR 6 batch add-item: agent a47b7ccff42e1fd56; branch = pr6be + pr5be merged; port 4838; report scratchpad/reports/pr6-batch-report.md. THIS branch becomes PR 6's back end (it holds pr5be too: open PR 6 after PR 5 merges; merge PR 5's work branch first, then main).
  - PR 7 monthly note "Worth a look" + demo window.HLNudges (brand-judge flatten) + docs/AGENTS.md: agent ad86c40fa1b87aaf6; branch = pr7be + main; port 4839; report scratchpad/reports/pr7-note-report.md. THIS branch becomes PR 7's base for Task 3 (the in-editor line).
- Running: PR 2 (a3a11bb..., Task 2), origin-fix review round (ad324a3..., whole suite), the two above.

## 18:50 UTC (real clock)
- ROOT CAUSE of "Killed" builds in the main checkout (and of slow hook checks all day): `next build` in /home/user/site-template reads into every agent worktree under .claude/worktrees/*/node_modules (seen in /proc/<pid>/fd), so its memory grows with the number of worktrees (15 worktrees: >12 GB, killed; 3 worktrees: 4.4 GB, fine). The pre-push hook always runs `npm run check` in the MAIN checkout, whatever branch is pushed. RULE from here: remove a worktree as soon as its agent is done and its work is committed (`git worktree remove --force <path>`; the branch stays), keep at most 4 worktrees, and never run two heavy jobs at once. Removed 12 finished worktrees at 18:35; all 15 branches `worktree-agent-*` kept. To resume a removed agent's work: fresh agent + `git merge <its branch>`. Write this up in docs/CLOUD-RUNS.md in the last PR.
- Origin fix = PR #130 (branch fix/owner-forms-origin = local worktree-agent-ad324a3aeafca307e, head 5e89ff8): opened 18:40, auto-merge queued, subscribed. check passed; whole suite 844 passed / 126 skipped / 0 failed; real-browser tests saw null+same-origin accepted, null+cross-site refused (no-referrer page and sandboxed frame).
- PR 2 Task 2 DONE (commits 5bd9857, 59ebef1, f86523b, aadb788 merge of main): check:fast passes; suite 864 passed / 0 failed / 126 skipped; prodcmp empty. Ceilings: regular-hours 3->2, fix-words 4->2, swap-photo 4->2, contact-details 3->2, button-words 4->2, about-story 4->2, hide-and-show 4->3, gallery-photos 11->8, services 11->7, question-answer 11->7. Report scratchpad/reports/pr2-task-2-report.md. Screens judged by me: OK in shape.
- PR 2 Tasks 3+4 SENT 18:50 to the same agent (report pr2-task-3-4-report.md; shots t3-*, t4-*). Rulings: bar keeps More until PR 3 (max two rows at 390 and 320; Publish last, the one filled button; demo sentence only on Publish tap); section sheet title "This part of the page" + its heading in quotes, never the block title; no wrapped button labels; Ask chip whole on its own row ("About this headline"); card order Done, Bold, Cancel / "Where it goes: …" for a button; demo `tryEditsToSend` passes null.
- PR 6 batch add-item DONE on worktree-agent-a47b7ccff42e1fd56 (f39a014 merge of pr6be+pr5be, f0a040b batch): check exit 0; 52 spec tests pass. Report scratchpad/reports/pr6-batch-report.md. MUST DO in PR 6: publishing N new photos costs about 13 + N outgoing calls (10 photos: 23): add a budget scenario for a publish with 12 new photos and keep it at or under 25 (batch the blob writes, or cap new photos per publish with one plain line); a batch counts as 1 in the draft's count but each item counts toward the 40-operation publish limit; the row reads "Added 5 photos to Photo gallery" (section title): use the owner's words rule from PR 2 ("This part of the page" / the list's item word) when merged; a missing upload's refusal should name the item; the demo has no batch form yet.
- Still running: PR 7 note/demo-rules/docs agent ad86c40fa1b87aaf6.
- 18:55 UTC: PR 7 note/demo-rules/docs DONE on worktree-agent-ad86c40fa1b87aaf6 (5cc9d33 merge pr7be + main, 979ba7a note line, d0d571f window.HLNudges, 443441e docs + AGENTS.md); check exit 0; prodcmp: only `_timed.json` is new (the hours back end writes it on every build, as the design's section 9 allows). Report scratchpad/reports/pr7-note-report.md. THIS branch is PR 7's base. For PR 7 Task 3: (1) the Worker's nudge code must skip an offer whose last day has passed (visitors no longer see it); (2) the demo needs the holiday window as a parameter (14 days is a constant in rules.ts; the demo wants a year); (3) check window.HLNudges exists before use; (4) the note: if the "Worth a look" line would push the owner's copy over 250 words, drop the line, never refuse the save; (5) docs need a sentence on the in-editor line; (6) one shared site read for the two owner-home cards.
- Worktrees now: main checkout, PR 2's (agent a3a11bb..., Tasks 3+4 running), scratchpad/ctl/base-main. All other work lives on branches `worktree-agent-*` (17 local branches).
- 19:05 UTC: Ruling on the publish budget with many photos: the publish path is NOT changed (one GitHub blob call per new file stays); a draft may hold at most NEW_FILES_PER_PUBLISH = 12 new uploaded files; a batch adds what fits (answer gains why: "list"|"files" and files {held,max}); any other add past it is refused with "One publish can carry 12 new photos and files. Publish what you have, then add this one."; state gains files {held,max}; a budget scenario for a publish with 12 new photos. Agent a874cab920e72b9dc (sonnet, worktree = worktree-agent-a47b7ccff42e1fd56 + its commits; port 4840); report scratchpad/reports/pr6-files-cap-report.md. ITS branch becomes PR 6's back end. Cost if wrong: an owner with more than 12 new photos publishes twice.
- Check PR #130's CI: events arrive by subscription.

## 17:45 UTC (from `date -u`, checked against GitHub's clock: this machine's clock is right)
- TIME CORRECTION: the headings above written as "17:00" to "19:05" UTC were my guesses and ran ahead. Real times: resumed 16:38; PR #130 opened about 17:38. From here, read `date -u` first and write that.
- PR #130: the code scanner noted that the test server put an error's text into the response (tests/a11y/owner-page.spec.ts). Fixed in 3ad7bcf (a fixed sentence in the page, the cause to the test log); lint and typecheck pass; pushed; CI re-running. Scratch checkout of that branch: scratchpad/wt/origin (outside the project; node_modules is a link to the main checkout's).
- Hook note: the repo's Bash hooks cannot parse a heredoc inside `sh -c '...'`: keep heredocs at the top level of the command.
- Running: PR 2 agent (Tasks 3+4), PR 6 files-cap agent a874cab920e72b9dc.

## 17:46 UTC (date -u)
- PR #130 MERGED at 17:44 (squash 46a2bcf): the owner page's plain forms. All required checks were green on 5e89ff8. main = 46a2bcf.
- BUT the merge fired a moment before my follow-up push, so main does NOT hold 3ad7bcf (the test server's error text; the code scanner's medium note on tests/a11y/owner-page.spec.ts line 142 stays open on main until it lands). 3ad7bcf is on local branch worktree-agent-ad324a3aeafca307e (and on the remote branch fix/owner-forms-origin). TO DO: cherry-pick 3ad7bcf into PR 2's branch when it merges main (tell the PR 2 agent in the Task 5 message). Lesson: push follow-ups before queuing auto-merge, or turn auto-merge off first.
- Merged so far: #126 (PR 1), #127 (PR 4b), #130 (owner forms). Every later branch must merge origin/main (46a2bcf): it changed worker/editor/owner-routes.ts (the POST guard), tests/a11y/edit-sheet-support.ts (routeOwner), tests/a11y/owner-page.spec.ts, docs/EDITING.md.

## 17:51 UTC (date -u)
- PR 6 files cap DONE: branch worktree-agent-a874cab920e72b9dc, commit 589a470 on top of f0a040b (batch) + pr6be + pr5be. check exit 0. A publish with 12 new photos = exactly 25 outgoing calls. Report scratchpad/reports/pr6-files-cap-report.md. THIS is PR 6's back-end branch now. Worktree removed.
- For the PR 6 screens brief (same branch): (1) a review that also previews a logo or color change deletes up to 10 leftover preview branches in the same request: with 12 new files and 2+ leftovers it passes 25 (it was already at 25 with 3 photos): limit the leftover-branch clean-up per request to what the budget leaves, with a budget scenario (brand change + 12 new files + 10 leftover branches); (2) a batch where not even the first photo fits must be a refusal with the sentence, never `added: 0` success; (3) a published upload picked again still counts toward 12 (publish makes a call for it): fine; (4) the chat tools are not capped: out of scope, say so in the PR.
- SUBAGENT COMMIT TRAILERS: from now on do NOT dictate the Co-Authored-By line to builders; tell them to end commit messages with the attribution lines their own session instructions give (their model differs from mine).
- Worktrees now: main checkout, PR 2's, scratchpad/ctl/base-main (42397e9; prodcmp's base: rebuild its cache when comparing against the new main 46a2bcf).

## 17:53 UTC (date -u)
- DESIGN RULING (scaffolding goes into PR 2, as "Task 4b", so the six screens PRs do not all edit the same lines):
  - markers in RAW_SCRIPT: /*HL_SHARED*/ first, then after /*HL_ASK*/: /*HL_QUICK*/ /*HL_HOURS*/ /*HL_LISTS*/ /*HL_PHOTOS*/ /*HL_POST*/ /*HL_NUDGES*/ /*HL_LOOKS*/; empty layer files under worker/editor/edit-mode/layers/ and try-it/layers/, spliced from layers/index.ts;
  - shared rules: scripts/shared-rules.mjs (SHARED_RULES list of {global, entry, exports}; reuses brand-judge's flattener) -> `npm run sync:config` writes worker/editor/edit-mode/shared.generated.ts (SHARED_SCRIPT, committed, checked by check:config), spliced at /*HL_SHARED*/ so the owner's editor and the demo get the same `HL*` variables. No Function.toString.
- Ready-to-send files: scratchpad/briefs/pr2-task5-message.md (PR 2's last message: merge main 46a2bcf, cherry-pick 3ad7bcf, Task 4b, Task 5 without sims and without opening the PR; fill "My notes on Tasks 3 and 4" first) and scratchpad/briefs/screens-common.md (rules every screens builder reads; fill "PR 2 interfaces" when PR 2 lands).
- Waiting on: PR 2 agent a3a11bbb640c38638 (Tasks 3+4).

## 18:47 UTC (date -u)
- PR 2 Tasks 3+4 DONE and accepted (commits ebbc3a7, 0a032d2, c4fc8a0, bf48718, a5bb681; report scratchpad/reports/pr2-task-3-4-report.md; shots t3-*, t4-* judged by me: the card with the count, the too-long state with "Shorten it for me", the hint ring "Tap to change", the bar, the saved line, Your changes, "Also in 1 other place", the section sheet "This part of the page" + quoted heading: all good). Suite before the last two commits: 870 passed, 2 failed (one stale line, fixed), 126 skipped; affected specs re-run: 140 passed. prodcmp empty vs 46a2bcf.
- SENT 18:47 to the PR 2 agent: fix notes (button card: Done + Cancel row, then full-width "Where it goes: <page name>" never a bare path; ring label never covers words; bold marks count: document) + merge main 46a2bcf + cherry-pick 3ad7bcf + Task 4b (markers + shared rules mechanism, first use HLWords) + Task 5 (sweep, ceilings, docs) WITHOUT sims and WITHOUT opening the PR. Report: scratchpad/reports/pr2-task-5-report.md; shots t5-*.
- After it reports, MY steps for PR 2: look at t5 shots; first-time owners on jobs 4, 5, 7, 17, 22 (3 personas; build its branch, rig on port 4830); fix round if they trip; review pass (review-code, review-a11y, review-security on the diff vs main) + design critique at 390 and 1440; push as feat/tap-it-change-it; PR body (Needs your eyes: every word in its reports' word lists + AGENTS.md + the group-save change + "Hero"/"Highlights" open call; Owner note from the plan); queue auto-merge only AFTER the last push; subscribe.
- For PR 5's screens brief, from PR 2: `fromChanges(page, name, touch)` helper; `noteSaved` decides which saves show the saved line.

## 18:56 UTC (date -u)
- BACKUPS PUSHED (the git proxy refuses tags; branches work): feat/b12-pr3-backend, feat/b12-pr4-backend, feat/b12-pr5-backend, feat/b12-pr6-backend, feat/b12-pr7-backend, feat/b12-pr8-backend (= the local worktree-agent-* branches listed in scratchpad/briefs/branches.md) and feat/tap-it-change-it (PR 2's branch as of Tasks 1-4; no PR opened yet). Delete the feat/b12-*-backend branches after their PRs merge (or list for Grant).
- In the repo for another session: docs/superpowers/plans/2026-12-22-edit-mode-build-12-run-state.md (session branch e07dfcd, pushed): the branches table with each branch's own commits, the order, every ruling not yet in code, the run's findings, the Needs Grant list. DELETE that file before PR 9 opens.
- Own-commit lists per branch: scratchpad/briefs/branches.md. Ready sim sessions for PR 2: scratchpad/sim/pr2-sessions.json (jobs 4, 5, 7, 17, 22 x 3 personas; rig port 4830).
- Waiting on: PR 2 agent (Task 4b scaffolding + Task 5).

## 19:51 UTC (date -u)
- PR 2 code complete at 19:39: agent's commits 7df4c28 (merge main 46a2bcf), 94d0e8b (cherry-pick 3ad7bcf), 71b907e (notes + layers + shared rules), 115e16c (words sweep), ca380ec (docs, numbers), 1d6ddff (a 1280 fix); mine 84d31e7 (the sandboxed-frame test sends by keyboard and waits for the request: it failed once in the agent's full run, never in 160 runs under load). check passes; suite 883 passed / 1 failed (that test) / 130 skipped; prodcmp empty. 13 of 21 doable jobs meet their budget (was 7). Report scratchpad/reports/pr2-task-5-report.md; shots t5-*.
- FIRST-TIME OWNERS, PR 2 round 1 (15 sessions; rig on port 4830 from PR 2's worktree build; judged from each session's log and draft: every draft holds exactly the asked change):
  | job | baseline taps (hurried, cautious, not technical) / wrong | now taps / wrong |
  | 4 headline | 4,4,4 / 0,0,0 | 2,2,2 / 0,0,0 |
  | 5 swap a photo | 9,9,10 / 2,2,3 | 4,4,4 (saved at tap 2; two more to describe it) / 0,0,0 |
  | 7 phone | 3,3,5 / 0,0,0 | 2,2,2 / 0,0,0 |
  | 17 button words | 4,4,4 / 0,0,0 | 2,2,2 / 0,0,0 |
  | 22 hide a part | not in baseline | 4,5,4 / 1,1,1 (tapped the heading, got the typing card, then More, then "Section") |
  Raw: scratchpad/sim/pr2-round1-output.txt; sessions under <PR 2 worktree>/out-sim/pr2-*.
- FIX ROUND to send to the PR 2 agent once the review workflow (task wh6ocjmdx, run wf_dedff937-e3f: code-worker, code-script, a11y, security + opus verifiers) returns, all in one message:
  1. More opened from a thing inside a part of the page starts with that part's own group: "This part of the page: “Common questions”" + Move up, Move down, Hide, Remove; the "Section" tile goes from More (job 22 becomes 3 taps with no guess).
  2. No letter count under a Phone number or an Email address until it is too long.
  3. After a photo is chosen, under "Does the description still fit?": "It is read aloud to people who can't see the photo."
  4. A sheet title of two lines ("Send this to Huston Logic") must not touch the handle.
  5. The cannot-change sheet's title "Edit" becomes "Top of every page", "Bottom of every page" or "Part of the design".
  6. The review's confirmed findings.
- After the fix round: re-run job 22 x 3 personas; push feat/tap-it-change-it; open the PR (body: scratchpad/pr/pr2-body.md, to write); queue auto-merge AFTER the last push; subscribe.

## 19:55 UTC (date -u)
- PR 2 review pass back (run wf_dedff937-e3f): 16 findings, all confirmed, none refuted, security found nothing. List: scratchpad/review/pr2-findings.md (3 code-worker, 5 code-script, 8 a11y). Important ones: Undo last change can leave out real reversals; the "Also in" offer is inert behind an open sheet; empty status lines are display:none so the saved line may not be read out; the typing card cannot scroll when it is taller than the screen; the sheet blocks pinch and pan; focus does not return to the bar's More.
- FIX ROUND 1 SENT 19:55 to the PR 2 agent (a3a11bbb640c38638): the 16 findings with my rulings + 5 items from the owners round and the pictures (More starts with "This part of the page" group and the Section tile goes; no count under phone/email; the photo line "It is read aloud to people who can't see the photo."; two-line sheet title; cannot-change sheet titled "Top of every page" / "Bottom of every page" / "Part of the design"). Report: scratchpad/reports/pr2-fix-round-report.md; shots f1-*.
- The rig (port 4830) is stopped. After the fix round: rebuild PR 2's worktree normally (the production comparison leaves a production build in out/, which has no sample page), start the rig, re-run job 22 x 3 personas (sessions in scratchpad/sim/pr2-sessions.json), then push feat/tap-it-change-it, open the PR with scratchpad/pr/pr2-body.md (fill the FILL IN parts), queue auto-merge after the last push, subscribe.
- Review workflow for later PRs: scratchpad/review/pr-review-workflow.js (args: key, wt, what, plan, spec, reports, lenses[{key, agentType, diff, scope, focus}]).

## 19:57 UTC (date -u)
- READY TO SEND the moment PR 2 is on main (wave 1, three builders in fresh worktrees; each prompt = the file's whole text):
  - scratchpad/briefs/dispatch-pr3.md (Quick changes screens; sonnet; port 4841; report pr3-screens-report.md; shots scratchpad/pr3/shots/)
  - scratchpad/briefs/dispatch-pr4.md (hours screens; opus; port 4842; report pr4-screens-report.md; shots scratchpad/pr4/shots/)
  - scratchpad/briefs/dispatch-pr5.md (lists screens; opus; port 4843; report pr5-screens-report.md; shots scratchpad/pr5/shots/)
  All three read scratchpad/briefs/screens-common.md first (its "PR 2 interfaces" part is filled in). Wave 2 prompts (PR 6, 7, 8) still to write, from the run-state file's rulings.
- Merge order stays 3, 4, 5: when an earlier one merges, tell the later builders (SendMessage) to merge main, run sync:config, and re-run their checks.

## 20:50 UTC (date -u)
- PR 2 fix round DONE (reported 20:47): commits fbabedb, 99e3836, f90dfe1, b207b31. check passed; suite 906 passed / 134 skipped / 0 failed; prodcmp empty (104 files). All 16 review findings + the 5 owner-round items fixed. Report scratchpad/reports/pr2-fix-round-report.md; shots f1-* (judged: More from a heading starts with "This part of the page" + Move up/Move down/Hide/Remove; the photo line; "Showing your site as it was."). 
- Owners re-run (round pr2b, 6 sessions, drafts checked): job 22 now 3, 3, 3 taps (heading, More, Hide; all three still "guessed More"); job 4 2 taps; job 7 2 taps; job 5 saved at tap 2.
- PR 2 = #131 OPENED 20:50 from feat/tap-it-change-it (head b207b31), auto-merge queued, subscribed. Body: scratchpad/pr/pr2-body.md.
- The owner prompt (scratchpad/sim/owners-workflow.js) now says the site is a practice copy that says "Demo": the demo's own words ("Saved in this demo. Your real site does not change.") confused every owner in rounds pr2 and pr2b; that was the rig, not the editor.
- For PR 5's brief: More's item rows must use the item word ("Hide this question", "Remove this question"; today "Take out this item", "Hide this item") and match the item sheet's **Remove**.
- For the final round (PR 9): owners still guess between Ask and More when they want the whole part; consider "More" -> a clearer word, or the part's group reachable from the card in one tap.
- NEXT: when #131 merges: remove PR 2's worktree; dispatch wave 1 (dispatch-pr3.md sonnet, dispatch-pr4.md opus, dispatch-pr5.md opus), each in a fresh worktree; add to PR 5's prompt the item-word note above.
- 20:51 UTC: wave 2 prompts also written: scratchpad/briefs/dispatch-pr6.md (opus; port 4844; after PR 5 merges), dispatch-pr7.md (sonnet; port 4845; after PR 4 and PR 3 merge), dispatch-pr8.md (opus; port 4846; after PR 2 merges, can run any time). #131's checks running.

## 21:17 UTC (date -u)
- The machine restarted at about 20:53 (uptime was 3 min at 20:56); files, worktrees, branches and the scratchpad survived; background processes did not. A safety-net check-in (send_later, trigger trig_01UURKK6TGuYmJ9GCHRHpT5u, 21:17) exists for #131.
- #131 (PR 2, head b207b31): CI a11y FAILED on four tests that pass here. Systematic debugging (logs via `gh api .../actions/jobs/<id>/logs`; artifacts cannot be downloaded: their host is not allowed):
  - ROOT CAUSE A (proved): the editor's font is `system-ui`: Inter here, DejaVu Sans on GitHub's runners (wider, taller). With FONTCONFIG_FILE=scratchpad/ctl/ci-fonts.conf (maps system-ui/sans-serif to DejaVu Sans) the two phone failures reproduce exactly: edit-mode-tap.spec.ts:110 (photo screen scrolls by 17 px) and taps/words-sweep.spec.ts:113 (the sample chip "Make me an events page tied to my calendar" on two lines).
  - ROOT CAUSE B (not reproducible here in 370 runs: slowed CPU, load, tracing, CI font; fits the evidence exactly): a Space typed in a question (the words sit inside <summary>, src/components/hl/Faq.tsx) activates the summary on key-up in CI's newer Chromium (this machine has Chrome 159); the click reaches onTap, which treats it as a tap outside and calls finishEdit(true). Owner rig result "Do " (edit-mode-tiles.spec.ts:276), demo result "Dodeliver?" (try-it-tiles.spec.ts:210). Firefox does the same.
- FIX ROUND "CI round" SENT 21:16 to the PR 2 agent: A: thing screens take the height their content needs; action buttons never wrap under DejaVu; sample chips may wrap (exempt by kind); tests/a11y/ci-fonts.conf + playwright.config.ts sets FONTCONFIG_FILE on Linux so local = CI; whole suite once under it. B: in onTap a click no pointer started (detail 0) never ends an edit (still prevented); keyup of Space prevented on open words; deterministic tests with summary.click(); look for the same trap in button/label/a/summary. Report: "CI round" appended to pr2-fix-round-report.md; shots f2-*.
- After it reports: look at f2 shots; push to feat/tap-it-change-it (auto-merge is already queued on #131: it merges when the new run is green); watch the run.
- For every later screens builder (add to screens-common.md): the suite lays text out in CI's font on Linux; design for a wider system font; a click with detail 0 is never a tap.

## 22:00 UTC (date -u)
- PR 2 "CI round" DONE (reported 21:58): commits 0fa62f0 (both fixes, the CI font, tests), f69167c (long forms keep half the screen). check passed; whole suite under CI's font 911 passed / 135 skipped / 0 failed; prodcmp empty (104 files). On Linux the suite now uses tests/a11y/ci-fonts.conf (playwright.config.ts); a tap's screen is as tall as its content (up to the screen less 16 px), except a form longer than the screen (hours, a catalog piece), which stays at half height; the sweep measures every screen at 320 too; sample chips (data-sample) may wrap; a click no pointer made never ends an edit or toggles the answer; keyup of Space and Enter held back in open words. The demo test failed on the old build; the owner-rig test was first run with the fix in place. Scan: marked words sit only inside a question's summary and inside links. Report: "CI round" in pr2-fix-round-report.md; shots f2-* (judged: fits in the wider font).
- PUSHED f69167c to feat/tap-it-change-it at 22:00; #131's body updated with the CI findings. Auto-merge still queued. Subscribed. Safety-net check-in at 22:09 (trig_01QvWXY6G1CqDoayFT8cc4HM).
- Known and accepted: a click outside open words made by a screen reader or a script no longer saves them (Done, Enter and a real click do). The local full suite took 13.6 min with the cap lifted (CI splits it in three). WebKit not run.
- NEXT when #131 is green and merged: remove PR 2's worktree, dispatch wave 1 (dispatch-pr3.md sonnet, dispatch-pr4.md opus, dispatch-pr5.md opus). If the Space tests still fail on CI: the theory is wrong; read the logs again (the tests print the page's words) before anything else.

## 22:16 UTC (date -u)
- PR 2 = #131 MERGED at 22:14:06 UTC (squash e97f84d), every check green on f69167c: both lost-keystroke tests and both font tests pass on CI's browser. main = e97f84d. PR 2's worktree removed (branch worktree-agent-a3a11bbb640c38638 and remote feat/tap-it-change-it stay).
- Merged so far: #126 (PR 1), #127 (PR 4b), #130 (owner forms), #131 (PR 2).
- WAVE 1 DISPATCHED 22:16, each in a fresh worktree from main e97f84d, each told to read its dispatch file and screens-common.md:
  - PR 3 screens (Quick changes): agent a04449c4f9b7c17dd, sonnet, port 4841, report scratchpad/reports/pr3-screens-report.md, shots scratchpad/pr3/shots/
  - PR 4 screens (hours, closures, announcements): agent a8ad3b89c487fcf69, opus, port 4842, report pr4-screens-report.md, shots scratchpad/pr4/shots/
  - PR 5 screens (lists, price, dates, reviews): agent a82fba85281f63888, opus, port 4843, report pr5-screens-report.md, shots scratchpad/pr5/shots/
- prodcmp's cached copy of main e97f84d is being rebuilt in the background (task bvqqmids1; output scratchpad/ctl/prodcmp-session.out).
- When a builder reports: look at its pictures; run first-time owners on its jobs (start the rig from its worktree build: `env -C <worktree> npm run build`, then `env -C <worktree> npm run sim:owner -- --port 4830`; Workflow scratchpad/sim/owners-workflow.js); run the review workflow (scratchpad/review/pr-review-workflow.js; write <key>-files.txt and diffs first); one fix round; then push as feat/<name>, open the PR, queue auto-merge AFTER the last push, subscribe. Merge order 3, 4, 5: after each merge tell the later builders to merge main, run sync:config and re-run their checks.
- Wave 2 after that: dispatch-pr8.md (any time a slot is free; opus), dispatch-pr7.md (after PR 3 and PR 4 merge; sonnet), dispatch-pr6.md (after PR 5 merges; opus).
- If a builder fails with a usage-limit error: note the reset time, set a send_later for reset + 5 minutes, resume it then.
- 22:21 UTC: session branch merged main e97f84d, run-state notes updated (07a0325), pushed. prodcmp's cached main e97f84d is ready (scratchpad/ctl/base-out-e97f84d). Owner session lists ready: scratchpad/sim/pr3-sessions.json (jobs 19, 23, 25, 32, 33 x 3) and pr4-sessions.json (jobs 1, 2, 3 x 3); PR 5's list to write once its sample page content is known (jobs 6, 9, 10, 11, 12, 13, 15, 16, 20, 27, 28).

## 23:12 UTC (date -u)
- PR 4 screens DONE (reported 23:11): worktree .claude/worktrees/agent-a8ad3b89c487fcf69, branch worktree-agent-a8ad3b89c487fcf69, 12 commits on e97f84d (9 replayed back-end commits bed7fcc..87fc2d9, 99b0611 in line with main, db65950 open back-end items, 1fcc548 screens/demo/specs/docs). check exit 0; suite 939 passed / 137 skipped / 0 failed; prodcmp: only `_timed.json` is new (allowed); taps: job 1 = 3 (or one sentence; ceiling 3 `sentence: true`), job 2 = 2, job 3 = 2; 15 of 33 jobs within budget. Report scratchpad/reports/pr4-screens-report.md (section 5: owner words incl. 4 not in the plan; section 8: Needs Grant steps for the deploy hook). Pictures scratchpad/pr4/shots/ judged OK (Hours, Closed or different hours, the saved screen with the Google link, the announcement card with Last day).
- Exposes `openHoursJob(name, day)` (closure | hours | announcement) for Quick changes and the nudges; jobs.ts has no `go` on that branch (PR 3 gives jobs 1-3 their go: tell PR 3's builder after PR 4 merges, or the other way round).
- RUNNING for PR 4: review workflow (task w3tu9zz8p, run wf_9cafb9ae-83c; lenses code-worker, code-script, a11y, security; diffs scratchpad/review/pr4-*.diff) and first-time owners (task wtosw2uml, run wf_35d77f93-9a1; round "pr4", jobs 1, 2, 3 x 3; rig task bgdb48wk8 on port 4830 from PR 4's worktree build). The owner prompt now explains date and time boxes (digits typed) and gives today's date.
- Still building: PR 3 screens (a04449c4f9b7c17dd), PR 5 screens (a82fba85281f63888). Safety check-in at 23:17.
- PR order question: PR 4 is ready before PR 3. Merge order 3, 4, 5 was only a plan; PRs 3 and 4 do not depend on each other, so PR 4 may go first; then PR 3's builder merges main and wires jobs 1-3 to openHoursJob.

## 23:14 UTC (date -u)
- FIRST-TIME OWNERS, PR 4 round 1 (9 sessions, drafts checked; raw: scratchpad/sim/pr4-round1-output.txt):
  | job | baseline (hurried, cautious, not technical) | now |
  | 1 closed this Friday | done 3 of 3 but as words elsewhere; taps 6,7,9; wrong 2,3,4 | 3, 3, 4 taps; 0, 0, 1 wrong (a date typed into the year part: the rig's date box). ALL THREE wrote it as the ANNOUNCEMENT with a last day ("We are closed this Friday, December 25, for the holiday." until 2026-12-25); none made a day off in the hours |
  | 2 Saturday closes at 4 | 0 of 3 gave up | 3 of 3 done; taps 6, 6, 4; two did not see the hours on the page (near the bottom) and went More, Business, Hours; the time box did not take the first typing (rig: the tap landed on the PM part) |
  | 3 announcement words | not in baseline | 2, 2, 2 taps; 0 wrong |
- What tripped or worried them: "After December 25 it stops showing the next time you publish" (all three read it as "I must come back"); "Last day" (last day of what?); "2 changes" for one thing done; the hours not found without scrolling.
- FIX ROUND items for the PR 4 builder (send with the review's findings, one message):
  1. Announcement words that read as a closure offer the real thing: after Done, one quiet line above the bar "Show Friday, December 25 as closed in your hours too?" with **Yes** (saves the day off through saveClosure; sets the announcement's last day to that day if it has none). The sentence reader must take "this Friday", "Friday, December 25", "We are closed this Friday, December 25, for the holiday." (weekday and date must agree, else no offer).
  2. The card's "Last day" becomes "Show until".
  3. One owner action is one change: the bar's count and Your changes fold the parts saved together (words + last day; day off + words + last day) into one row with its parts under it; Take back on it takes all.
  4. The rig (scripts/owner-sim.mjs): Type into a date or time box sets the whole value wherever the tap landed (a phone shows wheels).
  5. Keep "After December 25 it stops showing the next time you publish." for a site without the timer (it is true); STATUS recommends the timer on every client site, and the nudge "Your announcement ended and still shows" covers the rest.
- Job 2's discoverability is PR 3's (Quick changes: "Change our regular hours" one tap from the bar).
- Rig stopped. Waiting on PR 4's review workflow (task w3tu9zz8p).

## 23:15 UTC (date -u)
- PR 4 review back (run wf_9cafb9ae-83c): 16 findings, all confirmed (2 code-worker, 6 code-script, 6 a11y, 2 security; 5 important). List: scratchpad/review/pr4-findings.md.
- PR 4 FIX ROUND 1 SENT 23:15 to its builder (a8ad3b89c487fcf69): the 16 findings with rulings + 4 owner items (the closed-words offer "Show Friday, December 25 as closed in your hours too?" [Yes]; "Last day" -> "Show until"; one thing done is one change in the count and Your changes; the rig's Type sets a date/time box whole). It appends "Fix round 1" to pr4-screens-report.md; pictures f1-* in scratchpad/pr4/shots/.
- After it reports: rebuild its worktree normally, start the rig, re-run job 1 x 3 (and job 2 x 1) with scratchpad/sim/pr4-sessions.json; write scratchpad/pr/pr4-body.md (Needs your eyes: package.json test globs, site.config.ts `timed`, AGENTS.md, docs/SECRETS.md, every owner word in the report's section 5 and its fix round; Owner note from the plan; Needs Grant steps for the deploy hook); push as feat/hours-and-closures; open the PR; queue auto-merge after the last push; subscribe.
- Still building: PR 3 screens (a04449c4f9b7c17dd), PR 5 screens (a82fba85281f63888). Check-in at 23:17.

## 23:31 UTC (date -u)
- PR 3 screens DONE (reported 23:30): worktree .claude/worktrees/agent-a04449c4f9b7c17dd, branch worktree-agent-a04449c4f9b7c17dd, commits c080e80, c5cacd3 (data half replayed), e8c3c87 (the screen), 7152ce6 (bar and sheet fixes) on e97f84d. check exit 0; suite 945 passed / 137 skipped / 0 failed; prodcmp empty. Report scratchpad/reports/pr3-screens-report.md; pictures scratchpad/pr3/shots/ judged OK (bar "Quick changes"; the sheet "What do you want to do?" with the ask line and eight jobs; "Everything else" as a heading with the tiles under it: ACCEPTED deviation; the owner home with "Edit this site" first, then the card with 4 jobs and More).
- To fix in PR 3's fix round (from its report): "Add a review" must not show while the reviews switch is off or there is no Add for it; a job that is only an ask (announcement until PR 4, booking days, gift card amounts) must not show while the ask box is off (never a dead end); after PR 4 merges: jobs 1, 2, 3 get their `go` to closure, hours, announcement and call openHoursJob.
- RUNNING for PR 3: review workflow (task w50ffxxgo, run wf_bececf2c-ac3) and first-time owners (task wl1t4acy8, run wf_9caf5294-c8f; round "pr3": jobs 19, 23, 25, 32, 33 and 2, x 3; rig task bta9tdun4 on port 4831 from PR 3's worktree build).
- PR 4's fix round is running (a8ad3b89c487fcf69). PR 5 screens still building (a82fba85281f63888).

## 23:34 UTC (date -u)
- PR 3 review back (run wf_bececf2c-ac3): 9 findings, all confirmed (3 important). List: scratchpad/review/pr3-findings.md. Rulings for its fix round: (1) a job whose go is only an ask is never listed until something can carry it out (none can today: the ask cannot change the notice, booking or gift cards), so booking-days and gift-card-amounts leave the list, and announcement gets go -> the announcement screen once PR 4's openHoursJob is on main; (2) a job the order file leaves out is not offered and a link to it opens Edit mode plainly; (3) a pointing job about one kind of section goes to that section; (4) an add job with no Add shows Back and the reason, and video prefers a video list; (5)-(9) as suggested ("Say it in a sentence" as the box's name; the home card's last link "More things you can do").
- Waiting on PR 3's owner round (task wl1t4acy8) before sending the fix round to a04449c4f9b7c17dd.

## 23:36 UTC (date -u)
- FIRST-TIME OWNERS, PR 3 round 1 (18 sessions on PR 3's build, port 4831; all 18 finished; raw: scratchpad/sim/pr3-round1-output.txt):
  | job | taps (hurried, cautious, not technical) | wrong taps | tripped on |
  | 19 new Instagram | 5, 7, 10 | 0, 1, 2 | footer tap says only Huston Logic can change it; long Business form; "Save facts" mid-form; no "Saved" until closed; https:// refused far from the box |
  | 23 a town we serve | 7, 6, 8 | 1, 0, 2 | same form; the demo's ask line "On your own site, this asks the AI." |
  | 25 a new page | 8, 14, 13 | 1, 0, 0 | two "search" boxes required first; button below the fold |
  | 32 main color | 4, 4, 4 | 0, 0, 0 | guessed Style |
  | 33 line on Google | 7, 5, 5 | 1, 0, 0 | job last and never says Google; which box is "the line under our name"? |
  | 2 Saturday closes at 4 | 6, 7, 6 | 0, 0, 0 | found "Change our regular hours" at once; then the long Business form (PR 4's Hours screen replaces it) |
- PR 3 fix round PART 1 SENT 23:36 to a04449c4f9b7c17dd (the 9 review findings + "Add a review" hidden + ask-only jobs leave the list). It appends "Fix round, part 1" to pr3-screens-report.md.
- PR 3 fix round PART 2 is written and waits for PR 4 on main: scratchpad/briefs/pr3-part2-message.md (merge main; wire jobs 1-3 to openHoursJob; Business becomes a short list of short screens with one Save each and "Saved, not published." in the sheet; a problem beside its box; https:// added for the owner; footer/header business details open their screen; "Change how a page looks on Google" with "Title on Google" and "The line under the title"; a new page asks only its name; the demo's "Or do it yourself: <job>"). SEND IT (SendMessage, the file's text) when #PR4 has merged and part 1 is reported.
- Rig on 4831 stopped.
- For dispatch-pr8.md: nothing new (https tidy is done in PR 3 part 2).

## 23:57 UTC (date -u)
- PR 5 screens DONE (reported 23:56): worktree .claude/worktrees/agent-a82fba85281f63888, branch worktree-agent-a82fba85281f63888; back end replayed (004bf96, 6859ed6, 20b8e0c, 025c9fe, ee9cd1a, 4a576eb, 7c7e54d) + screens (78d97da, 8d9263f, 623d853, 4add2b2) on e97f84d. check exit 0; suite 947 passed / 137 skipped / 0 failed; prodcmp empty; report:taps 23 of 33 jobs within budget (job 9 add a review 4 against 3: the name box and the tick each take a tap). Report scratchpad/reports/pr5-screens-report.md; pictures scratchpad/pr5/shots/ judged OK (Add a question with the drawn new item and Next/Cancel; the item sheet; the price card with "That's a big change: $45 to $450. Is that right?"; Add a team member form).
- Its concerns to rule on in the fix round: an event's end moves with its start (accepted); an offer with no last day offers the field (accepted); NOT built: the bar for an ended offer (design 7.6: "Change the last day", "Remove") -> must be built in the fix round (an ended offer must stay reachable in the editor; a past day gets a warning); a new item's walk has no way back to an earlier line (add **Back** in the walk); a new price cannot have "from" or "each" (the new price box takes the whole words: "from $45" typed as text is fine for a new item).
- RUNNING for PR 5: review workflow (task w1mwxnsm9, run wf_a246f272-97b; diffs scratchpad/review/pr5-*.diff) and first-time owners (task w22taswd0, run wf_5f032ed3-63a; round "pr5": jobs 6, 9, 10, 11, 12, 13, 15, 16, 20, 27, 28 x 3 = 33 sessions; rig task b4s921055 on port 4832 from PR 5's worktree build).
- Also running: PR 4 fix round (a8ad3b89c487fcf69), PR 3 fix round part 1 (a04449c4f9b7c17dd).

## 23:59 UTC (date -u)
- PR 3 fix round PART 1 DONE (reported 23:57): commit 046986e on worktree-agent-a04449c4f9b7c17dd; all 9 findings fixed; check exit 0; touched specs 172 passed / 46 skipped / 0 failed. Ask-only jobs (announcement, booking days, gift card amounts) and "Add a review" are out of the list for now; catalog-piece opens the Catalog screen; the owner home's four start closed-day, regular-hours, fix-words. PART 2 (scratchpad/briefs/pr3-part2-message.md) still waits for PR 4 on main.
- PR 8 screens DISPATCHED 23:59: agent ac07b23dc0644ec9d (opus, own worktree, port 4846), prompt = dispatch-pr8.md + screens-common.md; told that PRs 3, 4, 5 land first and it will be asked to merge main once. Report: scratchpad/reports/pr8-screens-report.md.
- Memory list checked at 23:58: no memories saved for this repository.
- Live now: PR 4 fix round (a8ad3b89c487fcf69), PR 8 screens (ac07b23dc0644ec9d), PR 5 review (w1mwxnsm9) and owners (w22taswd0, rig b4s921055 on 4832). Idle and waiting for a message: PR 3 builder (a04449c4f9b7c17dd, part 2), PR 5 builder (a82fba85281f63888, fix round).

## 00:01 UTC, 23 Dec (date -u)
- PR 5 review back (run wf_a246f272-97b): 19 findings, 16 kept (6 important), 3 refuted. List: scratchpad/review/pr5-findings.md. Rulings for its fix round: (1) BUILD the ended-offer bar of design 7.6 ("Ended <day>" with "Change the last day" and "Remove") AND warn on a past day in the card ("That day has passed. The offer stops showing as soon as you publish." with Save anyway? no: warnings never block -> one line under the box, the save goes through); (2) a half-typed date/time is refused on its box ("Pick a real day." / "Type the whole time, like 6:30 PM."); (3) free commands on a collection item act on that item only (take out = remove that item; hide/move refused in owner words); (4) a pending reload waits for the whole walk; (5)-(14) as suggested (names say which list: "Add a question to Common questions"; handles numbered by place on screen); (15) the draft route also needs consent for a review's quote or name; (16) fix the comment (the editor's MCP tools are the owner's own AI client acting for the owner; say so).
- Waiting on PR 5's owner round (task w22taswd0) before sending the fix round to a82fba85281f63888.

## 00:04 UTC, 23 Dec (date -u)
- PR 4 FIX ROUND 1 DONE (reported 00:01): commit f170300 on worktree-agent-a8ad3b89c487fcf69 (on 1fcc548, base e97f84d). check exit 0 (Worker 2,813, scripts 1,072); suite 953 passed / 137 skipped / 0 failed; prodcmp only _timed.json. Pictures f1-* judged OK (the offer line "Show Friday, December 25 as closed in your hours too?" [Yes]; Your changes: one row with "Shows until December 25" under it; the card with "Show until").
- Rulings on its concerns: (1) a half-filled day off is NOT saved on leaving; "Not saved yet. Press Save to keep this, or leave again to drop it." ACCEPTED (goes to Needs your eyes); (2) 2 changes after the announcement + Yes: accepted (two steps); (3) all days off share one row and one Take back: accepted, note in the PR body; (4) the offer reads only a whole announcement ("Closed Friday. Happy holidays!" gets none): FIX in a small follow-up: try each sentence, offer when exactly one reads as a closure; (5) "Drop last ask" counting parts: left; (6) ALREADY ON MAIN: making the review writes the draft key twice in one request -> handed to the PR 8 builder at 00:04 (strict-KV test, write once); PR 4's review tests turn the strict check off for that call: turn it back on when PR 8's fix is on main (tell PR 8 builder at its merge of main).
- RUNNING: first-time owners round "pr4b" on the fixed build (task wq0bq9zbb, run wf_28a6ea13-a93; rig task bma04jjyl on port 4830): jobs 1, 2, 3 x 3.
- For PR 3 part 2 (add to the message before sending): the place name under a change row "Your business facts" -> "Your business details".

## 00:08 UTC, 23 Dec (date -u)
- FIRST-TIME OWNERS, PR 4 round 2 ("pr4b", 9 sessions on the fixed build, drafts checked; raw scratchpad/sim/pr4-round2-output.txt): job 1: 3 of 3 with the announcement + last day AND Friday closed in the hours through Yes; 4, 4, 4 taps; 0 wrong. Job 2: 3 of 3; 5, 5, 5; 0 wrong (hours not seen while scrolling -> More, Business, Hours). Job 3: 2, 2, 2; 0 wrong. Still hesitated at: "After December 25 it stops showing the next time you publish." (all three), "does it show ON the 25th?", Hours list jumping back to Monday after Save, nothing after Yes saying the hours changed.
- PR 4 PUSHED as feat/hours-and-closures (head f170300) and OPENED: #132 https://github.com/huston-logic/site-template/pull/132 ; auto-merge (squash) queued 00:07; subscribed. Body: scratchpad/pr/pr4-body.md. WATCH its CI; on a failure use systematic debugging (one re-run at most).
- FIRST-TIME OWNERS, PR 5 round 1 ("pr5", 33 sessions, all finished; raw scratchpad/sim/pr5-round1-output.txt): price 2,2,2 (0 wrong); review 4,4,4 (0); service 3,3,3 (0); team member 4,3,3 (1: the site's Menu); offer's last day 8,4,11 (4,0,5 wrong: a tap on the day with the headline's card open only closed the card; nothing said the offer goes away by itself; the rig's date box); question 3,3,3 (0); event 7,6,5 (2,0,0: Menu; the new event landed out of date order, no "Where"); price list 4,4,4 (0); video 4,5,3 (1,2,0: Menu); hide hiring 3,3,3 (0); before/after pair 4,6,4 (0,1,0: the rig hands the same photo twice).
- PR 5 FIX ROUND 1 SENT 00:06 to a82fba85281f63888: scratchpad/briefs/pr5-fix-message.md (items A-G + 16 findings; one helper comesDownLine(dayText, timed) with "It shows through December 27, then comes down by itself." / "It shows through December 27. After that it comes down the next time you publish a change."; at the end it merges main if it moved and switches the announcement's lines to the helper).
- AFTER #132 MERGES: (a) send PR 3 part 2 (scratchpad/briefs/pr3-part2-message.md + "Your business facts" -> "Your business details") to a04449c4f9b7c17dd; (b) send the PR 4 builder (a8ad3b89c487fcf69) the small follow-up "PR 4c" on a new branch from main: the offer reads each sentence of an announcement ("Closed Friday. Happy holidays!"), Hours keeps its place after Save (the saved row stays in view), after Yes the saved line says "Friday, December 25 now shows as closed in your hours."; then remove its worktree when 4c is merged; (c) dispatch PR 7 screens (dispatch-pr7.md, sonnet, port 4845) once #PR3 is merged too (it needs Quick changes? check the dispatch file: "after PRs 3 and 4 merge").
- Rigs stopped (4830, 4832). Live builders: PR 5 fix round (a82fba85281f63888), PR 8 screens (ac07b23dc0644ec9d). Idle: PR 3 builder (waiting for part 2), PR 4 builder (waiting for 4c).

## 00:16 UTC, 23 Dec (date -u)
- #132 first CI run: CodeQL FAILED with 1 high alert, "Incomplete URL substring sanitization" at worker/editor/connections.test.ts:46 (`!JSON.stringify(row).includes("cloudflare.com")`, a test assertion). Root cause: the rule matches any substring check against a host-like literal, tests included. FIX (mine, commit f5e694d, pushed 00:14): the test checks each part of the address (new URL(HOOK).host, pathname, the hook's id, "http"); stricter; connections tests 6 pass; check:fast passed. PR body updated. Auto-merge still queued.
- The rule is now at the end of scratchpad/briefs/screens-common.md and in pr3-part2-message.md; sent to the PR 5 and PR 8 builders (a message to a BUSY builder moves its running command to the background: avoid unless needed).
- Other branches searched for the pattern: only PR 7's back-end branch has it (it is PR 4's own line; main will hold the fixed test once #132 merges, and PR 7's own commits do not touch it: check after its replay).
- FOR CLOUD-RUNS.md (PR 9): CodeQL's "Incomplete URL substring sanitization" also fires in tests; it is not reproducible locally (no CodeQL here), so grep each diff for it before pushing.

## 00:24 UTC, 23 Dec (date -u)
- #132 MERGED 00:23:28 UTC (squash 85fb412): PR 4, hours, closures and announcements. Second CI run all green (CodeQL passed after f5e694d). main = 85fb412. Unsubscribed automatically.
- SENT 00:24: PR 3 part 2 to a04449c4f9b7c17dd (pr3-part2-message.md: merge main, wire jobs 1-3, short Business screens, https tidy, footer details, Google wording, new page form, demo "Or do it yourself", "Your business details", the CodeQL rule). SENT 00:24: PR 4c to a8ad3b89c487fcf69 (pr4c-message.md: new branch fix/hours-follow-up at main; per-sentence offer; line after Yes; Hours keeps its place).
- The production-comparison base for main 85fb412 is built and cached (scratchpad/ctl/base-out-85fb412, 105 files; scratchpad/ctl/basebuild.sh rebuilds it after each merge so two builders never race to make it). RUN basebuild.sh AFTER EVERY MERGE to main (after `git fetch origin main`).
- Live builders (4): PR 3 part 2 (a04449c4f9b7c17dd, sonnet), PR 4c (a8ad3b89c487fcf69, opus), PR 5 fix round (a82fba85281f63888, opus), PR 8 screens (ac07b23dc0644ec9d, opus). Worktrees: 4 agent worktrees + ctl/base-main. Next check-in 01:09 (trig_01AqPxZipH6WNr1dwMvwR3pq).
- When each reports: PR 3 -> build, rig (4831), re-run sim/pr3-sessions jobs + jobs 1, 2, 3 via Quick changes, body, push feat/quick-changes, PR, auto-merge AFTER last push, subscribe. PR 4c -> look at report, push fix/hours-follow-up, PR (small body), auto-merge, then remove its worktree. PR 5 -> pictures, re-run job 12 and 15 x 3 (+ a sample of others), body, push feat/lists-on-the-page, PR. PR 8 -> pictures, review workflow, owners (publish flow), fix round, merge main, PR. Then dispatch PR 6 (after PR 5 merges, opus, 4844) and PR 7 (after PR 3 merges, sonnet, 4845).

## 00:40 UTC, 23 Dec (date -u)
- PR 4c DONE by its builder (reported 00:39): branch fix/hours-follow-up on main 85fb412, commit 23754c0, in worktree agent-a8ad3b89c487fcf69. check exit 0 (Worker 2,831, scripts 1,072); hours specs + tap budgets + words sweep 89 passed / 45 skipped / 0 failed; prodcmp empty. New owner words: "Friday, December 25 now shows as closed in your hours." then "Saved, not published." (several days: "now show"). Its concerns: a date with its year gets no offer ("Closed Friday, January 1, 2027."): FIX with the review's findings; a second unreadable "closed" sentence stops the offer (accepted); the line stays 8 s (accepted); a very short screen may still move (accepted).
- RUNNING: PR 4c review (task wlpu3pi6r, run wf_ad30870a-c4c; 3 lenses on scratchpad/review/pr4c.diff). Then: one fix round (findings + the year), push fix/hours-follow-up, PR, auto-merge, subscribe; remove the worktree after the merge.

## 00:42 UTC, 23 Dec (date -u)
- PR 4c review back (run wf_ad30870a-c4c): 5 findings, all minor, all confirmed (scratchpad/review/pr4c-findings.md). Fix round SENT 00:42 to a8ad3b89c487fcf69 (5 findings + a date with its year). Body drafted: scratchpad/pr/pr4c-body.md (fill SPEC_LINE). After its report: push fix/hours-follow-up, open the PR, auto-merge, subscribe; remove worktree agent-a8ad3b89c487fcf69 after the merge.

## 00:58 UTC, 23 Dec (date -u)
- PR 4c fix round DONE (reported 00:56): commit 11a4683 on 23754c0, branch fix/hours-follow-up; check exit 0 (Worker 2,852, scripts 1,072); both hours specs 49 passed / 3 skipped / 0 failed. All 5 findings + a date with its year. Known: "Closed December 24 to January 2. Open again Monday!" gets no offer; a date with a year also works in the ask line.
- PR 4c PUSHED and OPENED: #133 https://github.com/huston-logic/site-template/pull/133 ; auto-merge (squash) queued 00:57; subscribed. Body scratchpad/pr/pr4c-body.md. WATCH its CI. After it merges: `git fetch origin main`, run scratchpad/ctl/basebuild.sh, remove worktree agent-a8ad3b89c487fcf69 (`git worktree remove --force`), tell nobody else (PR 3 and PR 5 merge main at the end of their rounds: they will pick it up if it is there; if they reported before it merged, ask them to merge main once more).
- Live builders (3): PR 3 part 2 (a04449c4f9b7c17dd), PR 5 fix round (a82fba85281f63888), PR 8 screens (ac07b23dc0644ec9d). Check-in 01:09.

## 01:08 UTC, 23 Dec (date -u)
- #133 MERGED ~01:06 UTC (squash 96d1f7c): PR 4 follow-up. main = 96d1f7c. Base for the production comparison rebuilt (base-out-96d1f7c, 105 files). Worktree agent-a8ad3b89c487fcf69 REMOVED (branches worktree-agent-a8ad3b89c487fcf69 and fix/hours-follow-up stay). The PR 4 builder is finished.
- MERGED SO FAR in build 12: #126 (PR 1), #127 (PR 4b sections), #130 (owner page forms), #131 (PR 2), #132 (PR 4), #133 (PR 4 follow-up).
- Live builders (3): PR 3 part 2 (a04449c4f9b7c17dd, at 3ff8ec6), PR 5 fix round (a82fba85281f63888, at 0d884b0), PR 8 screens (ac07b23dc0644ec9d, at 9ed1272). Each merges main itself at the end of its round (PR 8: I tell it). When one reports, check `git merge-base --is-ancestor 96d1f7c <branch>`; if not, ask it to merge main once more before its pull request.

## 01:13 UTC, 23 Dec (date -u)
- PR 8 screens DONE (reported 01:10): worktree .claude/worktrees/agent-ac07b23dc0644ec9d, branch worktree-agent-ac07b23dc0644ec9d, based on e97f84d (NOT yet merged with main 96d1f7c): nine replayed commits (ca540ad..4a56810) + 408e406, 22124b5, fd00b0d. check exit 0; suite 943 passed / 135 skipped / 0 failed (at 22124b5); prodcmp: nothing differs but _timed.json (main is ahead). The review's double draft write was TRUE on main and is fixed (strict-KV test). Report scratchpad/reports/pr8-screens-report.md; pictures scratchpad/pr8/shots/ judged OK ("Before you publish" with Show me + one fix each, "Publish anyway"/"Keep editing"; "Ready to publish" with "Looks good."; "Going live. About five minutes. You can close this."; the demo's "This is a demo. On your own site, this is where you publish.").
- Its choices accepted: Shorten it for me takes two taps (the owner picks a version); Publish anyway goes to Ready to publish. Limits to state in STATUS: Safari untested for the measuring frames (phone-check steps 35-37 in docs/EDITING.md); fit not measured for words on a page other than the open one; the check route uses 23 of 25 calls.
- RUNNING for PR 8: review workflow (task wx7fv94c2, run wf_0db556e7-91e) and first-time owners (task w2xrhyx69, run wf_ed6e7a7e-20c; round "pr8": a headline then publish, a long headline then publish, an all-capitals button then publish, x 3; rig task bjj1bdjox on port 4833).
- THEN one fix round to ac07b23dc0644ec9d: findings + owner items + merge main (96d1f7c or newer; turn the strict KV check back on in PR 4's review tests, which opted out for the review call), final checks, then I push feat/pristine-publish and open the PR.

## 01:15 UTC, 23 Dec (date -u)
- FIRST-TIME OWNERS, PR 8 round 1 ("pr8", 9 sessions, all done, 0 wrong taps; raw scratchpad/sim/pr8-round1-output.txt): a headline then publish 4, 4, 4 taps; a long headline then publish 5, 5, 4 (all pressed Publish anyway; none used Shorten it for me); an all-capitals button then publish 5, 5, 5 (all kept the capitals). What they said: "I had to press Publish three times (Publish, Publish anyway, Publish)" (6 of 6 with a warning); after the last Publish in the demo "the panel looked almost the same, with the Publish button still there" (9 of 9); "Sample" next to Shorten it for me meant nothing (2); "'Publish' is not a word I use" (1).
- OWNER ITEMS for PR 8's fix round: A. ONE screen before publishing: the warnings (if any) on top, then the changes, ONE publish button ("Publish anyway" while a warning stands, "Publish" when none; "Keep editing" beside it); title "Before you publish" with warnings, "Ready to publish" without; never three Publish presses. B. The demo's end is a clear end screen with no Publish button ("This is a demo" / "On your own site, this is where your changes go live, in about five minutes." / [Keep trying things]). C. In the demo the note under Shorten it for me reads "shows a sample answer here" (not "Sample"). D. A first-time hint on the bar's Publish when the first change is saved: a small label "Publish puts it on your site", gone at the next tap, never again once the owner has published.
- Rig on 4833: stop after the review is back. Waiting for PR 8's review (task wx7fv94c2).

## 01:17 UTC, 23 Dec (date -u)
- PR 8 review back (run wf_0db556e7-91e): 14 findings, all confirmed (7 important: the frames lacked a drafted brand font; closing after Skip did not cancel the review; Publish anyway live during a fix; four accessibility points on "Before you publish"), security: none. List: scratchpad/review/pr8-findings.md.
- PR 8 FIX ROUND 1 SENT 01:17 to ac07b23dc0644ec9d: scratchpad/briefs/pr8-fix-message.md (merge main first; turn `t.kv.strict = false` back on at three places in worker/editor/edit-mode-hours.test.ts; owner items A one screen before publishing, B the demo's end, C "shows a sample answer here", D the hint "Publish puts it on your site"; the 14 findings with rulings). It appends "Fix round 1" to pr8-screens-report.md; pictures f1-* in scratchpad/pr8/shots/.
- After it reports: rebuild, rig on 4833, re-run the three publish tasks x 3 (round "pr8b"), body (Needs your eyes: AGENTS.md, package.json, the owner words), push feat/pristine-publish, PR, auto-merge after the last push, subscribe.
- Live builders (3): PR 3 part 2 (a04449c4f9b7c17dd), PR 5 fix round (a82fba85281f63888), PR 8 fix round (ac07b23dc0644ec9d). Check-in 02:10.

## 01:42 UTC, 23 Dec (date -u): PAUSED AT THE USER'S ASK ("Pause now. Usage is about to run out")
- All three builders STOPPED by me at ~01:35 (TaskStop); the 02:10 check-in DELETED (trig_01PgT3EHuiqcB2R1Wntr4PZj). No workflow, rig or pull request is running or open. main = 96d1f7c. Merged in build 12: #126, #127, #130, #131, #132, #133.
- BACKED UP ON GITHUB (branches, nothing merged):
  - feat/b12-pr3-screens = worktree-agent-a04449c4f9b7c17dd at dfe0b56 (Quick changes; part 2 mostly done and committed; tree was clean. The builder's last words: "Affected specs all pass. Next: commit, the tap report and the docs.").
  - feat/b12-pr5-screens = worktree-agent-a82fba85281f63888 at 0d884b0 (lists; main merged) + its uncommitted work (1 file) as backup/b12-pr5-unfinished (a stash commit 30093f0: `git stash apply 30093f0` or `git cherry-pick -n -m1 30093f0` on that branch). Last words: one spec still pins the old "opens nothing" rule that item A replaces; then pictures and the tap report.
  - feat/b12-pr8-screens = worktree-agent-ac07b23dc0644ec9d at 13de0b0 (pristine; main merged, strict KV back on) + its uncommitted fix-round work (10 files) as backup/b12-pr8-unfinished (stash commit 4f8d78f). Last words: scoping a test locator, then the eleventh-link case (finding 2).
  - Back ends: feat/b12-pr<N>-backend (PRs 3-8), pushed earlier.
  - These notes and every brief, report and finding: backup/b12-handoff-notes (folder handoff/).
- TO RESUME (same session, if the container is still here): SendMessage to each builder "Usage is back. Carry on where you stopped: finish the fix round in your message file and report." (a04449c4f9b7c17dd: briefs/pr3-part2-message.md; a82fba85281f63888: briefs/pr5-fix-message.md; ac07b23dc0644ec9d: briefs/pr8-fix-message.md). Their worktrees still hold the uncommitted files.
- TO RESUME in a NEW session or container: fetch the three feat/b12-pr*-screens branches, apply the two backup/*-unfinished commits on top, read handoff/ from backup/b12-handoff-notes (this ledger is handoff/progress.md), and start a fresh builder per branch with its message file.
- THEN, per pull request, as before: pictures, (PR 3 and 5: re-run the owner jobs that tripped; PR 8: the three publish tasks), body, push under its real name (feat/quick-changes, feat/lists-on-the-page, feat/pristine-publish), open the PR, auto-merge AFTER the last push, subscribe, watch CI. After each merge: `git fetch origin main` + scratchpad/ctl/basebuild.sh. Then dispatch PR 7 (after PR 3) and PR 6 (after PR 5), then PR 9 (plan in docs/superpowers/plans/2026-12-22-edit-mode-build-12-pr9.md on the session branch).
- For the timing table: run started 07:39 UTC 22 Dec; usage stall 12:00-16:38; paused again at 01:35 UTC 23 Dec.
