# Plan: the ask box as one conversation

Design: `docs/superpowers/specs/2026-12-29-ask-conversation-design.md` (it wins over this file). Reading reports with file and line:
scratchpad `chat/read-*.md` (ask-server, screens, photos, limits, errors). Two pull requests in the template: **bend** (builder 1) and **chat**
(builders 2 and 3), then one port to hustonlogic.com.

Rules for every builder: a failing test first; small commits; `npm run check:fast` before each; no new dependency; no owner-only path; no
threshold, required check or axe rule loosened; every KV key written at most once per request; the ask tools stay not strict and inside the caps
of `worker/editor/anthropic-rules.ts`; new words in the owner's plain language, no internal names; never a style class name in a doc, a comment or
a test. Four cores: one heavy command at a time; the full `npm run check` once, at the end.

## First: the split (builder 2, one commit on `claude/b13-cut-off`, no change in behaviour)

The ask routes move from `routes.ts` to `ask/routes.ts`; the list and design part of `context.ts` (`more_that_fit`, `takes`, the section choices) moves to
`ask/room.ts`; in `contract.ts` `LeftPart` gets `limit?` and `button?`; the step union gets `take_back` and `duplicate` (refused until built);
`runSteps` answers `landed: LandedStep[]` (empty until built); `about.ts` gets `was`. Tests pass as they are. Both builders go on from it.

## Then side by side, no shared file

### Builder 1, `claude/b13-bend`: stopped saves, limits, Duplicate (design 5, 6, 7 and decisions 5, 6, 7, 14)

Owns: `drafts.ts`, `layout.ts`, `lists.ts`, `items.ts`, `history.ts`, `routes.ts`, `ask/{steps,tools,room,new-words}.ts`, `script.ts`, `ask-script.ts`, every
layer and its demo twin, `free-commands.ts`, the editor's `service.ts`, `request.ts`, `owner-uploads.ts`, `worker/uploads/*`,
`src/edit-mode/{sections,limits,abilities,jobs}.ts`, `src/blocks/*`, their tests, its own new heading in `docs/EDITING.md`.
It may start with steps 1 and 2 before the split is there, leaving the ask routes alone.

1. **Stopped saves.** Start from the change already on the branch (a 5xx page is no sign-in page). Request ids on every POST from `api()`, the last 8
   kept with their answers in the draft record, answered again on a repeat; `publish`, `request`, `catalog/new`, `undo` covered as design 7 says; one
   automatic retry of a stopped save; the three sentences; the upload's own request the same. A test per route: cut off before the write, and
   after it, then sent again: one change, one history step, one answer.
2. **Words of failure.** One helper for "no reason came"; every fallback in `read-errors.md` section 2 goes through it; each vague Worker answer
   of section 3 gets a reason and a next step. A test that the old words are gone from the scripts and the Worker.
3. **New sections are whole.** List actions, moves, hide, design change on a section with an `@id`, by tap and by step; the publish that follows is
   the existing operations (its content is folded into `insert_block`).
4. **`holds` on a variant**, read wherever a list's room is (validation, `more_that_fit`, the screens, the catalog of blocks and `docs/BLOCKS.md`); the
   bend itself in the draft layer as one step, so a tap, an ask and a plan do the same.
   Library: give `gallery` nothing new; prove it with a fixture section. The site's own sections get theirs in the port.
5. **`limits.ts`** with design 5's table, the clamp of a move, and the offers by tap (Build it for me only where the site has it). A refused step
   answers with its row, so the ask's reply carries the reason, what was done instead and the button.
6. **Duplicate** for sections, list items and collection items: draft actions, taps in all four places, the demo, steps `section` and `item`.
7. **Steps for a conversation:** `take_back`; a photo in `add_doc` and `new_page`; "Which one should it replace?" for a third button;
   `landed: LandedStep[]` with words before and after.
8. The full check; hand back.

### Builder 2, `claude/b13-chat-worker`: the thread on the Worker (design 2 and 4, decisions 1, 2, 3, 8 to 12)

Owns: `ask/{thread,service,prompt,context,contract,routes,meter,request-kv,provider,about}.ts`, `worker/index.ts` and `factory.ts` (`waitUntil`),
`worker/try-it/ask.ts`, `ask-*.test.ts` except those of steps and tools, `tests/asks/`, `scripts/asks-*.mjs`, its own new heading in `docs/EDITING.md`.
Until builder 1's `landed` is filled it uses a stand-in in its tests. It also writes `POST /owner/edit/ask/offer` and `/ask/note`.

1. `thread.ts`: the record, its caps, reading, writing once per request, `about` turned into this request's ids or "gone", the text of
   `<conversation>`. `GET /owner/edit/ask/thread` and the thread in the state answer; `POST /owner/edit/ask/clear`.
2. The same `id` sent twice: finished, it answers again and costs nothing; still running, it says so; never seen, it runs.
3. The rules in the system text for "it", "the other one", "no", and for photos sent now. Guards read every owner message kept.
4. Held answers live an hour and are ended only as design 2 says; a typed yes is Do it.
5. `photos` in the body: checked, sent as pictures in the first call, into the plan, onto the turn; a message with photos and no words.
6. A reply about another page carries that page's path. 8 asks a minute.
7. New cases for the real models: design 9's conversation and twelve short ones (pronouns, corrections, a photo two turns old, a yes, a change of
   mind, a thing on another page), written so `npm run asks:cases` prints them and the judge can score kept answers.
8. The full check; hand back with the measured size of a request at turn 1, 5 and 12.

## Then

### Builder 3, `claude/b13-chat`: the screens (design 3, 4), on both branches joined

The one box and its three homes; the chat screen; replies' buttons inside the newest reply; Add photo; after a change lands; the demo; sweeps
over every view id; the specs `read-screens.md` lists, changed on purpose and named in the pull request.

### Main session

Reads each diff; asks real models the new cases (Haiku 5.5 for asks, Sonnet 5.5 for plans, as asked by the site) and scores them with the judge;
one first-time owner after builder 3's first whole state, three at the end; one review (code, accessibility, security) and the critique from
pictures at 390, 320 and 1440; opens **bend** first, **chat** when it has merged. Then the port: `holds` and the third and fourth photo for "The two of
us" on Home and for every section of that site that stops at 2, checked against its own designs.
