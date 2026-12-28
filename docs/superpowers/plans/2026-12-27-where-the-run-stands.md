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

## In flight (01:10 UTC, 28 December)

Two usage limits so far: 12:40 to 19:54 UTC (nothing woke the run) and 21:55 to 00:50 UTC (the run woke itself at 00:53, as Grant
asked). Every builder was resumed from its saved work each time.

**Merged in the template:** pull requests 152 (an owner's change can never fail a check; a stopped change loses nothing), 153 (the
busy owner's scans shared between two shards) and 154 (a stale content snapshot fails the check; two small fixes from the ports).

| What | Branch | State |
| --- | --- | --- |
| The taps: buttons and links, Format, a request reaches a person, Build it for me (on by default, hidden until proven) | `claude/b13-taps` | joined, with `claude/b13-big-on`; the joiner is adding three small fixes from the port reviews, then the full check and the browser suite |
| Ask for anything, the Worker | `claude/b13-pr5a` | built; real asks, round 2: Sonnet 5 of 5 plans, Haiku 57 of 58; one fault being fixed (a new section kept sample words) |
| Ask for anything, the screens | `claude/b13-pr5b` | a builder, on top of the Worker side |
| The full check on a Mac | `claude/b13-mac-chrome` | a builder: the page scans find Google Chrome where a Mac keeps it; CLAUDE.md says what the full check runs |
| The proof round (pull request 7) | not started | tap budgets, three first-time owners, the critique, the accessibility review |
| Jewelry Creation Studios, port of 152 to 154 | pull request 30, on top of 29 | reviewed, four findings fixed; first run red only because a scan ran out of time; moved to the shard with room; checks re-running. Never queued to merge |
| Dylan's site, port of 152 to 154 | `claude/sharp-ramanujan-45ld2c` | reviewed; five fixes in progress (my layout fix was wrong and is out; the builder's rule is back as a stopgap) |
| hustonlogic.com, port of 152 to 154 | `claude/b13-part-a` | reviewed; three small fixes in progress; then a pull request, queued |
| The questionnaire (hustonlogic.com) | pull request 140 | green, open. After the port merges it needs `main` merged in (three conflicts) and its tests moved off the live public email; then queued |

Things the main session must not lose are in the scratchpad file `followups.md` (the latest section is last).

## Next, in order

1. The taps as one pull request once the join passes `npm run check` and the whole browser suite; reviews first. The moment it
   merges: the setup list for hustonlogic.com to Grant (the three workflow files are ready on its branch `claude/big-ask-setup`).
2. hustonlogic.com: the port of 152 to 154, then pull request 140, then the port of the taps at once, so the one real build can run as
   soon as Grant's setup is done (he taps; the run watches from GitHub).
3. Ask for anything on top of the taps; every ask twice on the final files; then the proof round; then their ports.
4. Dylan's site and Jewelry Creation Studios: their ports of 152 to 154, then build 13.
5. The film, last. Then STATUS in all four repos: every switch a feature of this run ships off with, and why.

## For whoever picks this up

- Builders' reports land in the scratchpad `reports/` folder; branches named above hold their commits. Unpushed work
  is pushed as `claude/<name>` before any stop.
- A builder a usage limit stopped is resumed with a message, not replaced: its worktree holds its work.
- Usage is the limit, not the machine: five or six builders at once ran the 5-hour window dry at midday.
