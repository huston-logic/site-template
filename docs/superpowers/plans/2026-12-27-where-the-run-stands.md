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

## Paused at 09:34 UTC, resumed at 09:56 UTC (the table is the state at the pause; every builder was restarted from its saved commit)

Every builder was stopped and its unfinished work saved as a commit titled "Work in progress at the pause (not
checked)" on its own branch, pushed. On resume each builder carries on from that commit.

| What | Branch | State at the pause |
| --- | --- | --- |
| Pull request 1, the sweep and the rule | `claude/b13-a1` | done, merged into the session branch |
| Pull request 1, a stopped change | `claude/b13-a2` | done (with its follow-up), merged into the session branch |
| Pull request 1, copies, the snapshot and the busy owner | `claude/b13-a3` | an Opus builder, mid-work (docs and proposals left) |
| Pull request 2, button rows in the sections | `claude/b13-pr2a` | a Sonnet builder, early |
| Pull request 3, the Format marks (the site's side) | `claude/b13-pr3a` | a Sonnet builder, early (tests first) |
| Pull request 4, a request reaches a person, one name for each thing | `claude/b13-pr4` | a Sonnet builder, mid-work |
| Pull request 6, Build it for me | `claude/b13-pr6` | an Opus builder, mid-work |
| The questionnaire (hustonlogic.com) | `claude/start-questionnaire-1` | integrated; a fix round, four of five items in |

The session branch holds pull requests 149, 150 and 151 from `main` (another session's), and the first two parts of pull
request 1; `npm run check:fast` passed on it before 150 was merged in.

Not started: the editor halves of pull requests 2 and 3, pull request 5 (ask for anything) and 7 (the proof round).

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
