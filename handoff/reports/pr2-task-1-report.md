# PR 2, Task 1: owner words

Worktree `/home/user/site-template/.claude/worktrees/agent-a3a11bbb640c38638`, branch `worktree-agent-a3a11bbb640c38638`, from `3a7cdd4`.
Commits: `a72df43` (the list, the rule, the check), `578c13e` (editor, Worker, demo), `f8cc169` (docs), and a last one for a spec (`git log`).

## Built

- `src/edit-mode/owner-words.ts`: `OWNER_WORDS`, `ownerWord`, `itemWord`, `whyShort`, `isPrice`, plus helpers `ownerNames`, `changeName`, `thisThing`, `aThing`, `itemWords`, `tooLong`, `wordProblems`, `EMPTY_LINE`, `UNFIT`. `whyShort` is tested but not used yet (next task).
- `word?` on a field, `itemWord?` on a list (`src/blocks/schema.ts`). `check:content` fails a word off the list, for blocks (inside `validateRegistry`) and collections.
- Explicit words, only where the rule was wrong: `contact-form` `/buttonLabel` "Button"; `video` and `video-grid` titles "Title"; catalog description "Description".
- State answer, demo page files, docs files and `sections.json`: each field carries `word`; each list `itemWord`.
- Worker: change rows, Undo/Redo names, Take back, everywhere places, stale messages, refusals, list refusals, ask tour and "changed" names. Demo: the same, in its own code. The visitor's demo ask (`worker/try-it/ask.ts`) too.
- `worker/editor/service.ts` marks a refusal that comes from the validator (`rules: true`); `drafts.ts` turns it into the one plain line and logs `editor_draft_refused` with a count only.

## Shapes

Field entry: `{"pointer":"/items/0/answer","kind":"text","label":"Questions 1: Answer","max":900,"min":1,"required":true,"format":["bold"],"word":"Answer","row":"Question 1, answer","value":"..."}`
`row` is there only inside a list of a section: it is the name a change goes by.

