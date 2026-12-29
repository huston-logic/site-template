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

## State at 02:00 UTC, 29 December (the newest; it replaces what stands above)

**The next piece is Grant's order of 28 December: the ask box as one conversation** (his eight points, word for word, are in the template's
`docs/superpowers/specs/2026-12-29-ask-conversation-design.md`, with fourteen decisions from a fresh read in section 10; the plan is
`2026-12-29-ask-conversation.md`, both on the template's branch `claude/b13-cut-off`). Template first, then hustonlogic.com, before the film.

**Done since the last note:** Ask AI works on hustonlogic.com (Grant: "It answered"; about 17 asks, about 4 cents). hustonlogic.com's 146 and 147 and
the template's 161 and 162 are merged. 147 was deployed at 01:54 UTC, after Grant turned Workers Paid on, so the 10 ms limit that cut off six of
his saves at 01:30 should be gone; his next edits will show it. He has been told that **Build it for me** is safe to press.

| What | Branch | State |
| --- | --- | --- |
| Stopped saves, limits that bend, Duplicate | template `claude/b13-bend` (`wt/tpl-bend`) | builder 1, working |
| The conversation on the Worker | template `claude/b13-chat-worker` (`wt/tpl-ask`) | builder 2, working; first a split commit on `claude/b13-cut-off`, which builder 1 then merges |
| The chat's screens | template `claude/b13-chat` | builder 3, after both |
| First-time-owner round (five leaning messages, a photo in the third) | template | after the screens; also F5 on hustonlogic.com's demo |
| The port, then a look at the deploy | hustonlogic.com | after the template's pull requests |
| One real "Build it for me" | hustonlogic.com | waits for Grant's tap; watch the `big-ask` workflow |
| The film | hustonlogic.com `claude/b13-film` (524fefe) | on hold until the chat is live; then new answers for its asks and the final shoot, before 2 January or with a new week |
| Dylan's site | pull request 46 | the port of everything up to the template's 740e34f, a builder is working; later a small port of the chat |
| The jewelry site | a new pull request | last; everything off; never queued; payment, booking and price files unchanged |

**Asked, not answered yet:** Ask AI's limits from 30 a day and 100 a month to 60 and 300 (his setting; do not change it without his yes).

Then the end of the run: `docs/STATUS.md` in all four repos and one summary for Grant.
