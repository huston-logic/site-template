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

The sections of 28 December are in `docs/history/2026-12-27-where-the-run-stood.md`.

## State at 12:15 UTC, 29 December (the newest; it replaces what stands above)

**The ask box as one conversation** (Grant's eight points of 28 December, word for word in the template's
`docs/superpowers/specs/2026-12-29-ask-conversation-design.md`; section 10's decisions win). Template first, then hustonlogic.com, before the film.

**Done since the last note:** hustonlogic.com's pull requests 149 (the first half of the conversation: Duplicate, limits that bend, stopped
saves) and 150 ("The two of us" holds three or four photos, no lone cards) are live. The template's 164 merged (each color swatch judged
once). The chat's screens are built (b4bc260: both browser projects and the full check pass). First-owner round 2 done, its faults fixed.
The run stood still from 09:50 to 12:02 UTC: a read of the live site's log waited for an approval. Do not wait on that again.

| What | Branch | State |
| --- | --- | --- |
| The chat's screens | template `claude/b13-chat` (b4bc260, `wt/tpl-ask`) | built; one review and first-owner round 3 are running; then fixes, merge main, full check, the second pull request |
| Quicker checks | template pull request 166 (`claude/quicker-checks`) | open and queued; hustonlogic.com takes it with the chat (its busy-owner session goes from 119 to 80 seconds; slow GitHub machines ran out of time three times) |
| The final proof round | `wt/tpl-look`, scratchpad `live-owner/` (never pushed) | three first-time owners, once the fixes are in |
| The screens on hustonlogic.com | a new branch from its main (7aff0ca) | a Sonnet port after the template's pull request; then look at the deploy and at the log |
| One real "Build it for me" | hustonlogic.com | waits for Grant's tap; watch the `big-ask` workflow |
| The film | hustonlogic.com `claude/b13-film` (524fefe) | on hold until the chat is live; then the final shoot, before 2 January or with a new week |
| Dylan's site | a new small pull request | a port of the chat, everything off |
| The jewelry site | a new pull request | last; everything off; never queued; payment, booking and price files unchanged |

**To look at in the port:** the speed check's copy of `/services` on hustonlogic.com passes with little to spare (0.85, 0.88 and 0.98 once).

Then the end of the run: `docs/STATUS.md` in all four repos and one summary for Grant.
