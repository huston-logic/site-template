# PR 2, Tasks 3 and 4: the card, limits, the same words elsewhere, the hint and the bar

Branch `worktree-agent-a3a11bbb640c38638`, not pushed. Commits: `ebbc3a7` (Task 3), `0a032d2` (Task 4), `c4fc8a0` (docs, guide, one
recorder line), `bf48718` (one stale test line), then the demo's Reset and Exit kept side by side (HEAD).

## Built
**Task 3.** Card and in-place toolbar: Done, Bold (or "Where it goes: <page or address>" on a button), Cancel, then Ask, More. Letters
left from the first letter; typing and pasting past the limit is allowed; Done waits and says why; "Shorten it for me" (1 ask, up to
three versions that fit, picked into the box; one prepared "Sample" in the demo). A tap outside saves and opens nothing. The
"Change it everywhere?" question is gone: the save happens, then one line offers the other places.
**Task 4.** The ring and "Tap to change", until the first saved change. The bar. Your changes holds the rest. The saved line. The demo's Publish.

**Your rulings.** 1: done, and the bar's More now has full weight (with words open it keeps them first, then opens). 3: "This part of the page" and
the section's quoted heading in the sheet, chip, change rows, Undo names, bars and marks; added to `OWNER_WORDS`. 4: photo buttons
are stacked; a script checked every button in the shots at 390 and 320 and none wraps. 5: the chip has its own row. 6: done, "Where it
goes" left More, book-now's ceiling is 3 (was 4). 7: `null` passes through, with a test; the demo's Worker skips such an edit instead of refusing the ask.

## Tests
- `check:fast` on the final code: passed (2636 and 1058 unit tests).
- Whole browser suite (before the last two commits): 870 passed, 2 failed, 126 skipped. Both failures were one stale line in
  `try-it-sheet.spec.ts`, run in two projects ("the demo never has Publish"). Fixed. The affected specs were then run on the final code: 140 passed.
  The whole suite was not run a second time.
- Production build with Edit mode off against origin/main `46a2bcf`: 104 files, nothing differs. Run before the last commit, which touches only the
  editor's script. Main has moved past my merge (`42397e9`); I did not merge again.
- Showcase recorder (phone) and handoff pictures run. WebKit was not run.

## Decisions to check
1. "No changes yet" is a button when something waits behind it (Undo or Redo of the last step, Undo last change, Drop last ask). Otherwise those had no way in.
2. Your changes has an **Undo** only when no change is left (after taking back the last one, say).
3. A message, such as "Undid: ...", stands above the bar and goes at the next tap.
4. With changes waiting while another goes live, "Going live..." stands above the bar, so the bar stays at two rows.
5. The one back-end change: the group save accepts one place (it needed two). Its test now refuses an empty list instead.
6. The "Add a section" list still shows design names (Questions and answers, Numbered steps): there they are the choices.
7. More, then Section, is still titled "Section", like its tile; under it is the quoted heading.

## Owner-facing words, new or changed
38 letters left. 1 letter left. No letters left. 12 letters too many. 1 letter too many. Too long to save. Shorten it, or tap Cancel.
Headlines stay short so they fit on a phone. Buttons stay short so they fit on one line. This spot holds N letters, so the page keeps its shape.
Shorten it for me. uses 1 ask. Sample. Working on it. No shorter version fit. Shorten it yourself, or try again. Where it goes: X.
Also in 2 other places. Change those too? / Change them too. Also in 1 other place. Change that too? / Change it too. Changed in the other place too. Changed in the other N places too.
This part of the page. Added / Removed / Moved / Hid / Showed again this part of the page: "X". Undo last change rows: Takes out, Puts back, Hides, Shows again, Design as it was for ...
About this headline. About this part of the page: "X". About the whole page.
Tap to change. No changes yet. 1 change. Publish. Discard all changes. Show my changes.
Saved. It goes on your site when you tap Publish. Saved in this demo. Your real site does not change. Going live. About five minutes. You can close this.
Refusals after the site moved on: "Open Your changes, tap Discard all changes, and start again." (or "make that change again").
Handoff guide: the first-visit, Undo, Publish and one-page steps.

## Specs
New tests in `edit-mode-tap` and `try-it-tap`. Rewritten or dropped because the thing is gone:
- "Just this one", "Everywhere" and "Keep editing" (both same-words specs): the question no longer exists. The offer, its Undo step and its going away are tested instead.
- The Format row; "wide screens say the whole step" (the step is now the button's name); aria-pressed on Show before (its words change instead).
- "The first hint goes at the first tap": it now stays until a saved change.
- "Change 1: checking" and "going live": one sentence now covers both.

## Screenshots (looked at)
`/tmp/claude-0/s/141306131677/scratchpad/pr2/shots/`, `t3-*` and `t4-*`, each at 390 and 320, four more at 1280.

## Concerns
- In the demo the bar is always two rows on a phone (114 px). The owner's bar with no changes is one row.
- A button's card has Cancel on its own row at 390, and three rows at 320.
- Bold's hidden marks count as letters, so making a word bold uses 4 of the count.
- The ring's label touches the small heading above it at 320.
- Only a real iPhone can show: a tap outside with the keyboard up, a voice or swipe keyboard past the limit, and scrolling with the ring.

## For later tasks
- `fromChanges(page, name, touch)` in the test helpers opens the count and presses a button there. `noteSaved` decides which saves show the saved line.
