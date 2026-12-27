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

## Three changes from Grant (27 December, about 20:10 UTC)

1. "Build it for me" is on by default: `bigAsks.perMonth` is 2 in the template and on hustonlogic.com. A site whose
   GitHub setup is not done hides the offer and never shows a button that fails; it appears on its own once the setup
   is there. No other new feature of this run ships switched off without a reason written in STATUS.
2. The setup list for hustonlogic.com goes to Grant as soon as the pull request that holds the runner merges, not
   after the port: click by click, every exact value filled in. Then the one real build as soon as he says it is done.
3. When a usage limit is hit, a check-in is scheduled for when it resets, so the run wakes itself.

What that became:
- The proof of a site's GitHub setup is a small workflow of its own, `big-ask-ready` (it checks the two variables and
  that the key is set and works), whose check run on the head of `main` the editor's App can read. Builder on
  `claude/b13-big-on` (brief: scratchpad `briefs/big-on.md`); it joins the taps pull request before the full check.
- Looked up for the workflow files (both older than 7 days): `anthropics/claude-code-action` v1.0.298 is
  `bbf0250c9672175517039bce8e01e0ec1dfc7b23`; `actions/download-artifact` v8.0.2 is
  `9000827ccba6bdab643e8b6fd33ac0654aef8333`. hustonlogic.com's `EDITOR_BOT_LOGIN` is `huston-logic-editor[bot]`.
- Only the signed-in owner's editor can start a build (the fence checks that the editor's App opened the request), so
  the one real build is Grant's tap, watched from GitHub by the run.
- Check-ins are kept scheduled for each of the next five hours at all times.

## In flight (20:30 UTC)

The run sat idle from about 12:40 to 19:54 UTC: it hit the 5-hour usage limit and nothing woke it. No work was lost;
every builder was resumed from its saved state.

**Merged:** pull requests 152 (an owner's change can never fail a check, and a stopped change loses nothing) and 153
(the busy owner's page scans shared between two shards; shard times after it 9 min 39 s, 11 min 14 s, 9 min 25 s).

| What | Branch | State |
| --- | --- | --- |
| The taps: buttons and links, Format, a request reaches a person, Build it for me | `claude/b13-taps` | all four joined; the joiner is on its items D to H (tests, the abilities list, the busy owner, the whole suite, screenshots) |
| Build it for me on by default | `claude/b13-big-on` | a builder, started 20:25; joins the taps before their full check |
| Ask for anything, the Worker (pull request 5) | `claude/b13-pr5a` | a builder, resumed; the screens (`claude/b13-pr5b`) wait for a free place |
| The proof round (pull request 7) | not started | tap budgets, three first-time owners, the critique, the accessibility review |
| Ports of pull request 152 | hustonlogic.com `claude/b13-part-a`; Dylan's site and Jewelry Creation Studios `claude/sharp-ramanujan-45ld2c` | three builders, each near its end. Jewelry Creation Studios sits on top of its open pull request 29 and is never queued to merge |
| The questionnaire (hustonlogic.com) | pull request 140 | every check green, open. GitHub will not queue a merge on a pull request that is already clean, and the repo's rules allow no other way, so it is queued at its next run of checks (after `main` moves) |

Things the main session must not lose are in the scratchpad file `followups.md`.

## Next, in order

1. The taps as one pull request (with Build it for me on by default) once the join passes `npm run check` and the
   whole browser suite; reviews first. The moment it merges: the setup list for hustonlogic.com to Grant, with the two
   workflow files ready to copy on a hustonlogic.com branch.
2. hustonlogic.com: the port of pull request 152 (in flight), then the port of the taps at once, so the one real build
   can run as soon as Grant's setup is done. Pull request 140 is queued during that run of checks.
3. Ask for anything on top of the taps; the asks until every case passes twice; then the proof round; then their ports.
4. Dylan's site and Jewelry Creation Studios: the port of 152 (in flight), then build 13.
5. The film, last. Then STATUS in all four repos: every switch a feature of this run ships off with, and why.

## For whoever picks this up

- Builders' reports land in the scratchpad `reports/` folder; branches named above hold their commits. Unpushed work
  is pushed as `claude/<name>` before any stop.
- A builder a usage limit stopped is resumed with a message, not replaced: its worktree holds its work.
- Usage is the limit, not the machine: five or six builders at once ran the 5-hour window dry at midday.
