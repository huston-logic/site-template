# Where the run stands (build 13, four repos, started 27 December 2026, 07:22 UTC)

A working note for the run itself, so a stop for usage loses nothing. `docs/STATUS.md` is written once, at the end.
Brief: Grant's message of 27 December. Design: `docs/superpowers/specs/2026-12-27-edit-mode-build-13-design.md`.

## Done

- Read each repo's rules, status and cloud notes; nine reading reports (scratchpad `recon/`, not kept in the repo).
- F1 reproduced: the owner's change fails `notice.test.ts`, and also `edit-mode-hours.spec.ts` in two browser groups.
  F2 to F6 traced to their lines (design, section 2).
- hustonlogic.com: pull request 137 (the owner's test change) closed without merging; requests 135 and 136 closed.
- Design written, checked by a fresh reader, pushed. Found on the way: the plan tool declares 21 may-be-empty values
  and the two models allow 16 a request, so **Build** may be refused on a live site today (untested: no key).
- The questionnaire (hustonlogic.com, step 2B): design, plan and shared shapes pushed on
  `claude/start-questionnaire-1`.

## In flight (12:15 UTC)

**Merged:** pull request 152 (an owner's change can never fail a check, and a stopped change loses nothing), at 12:06
UTC, every required check green. On GitHub its `check` job took 4 min 52 s with the busy owner's slow stage, and
Lighthouse passed with the busy copy. The first accessibility shard took 13 min 54 s of 15, so the scans of the two
copies are now shared between the first two shards (this pull request).

| What | Branch | State |
| --- | --- | --- |
| The taps: buttons and links, Format, a request reaches a person, Build it for me | `claude/b13-taps` | all four built (`claude/b13-pr2b`, `-pr3b`, `-pr4`, `-pr6`); an Opus builder is joining them, adding each new tap to the abilities list and the busy owner, and running the whole suite |
| Ask for anything (pull request 5) | not started | two builders start from the joined branch; then the asks (48 and 5) |
| The proof round (pull request 7) | not started | tap budgets, three first-time owners, the critique, the accessibility review |
| Ports of pull request 152 | hustonlogic.com `claude/b13-part-a`; Dylan's site and Jewelry Creation Studios `claude/sharp-ramanujan-45ld2c` | three builders, working. Jewelry Creation Studios sits on top of its open pull request 29 and is never queued to merge |
| The questionnaire (hustonlogic.com) | pull request 140 | every check green, open. GitHub will not queue a merge on a pull request that is already clean, and the repo's rules allow no other way, so it is queued at its next run of checks (after `main` moves) |

Things the main session must not lose are in the scratchpad file `followups.md`.

## Next, in order

1. Open the taps as one pull request once the join passes `npm run check` and the whole browser suite; reviews first.
2. Ask for anything on top of it; the asks until every case passes twice; then the proof round.
3. Each site: the port of pull request 152 (in flight), then the port of build 13 with the site's own sections.
4. The film, last.

## For whoever picks this up

- Builders' reports land in the scratchpad `reports/` folder; branches named above hold their commits. Unpushed work
  is pushed as `claude/<name>` before any stop.
- At most four builders at once (docs/CLOUD-RUNS.md).
