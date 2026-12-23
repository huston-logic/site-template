# Build 12, PR 5: the screens of "lists, on the page"

Worktree `/home/user/site-template/.claude/worktrees/agent-a82fba85281f63888`, branch `worktree-agent-a82fba85281f63888`, on main e97f84d. Not pushed, no PR.
Commits: the seven replayed (`004bf96`, `6859ed6`, `20b8e0c`, `025c9fe`, `ee9cd1a`, `4a576eb`, `7c7e54d`), then `78d97da` (code), `8d9263f` (specs, sample page, ceilings), `623d853` (own space fix, demo twin, docs), `4add2b2` (numbers).

## Conflicts in the replay
- `drafts.ts`: imports (both kept); `editText` (main's "Hid ..." line, then the back end's day line); the change row (main's `was` and the back end's `today`).
- `lists.ts`: imports, both kept.
- `AGENTS.md`, `taps/ceilings.ts`: merged word by word, no text lost.
- `docs/EDITING.md`: main's "Take out" line, the back end's reviews, change-doc, add-item and days lines.
- `worker/try-it/ask.ts`: the back end's side. `null` is carried and skipped for a day; on words it is still a 400 (main skipped every `null`).
- No text conflict, but two tests failed after it: main numbers two fields with one word, so an event had "Date 1" and "Date 2". The end now goes by "End date".

