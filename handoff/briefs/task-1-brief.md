> **From the plan header.** Its Global Constraints bind this task. The
> rest is context for the whole plan, not work for this task: your
> requirements are the Task 1 section after the line of dashes.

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

### Task 1: Owner words

**Files:** Create `src/edit-mode/owner-words.ts`, `owner-words.test.ts`. Modify `src/blocks/schema.ts` (`word?` on a
field, `itemWord?` on a list), `scripts/check-content.mjs` (a definition's `word` or `itemWord` off the list fails),
`worker/editor/edit-mode/drafts.ts` (each field entry of the state answer gains `word`; change rows, Undo and Redo
names, the "everywhere" list and refusals use it), `worker/editor/edit-mode/lists.ts` (list views gain `itemWord`),
`src/edit-mode/try-it-pages.ts` and `try-it-docs.ts` (the same `word`), `worker/editor/edit-mode/script.ts` (every
`field.label` on screen becomes `field.word`), a new unit test `worker/editor/owner-words-script.test.ts`.

**Interfaces (produces):** `OWNER_WORDS: readonly string[]` (the list in spec 5.3), `ownerWord(input: { kind: string;
pointer: string; label: string; target?: string; value?: unknown; word?: string }): string`, `itemWord(input: { label:
string; itemLabel: string; type: string; word?: string }): string`, `whyShort(word: string, max: number): string`
("Headlines stay short so they fit on a phone." for Headline, Small heading, Title; "Buttons stay short so they fit on
one line." for Button; else "This spot holds <max> letters, so the page keeps its shape.").

- [ ] Tests first: every field of every registry definition and every document field maps to a word on the list; a hero
  title is "Headline", a button label "Button", an image "Photo", a FAQ question "Question", a team name "Name", a
  testimonial quote "Review", a video title "Title", `/phone` "Phone number", `/address/0` "Address", a price-like value
  ("$45", "from $750") "Price"; an unknown text is "Words". The script test: no `\.label` on a field or slot reaches
  `el(`, `textContent`, `aria-label` or an edit's `label` in `RAW_SCRIPT` outside an allow list of AI-only uses.
- [ ] Draft route: length and emptiness are checked before the build, in owner words: "This headline is 95 letters. It
  fits 90." and "This line can't be empty."; any other validator sentence reaches the owner as "Something in this
  change doesn't fit. Send this to Huston Logic." (the detail is logged as a fixed event). Worker tests for each. Commit.

