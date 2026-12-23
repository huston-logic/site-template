> **From the plan header.** Its Global Constraints bind this task. The
> rest is context for the whole plan, not work for this task: your
> requirements are the Task 4 section after the line of dashes.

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

### Task 4: The hint and the bar

**Files:** Modify `script.ts` (`showFirstHint`, `buildUi`, `update`, `statusText`, `changesView`, `celebrate`),
`try-it/script.ts` (its bar), specs `edit-mode.spec.ts`, `try-it.spec.ts`, `edit-mode-history.spec.ts` and the two new.

**Behaviour:** the hint is a ring on the first headline in view (else the first marked text) that pulses twice (still
under reduced motion) and a small label "Tap to change" beside it; it takes no taps, follows scroll and resize, shows on
every page until the first saved change, and only then sets `hl-edit-hint`; the demo keeps it per tab and Reset brings
it back. The bar, left to right. No changes: "No changes yet", **Exit**. With changes: the count as a button ("1
change", "3 changes"), **Undo**, **Publish**. While a change goes live: "Going live. About five minutes. You can close
this." then the celebration. Your changes (the count's sheet) gains, under its rows: **Show before** / **Show my
changes**, **Redo**, **Discard all changes**, **Undo last change** (when there is one), **Drop last ask** (when there
is one) and **Exit**. The demo: "Demo" before the count; **Publish** says "This is a demo. On your own site, this is
where you publish."; **Reset** sits in Your changes and beside Exit when there are no changes.

- [ ] Specs first, then implement. Commit.

