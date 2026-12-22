# Edit mode build 12, PR 2: tap it, change it

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]` boxes.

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
fit?", the description in quotes and `describe`. From the first-time owners on `main` (spec section 10, baseline): a
tap on a control of the site that is not content (the header's Menu button) does what it does for a visitor; a swipe on
the sheet scrolls the sheet, never the page behind it; a tap on the sheet's handle makes a cut-off sheet taller; no
screen's buttons are cut off at 390 by 844.

- [ ] Specs first (both projects; touch on the phone, mouse and keyboard at 1280): a tap on a headline opens the card
  with the cursor in it and no sheet, with the ask box off, on with credits, on with none, and in the demo; a photo
  shows three actions and Ask, More; Choose a photo saves one change; a section shows Move, Hide, Remove; More shows the
  tiles and each tile opens its screen; a fixed thing says why; a photo's Ask in the demo has no headline sample; no ask
  request is made by any of it; axe is clean on each new screen.
- [ ] Implement. Update the helpers and every spec that taps a tile first. The whole suite passes. Commit.

### Task 3: The card, limits and the same words elsewhere

**Files:** Modify `script.ts` (`openCard` to `cardDone`, `makeEditable`, `openToolbar`, `updateCounter`, `cardCount`,
`atLimit`, `commitText`, `askSame`), `try-it/script.ts`, `ask-script.ts`, `worker/editor/edit-mode/ask/service.ts` and
`suggest.ts` (a suggestion may be given `typed`, the words in the box, capped at twice the field's limit). Tests in the
two new specs and `worker/editor/edit-mode-suggest.test.ts`.

**Behaviour:** the card's label is the word; under the box the count, always: "38 letters left", "1 letter left", "No
letters left", "12 letters too many", "1 letter too many". Typing and pasting past the limit are allowed. Over the
limit: Done is `aria-disabled` and says "Too long to save. Shorten it, or tap Cancel."; one line, `whyShort(...)`; with
the ask box on and credits left, **Shorten it for me** ("uses 1 ask") lists up to three versions that fit, each a button
that puts it in the box; in the demo it gives one prepared version (the words cut at a word to fit) tagged "Sample".
Actions: **Done**, **Bold** (only where bold is allowed; the Format row goes), **Cancel**; a button's card has **Where
it goes: <page name or address>** in place of Bold; then the quiet row **Ask**, **More**. Done, a tap outside, Ask, More
and Where it goes all save first; when the words cannot be saved the card stays and says why; a tap outside never opens
the thing under it. The in-place toolbar (mouse) holds the same controls in the same order. After a save, when the old
words stand elsewhere, a quiet line above the bar: "Also in 2 other places. Change those too?" with **Change them too**;
it goes at the next tap; the blocking "Change it everywhere?" dialog goes.

- [ ] Specs first: the count from the first letter; over the limit and back; select all and type at the limit; a paste
  of 300 letters; Done refused with its sentence; a tap outside saves, and with words too long it stays; Cancel and
  Escape drop; Bold with one tap; a button's Where it goes saves the words first; Shorten it for me costs one credit
  on the rig and none for typing; the demo's Sample; the "Also in" line and its one Undo step.
- [ ] Implement. Commit.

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
is one) and **Exit**. After each save one line shows above the bar for four seconds (polite): "Saved. It goes on your
site when you tap Publish." The demo: "Demo" before the count, which reads "1 change" (the words "only in this tab" go:
first-time owners did not know what a tab is); its saved line is "Saved in this demo. Your real site does not change.";
**Publish** says "This is a demo. On your own site, this is where you publish."; **Reset** sits in Your changes and
beside Exit when there are no changes.

- [ ] Specs first, then implement. Commit.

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
