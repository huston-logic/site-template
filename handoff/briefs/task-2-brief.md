> **From the plan header.** Its Global Constraints bind this task. The
> rest is context for the whole plan, not work for this task: your
> requirements are the Task 2 section after the line of dashes.

# Edit mode build 12, PR 2: tap it, change it

**Goal:** A tap acts at once: words get a cursor, a button its words, a photo one big button; at most three actions,
then Ask and More; owner words only; limits that help; a hint on a real element; a bar that says only what matters.

**Architecture:** `onTap` goes through one dispatcher, `openThing(ctx)`: text starts typing (`changeWords`), everything
else opens the sheet on a **thing screen** (`renderMain` rewritten). Today's tiles become `moreView`, the ask line lives
only in `askView`. Owner words come from one import-free module the Worker runs; the script never prints a definition's
label. The demo overrides the same functions it does today.

**Spec:** `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md`, section 5 (and 9, 11), and the code map.

## Global constraints

- The back end's shape stays: routes, the draft, operations, checks, history, credits, the 25-call budget.
- A tap edit never calls AI: no request to `/owner/edit/ask*` or `/api/try-it/ask` from typing, a photo pick or a save.
- Every target is at least 44 by 44 px; every control has a name; Escape and Back close; reduced motion is respected; the
  sheet is at most about half a phone screen and never more than two levels deep (thing screen, then More or Ask or one
  screen of them).
- Exact owner words are in this plan; use them verbatim and list them in the PR under "Needs your eyes".
- A production build with Edit mode off is byte for byte `main`'s. The ask-off script still equals `EDIT_SCRIPT` minus
  its marker (worker/editor/ask-acceptance.test.ts).
- Tests run with `PW_CHROME` and an own `PW_PORT`; `npm run check:fast` before each commit.

## Review focus

- Typing over a selection at the limit, pasting past it, and an IME or voice keyboard that inserts many letters at once.
- A tap outside the card while the words cannot be saved: the card stays and says why; nothing is lost.
- Two things under one tap (a heading inside a card link): the innermost still wins; the others are under More.
- An owner with the ask box on and no credits left: tapping still types at once; Ask says when credits are back.
- A page reload in the middle of typing: nothing half-saved; the hint and the bar are right after it.

---

### Task 2: The dispatcher, thing screens, More and Ask

**Files:** Modify `worker/editor/edit-mode/script.ts` (`onTap`, `openFor`, `renderMain`, `textView`, `imageView`,
`buttonView`, `sectionView`, `buildAskLine` and its helpers, `swapPhoto`/`swapView`, keyboard Enter on a field),
`worker/editor/edit-mode/try-it/script.ts` (samples, `askRowsOk`, the live free-command line),
`worker/editor/edit-mode/ask-script.ts` (suggestions on the ask screen), `tests/a11y/edit-sheet-support.ts`
(`startWords` taps the thing and returns the box; new `openMore(page, thing, touch)` and `openAsk(...)`; `openSheet`
keeps meaning "reach the tiles" by going through More), every spec that relied on the Text, Image or Button tile.
Create `tests/a11y/edit-mode-tap.spec.ts`, `tests/a11y/try-it-tap.spec.ts`.

**Behaviour:** the table in spec 5.1. Screen titles are the owner word ("Photo", "Button", "Section"); a section's
sheet has the section's name as its sub line. Rows, in order, with `data-act` keys: photo `choose` ("Choose a photo",
the hero button), `focus` ("Choose what shows"), `describe` ("Describe it"); section `up`/`down` (one row, "Move up",
"Move down"), `hide` ("Hide"), `remove` ("Remove"); fixed `send`; link `go`; then the quiet row `ask` ("Ask") and
`more` ("More"). `moreView`: title "More"; "Something else here?" first when there are other things; today's tiles
with their `data-act` keys; a button's look and "Pick from your files" as rows when a button or photo was tapped; "Send
this to Huston Logic" last. `askView`: title "Ask"; the ask line; with the ask box on, "Or pick one (each uses 1 ask):"
and the chips that fit the word's kind; in the demo "Try a sample:" with only samples that fit the thing, then "For the
whole page:" and the rest; the demo answers a non-command with "On your own site, this asks the AI. Try a sample
below." A chosen photo is saved at once with its old description; the sheet then shows "Does the description still
fit?", the description in quotes and `describe`.

- [ ] Specs first (both projects; touch on the phone, mouse and keyboard at 1280): a tap on a headline opens the card
  with the cursor in it and no sheet, with the ask box off, on with credits, on with none, and in the demo; a photo
  shows three actions and Ask, More; Choose a photo saves one change; a section shows Move, Hide, Remove; More shows the
  tiles and each tile opens its screen; a fixed thing says why; a photo's Ask in the demo has no headline sample; no ask
  request is made by any of it; axe is clean on each new screen.
- [ ] Implement. Update the helpers and every spec that taps a tile first. The whole suite passes. Commit.

