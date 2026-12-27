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

## In flight

| What | Where | Who |
| --- | --- | --- |
| Pull request 1, the sweep and the rule | branch `claude/b13-a1` | a Sonnet builder |
| Pull request 1, copies, the snapshot and the busy owner | branch `claude/b13-a3` | an Opus builder |
| Pull request 1, a stopped change | branch `claude/b13-a2` (not started) | a Sonnet builder, next |
| The questionnaire's Worker side | hustonlogic.com `claude/start-worker` | a Sonnet builder |
| The questionnaire's screens | hustonlogic.com `claude/start-screens` | a Sonnet builder |

## Next, in order

1. Merge the three builders of pull request 1 into `claude/sharp-ramanujan-45ld2c`, review, open it, port to the
   three sites at once (each gets a snapshot and its own sweep's fixes).
2. Plans and builders for pull requests 2 (buttons, links, titles), 3 (Format), 4 (a request reaches a person, one
   name for each thing) and 6 (Build it for me), side by side; then 5 (ask for anything) and its 40 asks; then 7.
3. hustonlogic.com: the port, its own sections' button rows, the showcase button; then the two client sites.
4. The film, last.

## For whoever picks this up

- Builders' reports land in the scratchpad `reports/` folder; branches named above hold their commits. Unpushed work
  is pushed as `claude/<name>` before any stop.
- At most four builders at once (docs/CLOUD-RUNS.md).