List view: `{"block":0,"pointer":"/items","label":"Questions","itemLabel":"Question","itemWord":"Question","min":1,"max":12,"live":2,"removed":[],"moved":false,"refs":[0,1],"hidden":[],"fileHidden":[],"added":[],"canAdd":true,"canRemove":true}`
(The demo's own list view leaves out `label` and `itemLabel`.)

## Owner-facing sentences, old and new

| Old | New |
| --- | --- |
| `page...: "title" is 95 characters; this block takes at most 90.` | This headline is 95 letters. It fits 90. (for Words: These words are 95 letters. They fit 90.) |
| "Headline" needs some text. / This needs some text. | This line can't be empty. |
| any other validator sentence on a draft save | Something in this change doesn't fit. Send this to Huston Logic. |
| "Photo" needs a description of the photo. | This photo needs a description. |
| "Photo" can keep its photo or use one from your uploads. | This photo can stay as it is, or be one from your uploads. |
| "X" takes text. / takes a photo with a description. / takes only a photo, its description and which part to keep. | This headline only takes words. / This photo takes a picture with a description. / This photo takes only a picture, its description and which part to keep. |
| Introduction: ... (row) | Paragraph: ... |
| Questions 2: Question: ... (row) | Question 2: ... ; Question 2, answer: ... |
| Button: where it goes: /x ; Button: look: link | Button link: /x ; Button look: link |
| Photo: new photo (for every photo change) | Photo: new photo ; Photo description: ... ; Photo: shows another part |
| Took out question 2: Questions | Took out question 2: <its first words> (demo: without the words) |
| Added question: Questions | Added question: <its first words> |
| Reordered: Questions | Reordered the questions |
| added question to questions on Help ; took out question from questions ; moved question up in questions ; put questions back in order ; put back question in questions | added a question on Help ; took out question 1 on Help ; moved question 1 up on Help ; put the questions back in order on Help ; put back question 1 on Help |
| at most 12 questions / at least 2 ideas (from labels) | same sentences, plural of the item word ("items") |
| New question in questions (New screen, two lists) | New question |
| This post title ; This address line ; These words (a name, a review) | This title ; This address ; This name, This review |
| "Something else here?" rows: Heading, Text, Image | the word: Headline, Paragraph, Photo |
| Photo screens' second line: the label | the photo's description in quotes |
| Change photo: <label> (accessible name) | Change photo ; Change photo: Photo 2 |
| Add / Take out this testimonial | Add a review ; Take out this review |
| Demo: "X" can hold at most N characters / needs at least N characters | the Worker's length sentence / This headline needs at least N letters. |
| Demo ask: Headline is over its 40-character limit ; X was changed twice | the length sentence ; The same thing was changed twice. ; This photo's description is N letters. It fits M. |
| Review dialog: rows, then "The old and new words:" and the chat's list | rows only |
| Handoff guide: Read the list of old and new words. | Read the list of changes. |

## Decisions

1. Fields get `row` as well as `word`, because "Question 2" and "Question 2, answer" cannot both be told from the word alone.
2. The Review dialog no longer prints the chat's change list when there are rows. Section 5.3 says the review shows only the owner's rows, and that list is full of definition labels. The owner loses the old words there (Show before has them), and rows cut words at 50 letters. To put it back: `parts.push(rowsList || list)` in `openReview`. The Undo last change dialog has no rows, so it still shows that list, labels included.
3. The plain "doesn't fit" line replaces the validator's sentences for draft saves, asks, lists, sections, looks and the review. A new page, a new item, a catalog piece and prices keep their detail, because those forms point at the part to fix.
4. Names the code writes itself (Title for search, Brand color, Opening hours, the voice's names) are not definition labels. They stay and are not on the list, and the search title keeps its old length sentence with its reason.
5. `itemWord` ends at "Item" for an unknown section type, even when its own label would be a listed word.
6. `isPrice`: at most two words before the amount and three after, so a sentence with a price in it is not a price. "Haircuts from $30" as a headline does read as "Price".
7. The script test bans `.itemLabel` and `.label` on `field`, `slot`, `list`, `inItem`, `found`, `l` and `f`. Four code-written forms are listed in the test by name. No line needs `/* ai-label */` today.
8. Commit trailers name Claude Opus 5.6, not Fable 5.2 as the task said: this session's attribution rule asks for the model that did the work. The commits are not pushed.

## Tests

- New: `src/edit-mode/owner-words.test.ts` (8), `worker/editor/owner-words-drafts.test.ts` (8), `worker/editor/owner-words-script.test.ts` (5), one in `scripts/check-content.test.mjs`. TDD: the module and Worker code were written before most of these tests, not after a failing test. The tests that pinned the old wording did fail first, and were then changed.
- `npm run check:fast`: passes (2605 worker and src tests, 1057 script tests).
- Whole browser suite: the last full run gave 830 passed, 120 skipped, 2 failed. Both failures were `edit-mode-looks.spec.ts:109` (desktop and mobile), which looked for the chat list's "New look: " in the review; the row says "Look: ". I changed that spec and re-ran its file: all pass. The whole suite was not run again after that one spec edit. No failure was put down to load.

Specs changed, all for the new words: `edit-docs` (Title, the empty line), `build10-tap-cases` (Paragraph row), `edit-mode-history` (two rows now start with "Headline", so the match includes the words), `edit-mode-tiles` (a refused add gives the plain line), `edit-mode-sheet` (the business name opens as "Name"), `edit-mode` and `edit-mode-looks` (Review shows rows only), `build9-tapping-*` and `taps/*` (review). `HEADLINE_LABEL` and friends now come from `ownerWord`.

## Production build

`origin/main` (`b20826d`) and this branch, both with `WORKERS_CI=1 WORKERS_CI_BRANCH=main`: 10 of 10 pages the same after build ids and chunk names, 32 of 32 scripts the same, the style sheet the same, no file only on one side.

## Concerns

- **The plain line hides common, fixable mistakes.** Through the draft route it now covers a button that says "Learn more", a photo description that says "photo", a phone number that isn't one, a link to a page that isn't there, a search title another page uses, and a copied list item that holds a [[placeholder]]. All used to say what was wrong. This follows the brief and the spec to the letter, but it tells an owner to write to Huston Logic for things they could fix. I suggest owner-worded checks for these before the build, in this PR or PR 8.
- A step's opening words and its text are both "Paragraph" by the brief's rule, so both read "Step 1, paragraph".
- A change row's place for a document still reads `posts/hello` (`whereWords`), as before. It is not a label, but it is not owner words either.
- A draft saved before this change keeps its old labels until it is published or discarded (no client uses Edit mode yet).

## For the next task (the tap flow in script.ts)

- Use `slot.field.word` for a name, `changeName(slot.field)` for an `edits[...]` label, `thisThing(word)` at the start of a sentence, `itemOne(list)` and `itemMany(list)` for lists. Never `.label`: the script test fails.
- `fieldName(slot)` returns `{name, kind}`; kind is headline (Headline, Title), button, photo or other. A small heading, a question or a price in a heading tag is now "other".
- In the demo, pass `tryKeep` a field, or `{ value, row: "Name" }`.
- `RAW_SCRIPT` is exported for the test. The demo layer tests run the demo script alone, so a new editor helper it calls with a real result must be added to the sandbox in `edit-mode-history`, `edit-mode-build8` and `edit-mode-build8-business`.
- `whyShort(word, max)` is ready but runs only in Node: the script needs its own copy, or the Worker can send the line with the field.
- The tiles still say Text and Image; they are yours to remove.

# Fix round 1

Merged the work branch and `main` first (two true merges; three add/add conflicts, my side kept, each checked against main).

- **Owner-worded rules before the build**: `worker/editor/edit-mode/own-rules.ts`. The decisions are the validator's own functions (`vagueLinkProblem`, `altProblem`, `linkProblem`, `duplicateSeoProblems`, `isPhone`, `isEmail`, now exported). The seven sentences are the controller's, verbatim. They also apply to the ask box. A photo description over 200 letters says "This photo's description is N letters. It fits 200." The demo uses the same sentences for a link and an empty description.
- A link may point at a page the draft makes. A repeated search title or description is checked against pages, posts and new pages, with the draft applied. A broken `mailto:`, `tel:` or file link still gets the catch-all, since none of the sentences fits it.
- **Undo last change**: `undo-rows.ts` compares the site now with the site after the undo and writes rows in owner words. The route asks for them; the chat's `undo_change` answer is unchanged. Its first line was the chat's whole proposal text; it is now "This takes back your last published change. Nothing is live until you publish." (new sentence, for Grant). An undo of a change that never went live has one row: "Your last change stops here. It never went live, so the site stays as it is." Other new row texts: "Takes out 1 question", "Puts back 2 questions", "Removed section: X", "Section back: X", "Sections: back in the order they had", "Page/Team member back on the site: X", "... taken off the site: X", "X: as it was", "X: as it was before the change", "X: the photo before".
- **`was`** on rows whose words changed (Worker and demo), cut at 120 letters, not drawn.
- Tests: `owner-words-drafts.test.ts` (4 more), `undo-rows.test.ts` (2).
