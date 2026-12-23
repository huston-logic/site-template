# Build 12, PR 5: the back end of "lists, on the page"

Worktree `/home/user/site-template/.claude/worktrees/agent-ab6ebcd94cb145cf5`, branch `worktree-agent-ab6ebcd94cb145cf5`. Not pushed.
Commits: `735caf7` merge of 39cf6ed, `a1b6c7b` price, `8d41686` reviews setting, `db496b4` the Worker, `3f9d821` specs and docs.

## The merge
main's PR 1 is newer than the PR 1 commits under 39cf6ed, so 39cf6ed's side does not hold both changes. In each conflict I kept main's side and added the owner-words lines (`OwnerNames` import, "Add a review" in the tap scripts). `git diff --cached --stat HEAD` before the commit matched `git diff --stat 3a7cdd4 39cf6ed` (57 files, 894 and 288 lines).

## Built
- `src/pristine/price.ts` (import-free, no lookbehind): `parsePrice`, `formatPrice`, `readTyped`, `bigChange`. `isPrice` uses `parsePrice`, and still wants a currency sign and few words around it.
- `src/edit-mode/new-item.ts`: `newItemFields`, `needsPhoto`, `checkNewItem`. Used by the Worker's list views, by `add-item`, and by the demo's page files.
- `src/edit-mode/fields.ts`: kinds `date` and `datetime`; `isAskable` keeps days out of every ask and plan.
- `src/edit-mode/item-forms.ts`: the event and review forms, `addFormFor(kind, {reviews})`, `changedItem`, `formValuesOf`, `isDay`, `isDayAndTime`, `CONSENT_WHY`, `PICK_DAY`.
- `src/blocks/event-time.ts`: a start may be a day alone; `whenWords` for rows. Schema: `dayAlone: true` on a `datetime` field. An event's `place` and `description` are now optional, because the form no longer asks for a place and the line is optional.
- `editor.editMode.reviews`: `site.config.ts`, `worker/config.ts`, `config-rules.mjs` (true needs the editor and Edit mode on).
- `scripts/brand-judge.mjs`: `HLItems.forms` leaves the review form out; it is `HLItems.reviewForm`. Otherwise today's demo script would offer a review form in an added reviews section.
- Not touched: `script.ts`, `ask-script.ts`, `try-it/script.ts`.

