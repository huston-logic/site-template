# Batch add-item: report

Worktree: /home/user/site-template/.claude/worktrees/agent-a47b7ccff42e1fd56
Branch: worktree-agent-a47b7ccff42e1fd56 (nothing pushed)
Commits: f39a014 (merge), f0a040b (batch add-item)

## The merge

First merge (PR 6 back end) was a fast-forward. Second (PR 5 back end) had 6 conflicted files:

| File | Resolution |
|---|---|
| AGENTS.md | PR 5's import list plus `edit-mode/post-body.ts`; a doubled `owner-words.ts` removed |
| src/blocks/validate.ts | kept PR 6's fuller comment |
| src/edit-mode/doc-fields.ts | `docEditableFields` returns tapped fields with owner words (PR 5) plus the post body (PR 6); the body has no `word`; `docFieldsAndBody().fields` is typed with words |
| src/edit-mode/doc-fields.test.ts | PR 6 assertions (body) with PR 5's `word` |
| src/edit-mode/item-forms.ts | `newItemFor`: PR 5's form checks and event dates, plus PR 6's whole-body and `image` for posts. PR 6's old event line dropped in favour of PR 5's |
| worker/editor/edit-mode/drafts.ts (`editText`) | both: "Post body changed" and PR 5's photo description / shows-another-part words |

Outside the conflicts:
- src/edit-mode/owner-words.test.ts now uses `docFieldsAndBody(...).fields` (the body carries no word).
- A real interaction bug, fixed in f0a040b: `change-doc` on a post added with a multi-part body would have cut it to the form's one paragraph. Now the other parts stay and the form's words replace only the first plain paragraph. `formValuesOf` shows that paragraph. Tested.

## Request and answer

POST /owner/edit/layout

    { "page": "/help", "action": "add-item", "block": 1, "list": "/photos",
      "items": [ { "image": { "src": "upload:abcd1234", "alt": "..." }, "caption": "..." } ] }

200:

    { "ok": true, "count": 1, "layout": {...}, "list": {...}, "id": "@1",
      "added": 5, "left": 0, "max": 12, "history": {...as any layout answer} }

`id` is the first added item. `list.added` holds every added item. `count` is the draft's change count. `added`, `left`, `max` appear only when `items` was sent (also for one item).

Take back a batch (the change row's own `back.body`):

    { "page": "/help", "action": "remove-item", "block": 1, "list": "/photos", "batch": 1 }

200 adds `"removed": 3`. 400 answers are `{ ok:false, message, problems:[...] }`.

## Owner-facing sentences (word for word; nouns come from the list's item word)

- Change row: `Added 5 photos to Photo gallery` (the name is the section's title, as in "Added section: ..."; the Gallery block's title is "Photo gallery", not "Gallery"). Without the site: `... to a section`.
- A batch of one, or a batch with one item left: the single add's row, `Added photo` or `Added question: Do you deliver?`.
- Undo/Redo label: `added 5 photos on Help`; taking a batch back: `took out 3 photos on Help`.
- Bad item: `Photo 3: ` + exactly what that item would get alone, e.g. `Photo 3: Say what the photo shows in a few words, like 'A baker shaping loaves'.`
- `Send one new item or a list of them, not both.`
- `You can add at most 24 photos at once.`
- Empty list / not a list / bad `batch` shape: `Something in this change doesn't fit. Send this to Huston Logic.` (list) and `Say which item to take out.` (batch).
- Unknown batch: `That item isn't on this page any more. Reload the page and try again.`
- Batch take-back below the minimum: `This section needs at least 2 photos, so these can't be taken out.`
- No room (unchanged): `This section can show at most 12 photos. Take one out before adding another.`

## Body cap

16 KB stays for everything else. `add-item` with an `items` array may be up to 64 KB (the same wide allowance a post body uses; `MAX_POST_BODY` renamed `MAX_WIDE_BODY`, `holdsPost` renamed `mayBeWide`). 24 ASCII gallery items are about 11 KB; 200-letter descriptions in 3-byte characters need more than 16 KB.

## Decisions for the caller to check

- A batch counts as ONE change in `count` (rows and count agree, as a look does). The 40-operation publish cap still counts each item.
- One bad item refuses all, even one past the room left.
- Each item is checked beside the ones before it (photo "all or none" rules behave as one-at-a-time adds).
- Each AddedItem in the draft may carry `batch` (the first id).

## Tests

- New: worker/editor/edit-mode-batch.test.ts (11 tests): one row/one step/publish order, row Take back, one item removed from a batch, batch of one, 12 into room for 4 (`added 4, left 8`), full list, bad third item and bad 13th, content+items and 25 and bad shapes, two owners, route size cap with strict one-write-per-key KV, and the change-doc body case.
- Call budget: new scenario "ten new list items with uploaded photos": 5 outgoing calls, the same as a single add (10 R2 binding reads, one per upload).
- `npm run check`: exit 0; worker tests 2729 pass 0 fail; script tests 1064 pass 0 fail; content, design checks and build pass.
- Playwright (edit-docs, try-it, try-it-events, try-it-lists-hide, edit-mode-events, edit-mode-history): 52 passed. The other browser specs were not run on the merged branches.
- Docs: docs/EDITING.md, the "A list item can be added whole" bullet.

## Concerns

1. PUBLISH call budget (not caused by add, but a batch makes it easy to reach): publish with 3 uploaded photos is 16 outgoing calls; with 10 it measured 23 (temporary local measurement, not committed). About one call per photo, so roughly 13 or more new photos in one publish would pass the 25-call budget, and 24 would still be under Workers Free's 50 but with little margin.
2. An upload that no longer exists is refused by the whole-draft build, so that refusal does not name the item's position. Only the field checks do.
3. The demo (try-it) has no batch form. `npm ci` reported 7 high-severity audit findings (no dependency changed).

## For the screens builder

- Send `items`, not `content`; 1 to 24. Print `added` / `left` / `max` when `left > 0`.
- Render the change row's `back.body` as is: a batch row has `batch` instead of `index`.
- The refusal's item number is inside the sentence (position in what was sent, from 1); there is no separate field.
- `script.ts` and the demo were not touched.
