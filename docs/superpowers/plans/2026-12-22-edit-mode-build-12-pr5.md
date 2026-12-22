# Edit mode build 12, PR 5: lists, on the page

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]` boxes.

**Goal:** Every list an owner can add to shows a plain Add at its end, on the page; every item has a handle with Move,
Hide and Remove; a price is typed as a price; a date can be tapped; an event is a day, a name and a line; reviews can be
added behind a switch that starts off.

**Architecture:** The Worker's list and item actions gain what the new flows need (an item's content with `add-item`,
reopening an item added in this draft, date kinds, the reviews switch). The page furniture (Add buttons, handles) and
the item sheet are one editor layer file with its demo twin, drawn the way section marks and strips are today. Price
rules are an import-free module the card and the Worker share.

**Spec:** `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md`, sections 7.1, 7.2, 7.5, 7.7, 7.8 (and 5.1, 9,
11), and the code map.

## Global constraints

- Nothing is deleted: Remove on a list item is `remove-item` (it can be taken back), on a collection item it archives.
- Add, Move, Hide and Remove never call AI. A review's words are never offered to a suggestion, an ask or a plan.
- The furniture is drawn by the editor in its own hosts (`data-hl-strip`), never by changing a site node's style; it is
  hidden under Show before and while a change goes live; every handle and Add is a 44 px target with a name; all of it
  is reachable by Tab in page order.
- A production build is unchanged with Edit mode off; with it on, pages may gain only `data-hl-*` marks.
- The 25-call budget holds for every changed route; one KV write per key per request.
- Exact owner words are in this plan; list them in the PR under "Needs your eyes".

## Review focus

- A list at its most and at its fewest; a list where every item must have a photo; a list inside a section that is
  itself new and unpublished ("Publish this section first, then add to it.").
- Add, then Cancel halfway; Add, then a tap outside with a required line empty; Add twice quickly.
- A price typed with a comma, with no decimals where there were two, as 0, or as words; a change of more than half.
- An event with no time, one that starts today, and one that ended an hour ago.
- The reviews switch off (today's refusal), on without the tick, and on with it.

---

### Task 1: The Worker

**Files:** Modify `worker/editor/edit-mode/lists.ts` (`add-item` takes an optional `content`, checked field by field in
owner words; a photo is `upload:<id>` with a description; lists that require photos together refuse an item without
one: "Every <item word> here has a photo. Choose one for this <item word>."), `items.ts` and `drafts.ts` (an item added
in this draft can be changed again: action `change-doc { key, values }`; the state answer's `items` carry each added
item's values; `add-doc` for `testimonials` only when the switch is on and `consent: true`, else "Tick the box to say
these are a real customer's words." or today's refusal), `src/edit-mode/fields.ts` and `doc-fields.ts` (`date` and
`datetime` are offered kinds; an event's `/start` and an offer's `/endsOn` are editable), `drafts.ts` `checkShape` (a
date or date and time of the right shape; rows "Date: Saturday, December 26"), `src/edit-mode/item-forms.ts` (events:
"Name", "Day", "Time (optional)", "A line about it"; reviews: "What they said", "Their name", "Who they are
(optional)"), `src/collections/definitions.ts` and `src/blocks/event-time.ts` (an event's start may be a day alone; it
counts as ahead until that day ends; `formatEventWhen` shows no time for it), `site.config.ts`, `worker/config.ts`,
`scripts/config-rules.mjs` (+ `config-rules-reviews.test.mjs`: `editor.editMode.reviews`, default `false`, needs Edit
mode), `worker/editor/call-budget-routes.ts`, tests beside each.

**Interfaces (produces):** `POST /owner/edit/layout` bodies `{ action: "add-item", block, list, content? }`, `{ action:
"change-doc", key, values }`, `{ action: "add-doc", kind, values, consent? }`; state `can: { reviews: boolean }`;
`st.lists[n].itemWord`, `needsPhoto: boolean`, `fields: { name, word, kind, max, required }[]` (what an item holds, for
the new-item flow).

- [ ] Tests first for each rule in Review focus, then implement. Commit.

### Task 2: A price is a price

**Files:** Create `src/pristine/price.ts`, `price.test.ts`. Modify `package.json` (`"src/pristine/*.test.ts"` in
`test:worker`), `src/edit-mode/owner-words.ts` (uses `isPrice`), `worker/editor/edit-mode/script.ts` (the card's price
mode), `scripts/brand-judge.mjs` (flatten it for both scripts), the tap specs.

**Interfaces (produces):** `parsePrice(text: string): { before: string; number: number; after: string; decimals: 0 | 2;
grouped: boolean } | null` (one number only; "$45", "$1,200", "from $750", "$12.50 each", "45 €"; null for two numbers
or none), `formatPrice(parts, number: number): string`, `readTyped(text: string): number | null` ("12", "12.5",
"1,200", "$12"; null for words, 0 or less, more than 9,999,999), `bigChange(was: number, now: number): boolean` (more
than half up or down).

**Behaviour:** a field whose word is Price opens the card with the words around the number shown as they are and one
box for the number (`inputmode="decimal"`), **Done**, **Cancel**, then Ask and More. Done writes `formatPrice`. A big
change asks once in the card: "That's a big change: $45 to $450. Is that right?" with **Yes, $450** and **Fix it**.
Not a number: "Type the price as a number, like 45 or 12.50." A catalog piece's price opens its piece screen at the
price, as today.

- [ ] Tests first (a table of at least 25 prices and typed values), then implement. Commit.

### Task 3: Add, on the page

**Files:** Create `worker/editor/edit-mode/layers/lists.ts` (spliced at `/*HL_LISTS*/`),
`worker/editor/edit-mode/try-it/layers/lists.ts`, `tests/a11y/edit-mode-lists-page.spec.ts`,
`try-it-lists-page.spec.ts`. Modify `script.ts` (the marker; `applyLists` and `paintLists` call the layer; `newView`
rows call the same functions), `routes.ts`, `try-it/editor-js.ts`.

**Behaviour and words:** after the last item of each list and each collection's section, one button: "Add a question",
"Add a photo", "Add a service", "Add a step", "Add a team member", "Add an event", "Add a post", "Add a video", "Add an
episode", "Add a pair", "Add a job", "Add an item" (the item word, with "a" or "an"), "Add a review" only with the
switch on. At its most: the line "This list holds 12 photos." A list in an unpublished section: "Publish this section
first, then add to it." For a list item: the new item is drawn from a copy of the last one with the block's example
words as grey stand-ins; the card opens on its first line; the main button is **Next** until the last line, then
**Done**; a list that needs a photo ends with **Choose a photo** and its description; nothing is saved until the last
Done, which sends one `add-item` with `content`; **Cancel** takes the drawn item away; a tap outside with a required
line empty keeps the card and says "Finish this <item word>, or tap Cancel." For a collection: its form in one sheet
screen with **Save**; the new item is drawn at once from a copy of a neighbour with the form's words, tagged "New, not
published"; a tap on it opens the form again. A review's form ends with the box "These are a real customer's words and
they said I can use them." and Save is off until it is ticked.

- [ ] Specs first (owner rig and demo; phone, and 1280 by keyboard): an Add at the end of each kind of list on the
  sample page; question and answer in three taps; Cancel; the outside tap; the most and the fewest; a team member in
  two taps and reopened; an event with no time; the review form with the switch off and on; axe clean. Implement. Commit.

### Task 4: Each item's handle and sheet, and dates

**Files:** Modify the two `layers/lists.ts`, `script.ts` (`ctxFor`: empty space inside an item is the item; `moreView`
starts with the item's row; the card's date mode), specs as in Task 3.

**Behaviour and words:** each item has a handle at its top corner: three dots, named "<Item word> <n>: options"
("Question 2: options"). It opens a sheet titled with the item word, its sub line the item's first words: **Move up**,
**Move down** (one row), **Hide**, **Remove**, then Ask and More. A collection item's sheet has **Remove** (and
**Change the address** for a video or an episode). Reasons when an action is off are today's sentences. A tapped date
(an event's day, an offer's last day) opens the card with a date box (and a time box for an event with a time),
**Done**, **Cancel**.

- [ ] Specs first: the handle on each kind of item; Move, Hide and Show again, Remove and Take back from the handle in
  two taps; the keyboard order; a date changed by tapping. Implement. Commit.

### Task 5: The sample page, the numbers, the docs, the pull request

- [ ] The four sections of PR 4b join `src/content/sample-site.ts` (price list after services, offer after the hero,
  before and after under the gallery, hiring before the closing section).
- [ ] Job scripts and ceilings for jobs 6, 9, 10, 11, 12, 13, 15, 16, 20, 27 and 28; `npm run report:taps`; the numbers
  go in the spec. First-time owners on those jobs with three personas; fix what they trip on.
- [ ] Docs (`docs/EDITING.md`: "Files and list items" rewritten as "Lists, on the page", "Collection items", the reviews
  switch and its line for Grant; `docs/EDITING-LANES.md`; `docs/BLOCKS.md` on prices and dates; AGENTS.md's Edit mode
  paragraph), `npm run check`, the whole a11y suite, the production-build proof, one review pass and a design critique
  at 390 and 1440, then the PR ("Needs your eyes": every word above, the reviews switch; `Owner note:` "Lists on your
  site now have a plain Add button, and each item can be moved, hidden or removed where it sits."), auto-merge, checks.
