Your lists screens are accepted in shape: I read the report and looked at the pictures. One fix round before the pull request: the review's findings (four readers, each finding checked by a second reader) and what the first-time owners tripped on. Fix all of it, test first, same branch, same worktree. Do not push and do not open the pull request.

## The first-time owners (33 sessions on your build, each checked; every one finished)

| Job | Taps (hurried, cautious, not technical) | Wrong taps |
| --- | --- | --- |
| A price | 2, 2, 2 | 0 |
| Add a review | 4, 4, 4 | 0 |
| Add a service | 3, 3, 3 | 0 |
| Add a team member | 4, 3, 3 | 1 (the site's Menu, looking for a Team page) |
| An offer's last day | 8, 4, 11 | 4, 0, 5 |
| Add a question | 3, 3, 3 | 0 |
| Add an event | 7, 6, 5 | 2, 0, 0 (the site's Menu) |
| Add to the price list | 4, 4, 4 | 0 |
| Add a video | 4, 5, 3 | 1, 2, 0 (the site's Menu) |
| Hide the hiring part | 3, 3, 3 | 0 |
| Add a before and after pair | 4, 6, 4 | 0, 1, 0 |

That is a very good round. What they tripped on:

A. **A tap on another thing while a card is open goes to that thing.** Two owners had the headline's card open, tapped the offer's last day, and the tap only closed the card: they had to tap the day again. When a card or sheet is open and the owner taps another thing that can change, finish the open one (save what changed; if it cannot be saved, stay and say why, as today) and open the tapped thing, in that one tap. A tap on something that cannot change, or on empty page, only closes, as today. This is in `script.ts` (the tap handler and `finishEdit`), in the owner's editor and the demo; keyboard and mouse the same. Specs: words to words, words to a photo, words to a day, a refused save stays.

B. **A thing that ends says what happens after its last day.** All three asked "does the offer go away by itself, or sit there saying it ended?", and the owners of the hours pull request asked the same of the announcement, plus "does it still show ON that day?". One helper in `src/edit-mode/owner-words.ts`, `comesDownLine(dayText, timed)`, gives the one line under every day box of a thing that ends: with `timed` true, "It shows through December 27, then comes down by itself."; otherwise, "It shows through December 27. After that it comes down the next time you publish a change." (`timed` is in the state answer once the hours pull request is merged; on this branch it is absent, which means the second sentence.) The change's row in Your changes and in the review reads "Special offer: ends December 27" with the same line under it. When you merge `main` at the end (below), switch the announcement's card and screen and the day off's own line to this helper too, in place of "It comes down on its own after ..." and "After ... it stops showing the next time you publish.", in the owner's editor and the demo, and fix the specs that name the old sentences.

C. **A new item is drawn where the published page will show it.** A new event for January 9 landed under January 26. Draw a new event in date order, a new post where its date puts it, and anything with an order where the order puts it; after a change of its day it moves at once. The announced line stays the same.

D. **The event form and card.** The form asks, in this order: Name, Day, Starts (optional), Ends (optional), Where (optional), Description (optional). A tap on a published event's day opens Day, Starts and Ends (both optional): the end stays on the start's day unless the event already runs over several days, in which case it moves with the start as you built it. An end before the start is refused beside the box: "The end can't be before the start."

E. **Boxes are named in the owner's words.** Owners met "Headline", "Paragraph" and "Paragraph (optional)" for a service's name and its description, and for the note under a price. In a list item's walk and sheet: the item's main line is "Name", its second line "Description" (with "(optional)" where it is), a price "Price"; a question keeps "Question" and "Answer", a job "Job" and "Details", a pair "Before" and "After", a team member "Name", "Role" and "About". One table in `src/edit-mode/owner-words.ts` by section type and field, with "Name" and "Description" as the fallback; no definition label reaches an owner.

F. **A new price takes what the owner types.** "3.75" becomes "$3.75", "from 45" becomes "from $45", "$4 each" stays. A number alone gets the currency sign the list's other prices use.

G. **A walk can go back.** From the second line on, the card has **Back** beside Next (what was typed on both lines is kept).

## The review

Read /tmp/claude-0/s/141306131677/scratchpad/review/pr5-findings.md (16 findings, with scenarios, suggested fixes and the second reader's trace). My rulings where a finding leaves a choice:

- 1 (a past last day): do both. (a) Build the bar for an ended thing, design 7.6: where a section whose day has passed stood, the editor shows a quiet bar in its own host, "Special offer, ended December 1", with **Change the last day** and **Remove**; it is found from the build's stand-in for the ended section, is never part of a visitor's page, and is hidden under Show before. (b) In the card, a day before today is not refused (a warning never blocks): one line under the box, "That day has passed. It comes down as soon as you publish.", and the same line under the change's row.
- 2: a half-typed day or time is refused on its box: "Pick a real day." or "Type the whole time, like 6:30 PM."
- 3: the ask line's plain commands on a team member, post, video, episode or review act on that item only: "take out" removes that one item; "hide" and "move" answer "That only works on a section or a list item. Use Remove to take this out." and change nothing.
- 4: a reload that is waiting waits for the whole walk (any card or sheet of the walk open, or between its steps).
- 5: the Add buttons and handles are hidden while ANY change goes live.
- 6, 7, 9, 11, 12, 13, 14: as suggested.
- 8 and 10: names say which list and which place on screen: "Add a question to Common questions", "Question 2 of 4: options"; a number follows the order on screen after a move.
- 15: the draft route asks for the consent flag too when a review's words or name change; without it, the same refusal as the add.
- 16: correct the comment: the ask box, suggestions and plans never add or rewrite a review; the owner's own AI client (the editor's MCP tools) acts for the owner and is outside that sentence.

Your own concerns: an event's end moving with its start and a section's optional day offered when it has none are both accepted. Job 9's ceiling of 4 stays (the tick is a deliberate tap).

## Then

- At the END of the round run `git fetch origin main`. If `main` has moved past e97f84d (the hours pull request is about to land there, with `layers/hours.ts`, a state answer that has `timed` and `today`, and rows in Your changes that fold what was saved together), merge it with `git merge --no-edit FETCH_HEAD`, resolve conflicts keeping both sides' intent, run `npm run sync:config`, and make item B read `timed`. If it has not moved, say so in your report.
- `npm run check:fast` before each commit. On the final code: `npm run check`, the whole browser suite once (port 4843; `npm run build` first), the production comparison (nothing differs with Edit mode off, except `_timed.json` once main is merged), `npm run report:taps`, and fresh pictures (prefix `f1-`, at 390 and 320) of: a tap from one card to another, the day card with its line, the ended bar, a new event in date order, the event form, the walk with Back and the new box names, a new price. Look at each yourself.
- New or changed owner words go in your report's list, word for word.
- One heavy thing at a time; other builders share the machine. End commit messages with the attribution lines your own session's instructions give. Usage is limited: as few turns as the work allows.

Report: append "Fix round 1" to /tmp/claude-0/s/141306131677/scratchpad/reports/pr5-screens-report.md (per finding and per item: what changed and the test that pins it; the words list; test summary lines; tap numbers). Reply as before: status, commits, a one-line test summary, concerns, the report path.
