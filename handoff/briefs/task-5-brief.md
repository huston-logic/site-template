> **From the plan header.** Its Global Constraints bind this task. The
> rest is context for the whole plan, not work for this task: your
> requirements are the Task 5 section after the line of dashes.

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

### Task 5: The sweep, the ceilings, the docs, the pull request

- [ ] `tests/a11y/taps/words-sweep.spec.ts`: on `/blocks/sample?try-it`, tap every `[data-hl-f]` and section; every
  title, card label and row name is on `OWNER_WORDS` or a fixed word of the editor's own list (`EDITOR_WORDS` in the
  sweep); a definition label never shows.
- [ ] Rewrite the job scripts in `tests/a11y/taps/scripts.ts` for the new editor; lower the ceilings (jobs 4, 5, 7, 17,
  18, 22, 26 and 27 meet their budgets now); `npm run report:taps`; put the new numbers beside the baseline in the spec.
- [ ] First-time owners (spec section 10) on jobs 4, 5, 7, 17 and 22 with three personas; fix what they trip on.
- [ ] Docs (`docs/EDITING.md` "How the owner uses it", "Limits", "The ask box"; `docs/EDITING-LANES.md`; the phone
  check list), `npm run check`, the whole a11y suite, the production-build proof, one review pass and a design critique
  at 390 and 1440, then the PR ("Needs your eyes": every word in this plan; `Owner note:` "Tap any words on your site to
  change them at once; photos and buttons open with one clear choice."), auto-merge, the required checks.
