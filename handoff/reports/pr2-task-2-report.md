# PR 2, Task 2: the dispatcher, thing screens, More and Ask

Branch `worktree-agent-a3a11bbb640c38638`. Commits: `5bd9857` (editor and tests), `59ebef1` (docs, guide, recorders, AGENTS.md),
`f86523b` (Tailwind-safe selectors), `aadb788` (merge of origin/main `42397e9`, PR #127, no conflicts; needed because the
production comparison is against main).

## What was built
- `openThing(ctx)` is the one way in: a tap, Enter or Space, and `?try-it=headline`. Words type at once; the rest opens the sheet on its own screen.
- Thing screens: photo, section, link, taken-out item, logo, catalog piece, hours, fixed. Each ends with **Ask** and **More**.
- The card and the desktop toolbar have Ask and More. Both save first as Done does; words that cannot be saved stay, with the reason.
- A chosen photo is saved at once with the old description and focus, then "Does the description still fit?".
- `moreView` (old tiles, no hero tile), `askScreen` (the only place with the ask line), demo samples with a `fits` list, live free commands in the demo.
- The site's own controls work as for a visitor (`siteControl`). Tap the handle for a taller sheet; a swipe never moves the page.

## Test results
- `npm run check:fast` on the merged branch: passed (2632 and 1058 unit tests).
- Whole browser suite on the merged branch: 864 passed, 0 failed, 126 skipped (tests that skip themselves in one project).
- Production build with Edit mode off, against origin/main `42397e9`: 104 files each, nothing differs. `out/` was rebuilt normally afterwards.
- `handoff:guide --shots`: 8 pictures; photo skipped (the template home has no photo) and publish skipped (the demo never publishes).
- `showcase:record --only phone`: all 8 beats recorded. The computer video was not run. Neither was `test:sheet` (WebKit is not installed here).

## Bugs found and fixed on the way
- A second tap on the handle closed the sheet (the click landed on the page behind the shrunken sheet). It now acts on the click.
- The hours opened at the top of Business, not at the hours.
- The Logo screen told owners to use a Send button that had gone with the ask line; it is back, and on Style for a fixed brand too.
- The dashed hover outline stayed on after a click into words.
- An empty "Try a sample:" label showed on a photo's Ask.
- `[data-act]:visible` in tests and scripts made Tailwind write rules into visitors' CSS. Reworded; caught by the production comparison.

## Decisions to check
1. **The bar has a More button (mine, not in the brief).** Page-wide jobs (social links, areas, menu name, search text, new page, looks) would each take one tap more without it. It can go when Quick changes lands. With changes made, it pushes Exit to a third row of the demo's bar at 390 wide (Task 4).
2. **Add rows straight in More (mine):** "Add a question", "Add a team member" and so on, so add jobs did not get longer.
3. "Where it goes" is in More until Task 3 puts it in the card.
4. A tap on the hours opens Business at the hours (the brief did not cover hours).
5. Two identical "turned off" reasons on a section are said once. A photo save finishes even if the sheet is closed.
6. An item's own Move, Hide and Take out stay under More, Section.

## Owner-facing words new or moved (for "Needs your eyes")
Ask. More. Choose a photo. Choose what shows. Describe it. Does the description still fit? Hide. Remove. Move up. Move down. Take back.
Where it goes. How it looks. Pick from your files. Add a/an <item>. Or pick one (each uses 1 ask): For the whole page: Try a sample:
On your own site, this asks the AI. Try a sample below. Asks are back <when>. Press Enter to change this (screen reader hint).
These hours, This logo (what the ask chip calls them). Handoff guide: the steps in "Changing things by tapping" and the first line of "Asking" (`src/handoff/guide.ts`).

## Tap numbers (ceiling before -> now, all measured by the passing tests)
regular-hours 3 -> 2, fix-words 4 -> 2, swap-photo 4 -> 2, contact-details 3 -> 2, button-words 4 -> 2, about-story 4 -> 2,
hide-and-show 4 -> 3, gallery-photos 11 -> 8, services 11 -> 7, question-answer 11 -> 7. No ceiling went up. Unchanged: book-now 4,
team-member 5, write-post 6, add-event 6, add-video 5, social-links, areas-served, menu-links and search-text 4, new-page 6, logo-colors 3.
gallery-photos has one tap on Close: the sheet stays open after a pick, over the caption.

## Specs
New: `edit-mode-tap.spec.ts`, `try-it-tap.spec.ts`. All others that tapped a tile first were rewritten through the helpers
(`openThing`, `openMore`, `openAsk`, `openChooser`, `typingBox`; `openSheet` means More).
Assertions that no longer have a meaning:
- "The line is on every screen" (`edit-mode-askline`): it is on Ask only; the test now asserts it is absent elsewhere.
- The greyed box, the switched-off microphone and Send, and their note (`try-it-askline`, `try-it-samples`): the demo's line is live. Replaced by a free-command test and the new answer.
- "Rewrite it for me goes back to the tiles" (`try-it-askline`), removed: that row does not exist. Reaching the samples is covered by the Ask tests.
- "The samples sit under the line on the first sheet" (`try-it-samples`), removed: the same is asserted in `try-it-askline`.
- "Suggestions are back" is now "Asks are back". The Text, Button, Image and Piece hero tiles are gone.
- `edit-mode-ask` and `edit-docs`: the ask box is focused by the test, because on touch it no longer takes focus by itself. Automatic focus with a mouse is asserted in `edit-mode-askline`.
- `tap-budgets`: "picked and not yet saved" became "saved at once; after Undo the page no longer shows it".

## Screenshots (looked at)
`/tmp/claude-0/s/141306131677/scratchpad/pr2/shots/`: 01 to 16 at 390 by 844, `w-1` to `w-4` at 1280 by 800. No thing screen is cut off.
On Ask, the demo's answer sentence pushes the last help line out of view (it scrolls). More with three extra rows scrolls by 9 px.

## Concerns
- A section's sub line is the block's title, so an owner reads "Hero" or "Highlights". The spec asks for the name; the word is ours, not theirs.
- "Choose what shows" wraps to two lines in its half-width button.
- Only a real iPhone can show: the keyboard over the card, the camera roll, a swipe on the sheet in Safari.
- One gift-card dark-palette test failed once in an earlier full run and passed in the two runs after it; this work does not touch it.

## Notes for Task 3
- `session.ctx` holds what was tapped. `leaveWords(which)`, `cardDone(next)` and `finishEdit(save, next)` save, then open a screen.
- `linkView` ("Change where it goes") and `lookView` can be opened from the card; then drop "Where it goes" from More and lower book-now.
- The bar's More and the card's More have the same name: in tests use the `data-act="more"` attribute, and never write it with a `:visible` suffix (Tailwind reads it).
- After an axe scan Chromium ignores synthetic touch scrolling: do swipes before scans.