## Shapes: `POST /owner/edit/layout`
- `{page, action:"add-item", block, list, content?}` -> `{ok, count, layout, list, id:"@1", history}`. `content` example: `{question:"..", answer:".."}` or `{image:{src:"upload:<id>"|"/images/..", alt, focus?}, caption?}`.
- `{page, action:"add-doc", kind, values, consent?}` -> `{ok, count, item:"events/bread-fair", word:"event", history}`.
- `{page, action:"change-doc", key:"events/bread-fair", values}` -> the same answer. The key never changes, even when the name does. No `consent` is asked for again.
- Refusal: 400 `{ok:false, message, problems:[..]}`.
- Event values: `{name, day:"YYYY-MM-DD", time?:"HH:MM", description?}`. A whole `start` and a `place` are also taken (plans and the demo's sample use them).
- Review values: `{quote, name, role?}`.
- Days: `POST /owner/edit/draft` with `YYYY-MM-DD`, or `YYYY-MM-DDTHH:MM` for an event; null takes out an optional one.

## Shapes: the state answer
- List view, added keys: `needsPhoto: boolean`, `fields: [{name, word, kind:"text"|"image"|"date", max?, required, example?}]`. The demo's `lists` carry the same.
- `items: [{key, kind, word, name, values}]`: items added in this draft (no catalog pieces). `values` fills the form again; an optional answer left out is `""`.
- `can: {reviews: boolean}`: always there, also in the status answer.
- Day fields: `{pointer:"/endsOn", kind:"date", label, required, word:"Date", value}`; an event's `/start`: `{kind:"datetime", dayAlone:true, ..}`; `/end`: `{kind:"datetime", required:false, ..}`.
- `collections[].fields[]`: kinds `date` and `time`, and `optional?: true`.

## Owner-facing sentences
From the brief or already in use: "This question is 150 letters. It fits 140."; "This line can't be empty."; "Say what the photo shows in a few words, like 'A baker shaping loaves'."; "Every item here has a photo. Choose one for this item."; "That one is already on your site. Tap its words to change them."; "Tick the box to say these are a real customer's words."; "Pick a day."; "The end can't be before the start."; "Something in this change doesn't fit. Send this to Huston Logic." (unknown keys); 'Fill in "Day".'; "Say which item."
Labels: Name, Day, Time (optional), A line about it; What they said, Their name, Who they are (optional).
New, mine (please check):
- "Choose a photo first." (a gallery, where "Every photo here has a photo" reads badly)
- "Choose a photo from your uploads."
- "This description is 239 letters. It fits 200."
- "The other items here have no photo, so this one can't have one."
- "Pick a time too." (an event's end given as a day alone)
- '"Time (optional)" needs a time, like 18:30, or nothing.'
- "This question needs at least N letters."
Rows: "Added question: Do you deliver?", "Date: Saturday, December 26" (", 6:30 PM" with a time, ", 2027" in another year), "Date: removed". Undo: "changed team member: Bea Coles", lower case like the other steps (the brief wrote "Changed").

## Decisions
1. Without `content`, `add-item` is as before.
2. A video list's address is offered as text with the word "Link" (300 letters) and judged by the video rules; without it such a list could not take a new item.
3. An event's end stays a day and a time. Only the start may be a day alone.
4. A day-alone event with an end earlier that day still counts as ahead until the day is over.
5. `change-doc` keeps what the form does not ask for (a place a plan gave), the date and the order.
6. A plan's event needs a name and a start; its place and description may be missing.
7. Commits name Claude Opus 5.6, not Fable 5.2: this session's attribution rule asks for that.

## Tests
- Price module: test file first, failed on the missing module, then passed. `new-item.ts`, the event rules and the field kinds were written together with their tests, so those tests were not seen failing first. `edit-mode-pr5.test.ts` (15 tests) was written before the draft and route code, but its first run came after that code; the failures then were its photo fixture and one missing prompt argument.
- `npm run check`: exit 0 (2661 worker and src tests, 1062 script tests).
- Browser: the eight files you named plus `tap-budgets` and `edit-mode`: 173 passed, 43 skipped, 0 failed, no re-runs. The rest of the suite was not run. During that run I added a small guard to `item-forms.ts` (an unknown kind such as "constructor" is refused, not a crash); the browser files were not run again after it, the Worker tests and the full check were.
- Call budget: every new scenario makes 5 outgoing calls (limit 25).
- Production build against main: 104 files each side, all four lists empty.

Specs changed: `edit-mode-events`, `try-it-events` (Starts, Place and Description became Day, Time (optional) and A line about it); `taps/scripts.ts` add-event (same boxes; the "At the shop" check is gone because the form has no place; still 6 taps); `taps/ceilings.ts` (its reason). `events.test.ts`: a day alone is now valid, so that old refusal is replaced by new ones. `edit-mode-lists.test.ts`: the two new keys.
Docs: `docs/EDITING.md`, `docs/BLOCKS.md`, `docs/blocks.json`, `AGENTS.md` (Worker import list, reviews).

## Concerns, and for the page furniture
- **Until the script is rewritten, Day and Time are plain text boxes** with no hint of the format, so do not ship this alone. The tap script types the day; switch it to `setDate` when the box is a date box.
- With the reviews switch on, today's script sends no `consent`, so it always gets the tick sentence.
- The demo still refuses reviews, on the sample page too (`site.can.reviews` is true there but unread). Its `newItemFor` takes `{reviews: true}` as a sixth argument.
- The demo has no `change-doc` and no `content` yet; `checkNewItem` is not in its bundle.
- `OfferBlock` and `EventListBlock` do not mark their dates, so they cannot be tapped yet.
- **An offer with no last day cannot be given one by tapping:** absent optional fields are not offered, and the offer's example has none.
- **Moving an event later than its end is refused** until the end is moved first. The screen should send the end first, or shift both.
- A site's own list whose items need a kind the form cannot ask for (a choice, a nested list) gets the plain "doesn't fit" line. No template section has one.
- `needsPhoto` is false for a gallery; there the photo field is `required: true`.

# Fix round 1

Every new test was seen failing before its fix (5 failing tests across three files), then passing.

## Findings 1 and 3: the demo ask refused every page with a day on it
- `worker/try-it/ask.ts`: `readPage` accepts and carries `date` and `datetime` fields; `buildPrompt` already leaves them out. An unknown kind still refuses the page. `draftEditsOf` skips an edit on a day.
- Also: `parseEdits` now takes a `null` value, which is how a day that was taken out is saved. Before, it refused the whole request. `null` on words or a photo is still a 400. `TryItEdit.value` in `contract.ts` allows it.
- Tests: `worker/try-it-ask.test.ts`, "a page with a day on it (build 12)" (3 tests). The page file is made by the real `tryItPage`, so a kind the build adds later is covered for sections used there. They pin: an ask about the headline and one aimed at the offer; a day changed, taken out or emptied in the tab, for an ask and a suggestion; the day never reaches the AI; a suggestion for a day, the same day sent twice, and an unknown kind are 400.
- Checked for the same fault, none found:
  - `ask/prompt.ts` `buildPrompt` and `ask/plan.ts` `buildPlanContext`: filter with `isAskable`.
  - `ask/plan.ts` `readPlan` and `runPlan`, `ask/service.ts` applying changes (line 414): only see offered fields.
  - `ask/service.ts` `suggest`: refuses only when the tapped field itself is not words.
  - `ask/service.ts` `withoutTakenOut`: does not look at the kind.
  - `ask/suggest.ts`, `provider.ts`, `big-build.ts`: read no page fields.
  - `worker/try-it/ask.ts` `suggestion` and `problemsOf`: per field only.
  - `drafts.ts` `placesHolding`, `lists.ts` `firstWords`, `try-it-docs.ts`: skip or keep one field, never the page.

## Finding 2: changing a review
- `drafts.ts` `changeDoc`: a review whose quote or name differs from the saved one needs `consent: true`, else `CONSENT_WHY`. A change to "Who they are" alone needs none. That case does exist today, so decision "No `consent` is asked for again" above no longer holds.
- The answers are checked first, so an empty quote still says 'Fill in "What they said".'
- Tests: `edit-mode-pr5.test.ts`, "with the switch on a review needs the tick..." (new quote or name without the tick refused and nothing stored, with it saved, role alone saved) and "the route passes the new parts..." (400 without, 200 with).

## Finding 4: a price that starts with a point
- `parsePrice` returns null when a point or comma sits directly before the first digit.
- Tests: `price.test.ts`, null table: "$.50", ".50 €", ".50 each", ".50", ",50 €"; "0.50 €" still parses.

## Owner-facing sentences
None new, none changed. "Tick the box to say these are a real customer's words." now also answers `change-doc`.

## Checks
`npm run check`: exit 0 (2664 worker and src tests, 1062 script tests). No browser specs run: nothing they load changed (the specs that name `/api/try-it/ask` were not touched). No production comparison was repeated.

## For the script builders
- Demo script, `tryEditsToSend` (`try-it/script.ts` about line 2341): it reads `v.alt` when a value is not text, so a day taken out (`null`) would throw there. Send `null` as it is, or leave days out.
- The review form must send `consent: true` with `change-doc` when the quote or the name changed; the simplest is to send the box's state every time.