## Built
- `layers/lists.ts`: Add under every list and collection, handles, the item sheet, the item group in More, the walk through a new item, drawn collection items, the forms, the price and date cards, "Give it a last day".
- `try-it/layers/lists.ts` and `try-it/script.ts`: whole new items, change-doc, reviews (where the page's file allows them), days, added items in the state answer.
- `script.ts`: small hooks; the card's frame is now its own function (`cardUp`); the old add, move, item-row and form functions moved out.
- Shared rules: `HLPrice`, `HLWhen` (event-time), `HLEnds` (ends).
- Marks (`data-hl-*` only, in builds that carry marks): an offer's last day, an event's day, and each post in a list.
- Sample page: offer, price list, before and after, We're hiring. The offer always ends 21 days after the build.

## Changes to the Worker the brief did not name
1. **An event's end moves with its start** (`movedEnd`). The back end refused a later day until the end was moved, and no screen moves the end. It is derived when the change is built: one change, one Undo.
2. **A section's own optional day is offered when it has none** (value null). Without it "Give it a last day" had nothing to save.
3. The old value of a day in a change row (`was`) is in words, not 2026-12-26.

## Words an owner reads (please check)
From the plan or brief, verbatim: Add a question / a photo / an item / a pair / a job / a team member / an event / a post / a video / an episode / a review; Next; Done; Save; Move up; Move down; Hide; Remove; Change the address; Give it a last day; Yes, $450; Fix it; "This list holds 12 photos."; "Publish this section first, then add to it."; "Finish this question, or tap Cancel."; "That's a big change: $45 to $450. Is that right?"; "Type the price as a number, like 45 or 12.50."; "These are a real customer's words and they said I can use them."; "New, not published"; "<Item word> <n>: options" (read out).
New, mine:
- "Job" (new on OWNER_WORDS; rows now say "Job 1") and "End date" (a change name; no screen makes such a change today).
- "Add a paragraph", "Add a section": the same rule applied to the photo with text, text and legal sections.
- "This new question isn't published yet, so it can't be hidden. Remove it instead."
- "New photo", "New pair" (the card's name); "Caption (optional)", "Paragraph (optional)": the word plus "(optional)".
- Used in new places: "Tick the box to say these are a real customer's words." (why Save is off), "Pick a day.", "Choose a photo first.", "Describe the photo so people who can't see it know what it shows.", "This line can't be empty."
- "Day" and "Time" over the date card's boxes; "Ends December 26" (a day given in this draft).
- "New, not published: Pie day" (a new item with none beside it to be drawn from).
- Read out only: "Added the new question, not published."; "Changed the new event, not published."; "Took out the new video."; "Pat Example, new, not published. Change it".
Gone: Take out this item, Move this item up/down, Hide this item, Take out this team member (and the like), Change the video/episode address, Add this team member (and the like).

## Taps, before (PR 2) and after
| Job | Before | After | Budget |
| --- | --- | --- | --- |
| 6 change a price | cannot | 2 | 2 |
| 8 gallery photo | 8 | 4 | 3 (PR 6) |
| 9 add a review | cannot | 4 | 3 |
| 10 add a service | 7 | 3 | 3 |
| 11 team member | 5 | 3 | 3 |
| 12 offer's last day | cannot | 2 | 3 |
| 13 question and answer | 7 | 3 | 3 |
| 14 post | 6 | 4 | 3 (PR 6) |
| 15 event | 6 | 3 | 3 |
| 16 price-list item | cannot | 2 | 3 |
| 20 video | 5 | 3 | 4 |
| 27 hiring off and on | cannot | 3 | 4 |
| 28 before-and-after pair | cannot | 4 | 4 |
Job 9 is one over: the second box and the tick each take a tap. Its ceiling says so. No ceiling was raised.

## Decisions
1. A new item, a price and a day use the card with a mouse too, not typing in place.
2. An item that is only photos (gallery, pair) is one screen with its optional line. Other items ask for the lines first and the photo last.
3. The item's sheet stays open after a move, as a section's does.
4. Hide and Remove share one reason at a list's fewest ("... so this one can't be taken out.").
5. A price save never offers "Also in 2 other places".
6. A new price takes its neighbors' sign and side only, so "from" or "each" cannot be typed into a new price.
7. Add spans the whole grid row: in half a phone's width "Add a team member" wrapped.
8. Dots sit half above the item's top edge, clear of prices, and are hidden while a card or the sheet is open.
9. A video or episode's sheet offers Change the address first, then Remove.
10. In an unpublished events section the design's example events hide once a real one is added.
11. Fixed in passing: closing the phone's file chooser with nothing picked would have closed the sheet or card (the chooser's "cancel" event reaches the dialog). No spec covers it.

## Tests
- `npm run check`: exit 0 (2692 worker and src tests, 1066 script tests), run on the code of 623d853; 4add2b2 changes one doc and passed check:fast.
- Whole browser suite on 623d853: 947 passed, 137 skipped, 0 failed (20.3 min). An earlier full run had 4 failures (2 specs, each in 2 projects), both fixed: a tap on empty space inside a list item was read as "part of the design", and a marks spec needed the empty last day.
- New specs: `edit-mode-lists-page`, `try-it-lists-page` (phone, and 1280 by keyboard). They were written after the first version of the code, not before it as the plan asks.
- Specs changed because the flow changed: lists-hide, tiles, events, build9-tapping (both rigs), sheet-screens, words sweep, tap scripts. The "refused add" spec now types a [[placeholder]] in place of copying one. The spec for hiding the last item now reads the reason beside the button; it used to press and read a refusal.
- `npm run report:taps`: 39 passed, 23 of 33 jobs within budget, 6 cannot be done. The numbers are in the spec's section 11.

## Production comparison (4add2b2 against main)
```
{ "files": { "base": 104, "head": 104 }, "onlyBase": [], "onlyHead": [], "differ": [], "staticDiff": {} }
```
Edit mode is off in this build. No production build with Edit mode on was compared.

## Pictures
`/tmp/claude-0/s/141306131677/scratchpad/pr5/shots/`, names ending -390, -320, -1280. I looked at most of them, not all: the 390 set nearly complete, and the wrap-prone ones at 320 and 1280.

## Concerns
- **Not done: the bar for an ended offer** (design 7.6, "Change the last day" and "Remove"). It was not in this task; an offer whose day passed still cannot be reached in the editor. Picking a past day gives no warning.
- An event's end cannot be changed by tapping, only moved along with the start.
- A new item's walk has no way back to an earlier line. Cancel starts over.
- At 1280 wide the narrowed page can leave the chosen item partly under the site's sticky header. That is `reveal()` in the base script, unchanged.
- A new post or video is drawn at the end of its section; once published it sorts by date, so it may move to the top.
- Real touch keyboards and the phone's own date picker are untested.

## For the next builder
- PR 6: the gallery's Add is `photoStep` in `layers/lists.ts`; the post form is `addDocView`. Both can be replaced from a later layer.
- Extend `ctxFor`, `openSheet`, `teardown`, `update` and `applyLists` the way this layer does (keep the base, call it).
- `openBoxes(slot, spec)` makes a card with your own boxes; `fillNewItem` in `edit-sheet-support.ts` walks a new item in a spec.
- The rig's fake repo holds only `/images/team.png`: a spec that saves a section with example photos must swap them in `fileBlocks`.
- The worktree's `out/` is now a production build: run `npm run build` before any spec.
