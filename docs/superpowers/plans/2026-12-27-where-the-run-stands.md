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

## In flight (10:55 UTC; the run was paused 09:34 to 09:56 at Grant's word)

`main` holds another session's pull requests 149, 150 and 151; they are merged into this run's branches.

| What | Branch | State |
| --- | --- | --- |
| Pull request 1 (an owner's change never fails a check) | `claude/sharp-ramanujan-45ld2c` | all three parts merged; `npm run check` passes (the busy owner's checks included); the reviews found 14 things, two of them ways a stopped change could still lose edits; two builders are fixing them (`claude/b13-a2`, `claude/b13-a3`) |
| Pull request 2, button rows in the sections | `claude/b13-pr2a` | done, design reviewed from screenshots |
| Pull request 2, buttons, links, menu and titles in the editor | `claude/b13-pr2b` | a Sonnet builder, working |
| Pull request 3, the Format marks (the site's side) | `claude/b13-pr3a` | done |
| Pull request 3, the Format row in the editor | `claude/b13-pr3b` | a Sonnet builder, working |
| Pull request 4, a request reaches a person, one name for each thing | `claude/b13-pr4` | a Sonnet builder, working |
| Pull request 6, Build it for me | `claude/b13-pr6` | done (off everywhere, proved on the fake GitHub only) |
| The questionnaire (hustonlogic.com) | `claude/start-questionnaire-1` | built, integrated, `main` merged in, checks pass; the reviews found 22 things; a builder is fixing them; then the pull request |

Not started: pull request 5 (ask for anything) and 7 (the proof round). Plan for opening: pull request 1 alone; then 2, 3, 4
and 6 as one pull request (the taps); then 5 and 7 (the asks and the proof).

Things the main session must not lose are in the scratchpad file `followups.md` (dead ends the busy owner found, three real
faults on hustonlogic.com for its port, what each later builder must add to the abilities list).

## Next, in order

1. Merge the three builders of pull request 1 into `claude/sharp-ramanujan-45ld2c`, review, open it, port to the
   three sites at once (each gets a snapshot and its own sweep's fixes).
2. Builders for pull requests 2 (buttons, links, titles), 3 (Format) and 6 (Build it for me), side by side; then 5
   (ask for anything) and its asks (`...-build-13-asks.md`: 48 and 5); then 7 (the proof round).
3. hustonlogic.com: the port, its own sections' button rows, the showcase button; then the two client sites.
4. The film, last.

## For whoever picks this up

- Builders' reports land in the scratchpad `reports/` folder; branches named above hold their commits. Unpushed work
  is pushed as `claude/<name>` before any stop.
- At most four builders at once (docs/CLOUD-RUNS.md).
