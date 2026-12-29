# The ask box as one conversation (design, 29 December 2026)

Grant's order of 28 December, after he used the live site for half an hour (17 asks: 8 ended in a question, 2 in "couldn't do", 6 saves were cut
off by the server). Build 13, second part. It is built in the template, then ported to hustonlogic.com, before the showcase film.

## 1. His eight points, word for word

1. The AI is one conversation, like a chat. The owner sees their messages and the AI's replies in order, and every new message is sent with the
   earlier ones, so "move it higher" or "no, the other one" works. It survives closing the sheet, switching pages and a failed reply. A failed
   reply says so in the thread and offers "Try again" on the same message. "Start over" clears it.
2. The ask box is always there on every editing screen: a box with the mic, not a small "Ask" link.
3. Photos in the chat: an "Add photo" button beside the mic. A photo added there goes to the owner's files and the AI can use it in that same ask
   ("put this in the gallery", "a new section with these").
4. Limits bend before they refuse. If a section holds 2 photos and the owner wants 3, switch it to a design that holds 3 or 4 when the site has
   one. If it has none, offer "Build it for me". Never just "this section holds 2 photos". Same for any other count limit.
5. When something truly can't be done, say what can be done instead. Asked to move a section to the top: "Nothing can go above the top section, so
   I moved it to second." Do the closest thing, then say it.
6. "Duplicate" beside Move up, Move down, Hide and Remove, for sections and list items, and as an AI step.
7. "That could not be changed" is never shown alone. Say why in plain words. A save stopped by the server's time limit says "That took too long to
   save. Try again.", keeps the change, and retries once.
8. First-time-owner round: a five-message conversation where each message leans on the one before, with a photo added in the third. No dead end.

What does not change: tap edits never call the AI and never cost a credit; the AI only changes the draft, never publishes; a visitor's page carries
no editor code; page text and the owner's words go to the AI as data, never as instructions; the change allow-lists stay.

## 2. The thread (point 1)

**One thread per owner**, kept by the Worker in `askthread:<ownerKey>` (30 days since the last message, at most 60 turns, the oldest dropped).
The browser mirrors it in `sessionStorage` so the screen draws at once after a page load; the Worker's copy wins. One write per request, in the
same flush as the other ask keys. **Start over** deletes it and lets go of what is held.

**A turn:** `{ id, at, page, ask, photos, tapped, state, said, did, about, held }`.
- `id` is made by the browser before sending. A turn sent again with the same id is the same message: if the Worker finished it, it answers what it
  answered then and calls no AI, takes no credit and changes nothing. That is what **Try again** and the one automatic retry rest on.
- `state`: `sending` (browser only), `done`, `say-back`, `question`, `partial`, `nothing`, `refused`, `big`, `failed`.
- `did`: one line per step that landed, with the words before and after ("The headline: “Fresh bread” → “Fresh bread, daily”"), capped.
- `about`: what the turn changed or spoke of, by what stays the same between asks: page path, section key (`3` or `@id`), field pointer, list item,
  document key, upload id. Never the AI's own numbers, which are given anew on every ask.

**What the AI is sent.** Still one user message. `<conversation>` replaces `<earlier>`: the last 12 turns as data (`owner`, `you` = what was
said, `did`, `waiting` for a say-back nobody answered, `about` turned into the ids this very request uses, or "gone"), newest last, at most 6,000
characters, older ones shortened first. The rules say: "it", "that", "the other one", "higher", "again" mean the newest turn they fit; a "no"
after a change means take that change back and do the other thing.
- New step `take_back`: puts the newest ask's change back (what **Drop last ask** does), and stands first; the steps after it are made on the
  page as it then is, all as one history step. Refused with a reason when that change is no longer the newest.
- "yes", "do it", "go ahead" typed while a say-back waits is **Do it**: free, no AI. "undo", "redo" and the other free commands work as before
  and are written into the thread too.
- The guards that read the owner's words (addresses, prices, dates, phone) read every owner message still in the conversation, not only this one.
- About a thing on another page: the reply names the page and gives one button, **Open About and do it there**, which goes there and sends the same
  message again by itself.

**Held answers.** A say-back, a question and a write-up stay when the sheet is closed or the page changes; only an answer, a new message that
replaces it, **Cancel** or **Start over** ends one. They are kept one hour. A later **Do it** says "That waited too long, so the page may have changed."
with **Ask again**, which sends the same words. `sizeup`'s Build works the same way.

**A failed reply** stays in the thread under the owner's message: "That didn't go through." with the reason and **Try again**. No credit is used.

**Limits.** 8 asks a minute instead of 4 (a chat is quick). The month's and the day's credits are settings and stay as they are.

## 3. The screens (points 1 and 2)

**One box, one node, always on the screen.** It has a row: **Add photo**, the text box, the microphone, **Send**. It moves with the owner:
- nothing open, or words typed in place: the first row of the bar at the bottom;
- a sheet or the desktop panel: a foot under the sheet's scroller, on every view, forms included;
- the phone's words card: a row at the card's foot. Sending there first saves the words, as **Ask** did.
What was typed and the photos added stay when it moves. The quiet **Ask** link goes everywhere. What the ask is about shows in the box's own
placeholder and accessible name ("Ask about this headline…") and, on the chat screen, as the chip that can be cleared.
The bar's own second row keeps Quick changes, Undo, Redo, Publish. At 320 by 480 the box is one line until it has focus; the photo and
microphone buttons stay 44 px. Every form's Save stays reachable. The dialogs for review and publish have no box.

**The chat screen** (view `ask`): the messages, oldest first, scrolled to the newest, in the sheet's scroller; the box under it. The owner's message on
the right in a tint with its photos, the reply on the left in plain text; no avatars, no typing dots, one line "Asking the AI…". What a reply asks
for (Do it, Build, answers on chips, a photo's description, Send to a person, Build it for me, Try again) is drawn inside the newest reply with
today's screens' parts, and older replies keep their words but not their buttons. **Start over** is in the head. New replies are announced once; the
history is not read out again. Focus goes to the newest reply when it asks for something, else stays in the box.

**After a change lands.** On a phone the sheet closes so the change is seen, as today; the bar shows the reply's first line over the box with **Undo**
and **See chat**. On a desktop panel the chat stays open. The tour of what changed stays.

**The demo.** With its AI off: the same box, free commands and the sample asks, which now play into the same thread; Add photo works in the tab's memory
and says "Your photo stays in this browser." With its AI on: the tab sends its own last turns, capped, as visitor text.

## 4. Photos in the chat (point 3)

**Add photo** (only with uploads on) takes one or several, prepares and uploads them one after another through the existing route, and shows each as a
small picture over the box with its progress, its problem and **Remove**. Send waits for them. They are ordinary files of the owner's from then on.
- The message carries `photos: [ids]` (at most 12, the most one publish takes). The first call then carries the pictures (768 px WebP), named in order,
  so the AI describes what is in them. "this", "these" mean them. No extra credit.
- A photo with no words: the reply, without the AI, is "It's in your files. Where should it go?" with chips for the places on this page that take one.
- `add_doc` and `new_page` take a photo too. "Needs one of your photos. Add it to your files, then ask again." becomes a question with **Add photo**.
- Later turns can use a photo of an earlier one ("use the second one instead").
- A photo removed or expired since: said by name, with **Add photo**.

## 5. Limits bend, and the closest thing (points 4 and 5)

**A design may hold more.** A variant in a section's definition may set `holds: { <list>: { min?, max? } }`; the checks, the room the AI is told and
the screens read the design the section has. When a list is full and another design of that section holds more, adding switches the design and adds, as
one step, and says it: "That design holds 2 photos, so I changed it to the one that holds 4." By tap the Add button stays and says so before it is
pressed. The same for a minimum when something is taken out.

**No such design:** the reply says the number and offers, in this order, what is true on the site: **Build it for me** (a version of this part that
holds more, with what is in it now; the write-up names the section it stands in for), then **Duplicate this part** when a second one makes
sense, then **Send to a person**. By tap the same three stand where "Take one out first" stood.

**Every other limit**, by tap and by ask, does the closest thing or names it. The table in `src/edit-mode/limits.ts` (one row per limit: the reason, the
closest thing, the button) is the one home of these words, and a test fails a refusal that has no row:

| Limit | What happens |
| --- | --- |
| Move above the top section, below the closing one | moved as far as it goes: "Nothing can go above the top section, so I moved it to second." Already there: says so |
| The most of that section on a page | the nearest section that says the same thing, or a new page |
| 20 sections on a page | "Take one out, or start a new page?" with **New page** |
| Two buttons in a part | "Which one should it replace?" with the two names |
| Fewer than a list's smallest | hide the whole part, or change the item instead |
| 12 new photos, 40 changes, 5 pages, 10 items in one publish | "Publish what you have, then go on." with **Publish** |
| The top section, the contact form and others that must stay | hide what can be hidden, or change its words or design |
| More steps than one answer holds | the first ones are made, the rest is said back as the next step |

## 6. Duplicate, and new parts are whole (point 6)

- **Duplicate** beside Move up, Move down, Hide and Remove, for a section, a list item and a collection item (not a review: it is somebody's own
  words). The copy stands right after the original, as it looks now with its draft changes, and is one history step. A section's copy has no
  anchor of its own until something links to it; a section that may stand once on a page says so and offers what section 5 says. A post's copy gets its own
  address and starts as today's date. As AI steps: `section` and `item` take `do: "duplicate"`.
- **A new section can be changed like any other before it is published:** add, take out, move and hide its items, change its design, hide it. Today
  each of these is refused on a section with an `@id`, which would end a conversation at its second message.

## 7. Saves that are stopped, and words of failure (point 7)

- Every POST of the editor carries a request id. The Worker keeps the last 8 with their answers in the draft itself, in the same write as the
  change, so a request sent again is answered, never made twice. `publish`, `request`, `catalog/new` and an ask are covered the same way.
- A stopped save (a 5xx with a page instead of an answer, or no answer at all after the request left) is sent again once by itself, with the same id. If that
  fails too: "That took too long to save. Try again." (a time limit: Cloudflare's 1102 page), "Something went wrong on our side. Try again." (any other
  5xx), or today's "Couldn't reach the site." (no connection). What was typed stays where it was typed; **Try again** or Enter sends it.
- The photo upload tells a stopped request from a signed-out one too.
- "That could not be changed.", "...saved." and their kind are gone from the scripts: one helper takes the Worker's reason, and where there is none says
  which thing did not work and what to do. The Worker's own vague answers (list in the plan) each get a reason and a next step. A test reads the
  scripts and the Worker's answers for the old words.

## 8. How it is proven

- Unit tests per point; the AI's requests are held to `anthropic-rules.ts`; every KV key once per request; the acceptance conversations of
  section 9 through the Worker with a stand-in AI, and with a real model's kept answers (`npm run asks:cases`, `tests/asks`).
- Browser specs at 390 by 700, 320 by 480 and 1440, touch and keyboard, axe on every new screen; the box on every view id by a sweep.
- One first-time owner in the middle (cheap), three at the end, from screenshots only, with the conversation below and two of their own.

## 9. The conversation that must work

On the bakery sample, five messages, each leaning on the one before: "add a section about our wedding cakes" → "move it higher" → (with a photo)
"put this in it" → "make the title shorter" → "no, the other one was better, and duplicate the section". And: "add a third photo" to a
section that holds two; "put the hours at the very top"; closing the sheet and switching the page in the middle; a reply that fails, then **Try again**.

## 10. Decisions after a fresh read (they win over the sections above)

1. **An ask cut off half way.** Before the AI is called the Worker writes `askrun:<ownerKey>:<id>` `{attempt, until, charged}` once, straight to KV, and
   lets it expire (never a second write in the same request). A change made by an ask saves the ask's id, its message and its landed lines in the draft
   in the same put. The ask runs inside `ctx.waitUntil` and the browser sends it with `keepalive`; that covers a small ask, but a Build can still be cut.
   A repeat looks in the draft, then the thread, then `askrun`: before `until` it answers "still running" and the browser asks again every 5 seconds;
   after `until` it runs again on the credit already taken.
2. **What `about` points at after a publish.** An `about` of a section, field or item also keeps `was: { type, says }` (its first words). It is used only
   when what stands there now still matches, else the one place on that page that matches, else "gone".
3. **The same id is the same message, never the same words again.** Only the automatic retry, and Try again on a turn with no answer, reuse an id. Ask
   again, **Open ... and do it there**, and Try again after an answer that couldn't be used are new turns. The newest turn also keeps the whole answer
   (`answer`), dropped when a newer turn comes; an older id is answered with its `said` and `did`.
4. **Who owns what**: the plan, corrected.
5. **Request ids in the draft.** The draft keeps `sent`: the last 8 `{id, count, made?}` (`made`: the new section, item, page or document key), never the
   whole answer. It is outside Undo's snapshot and the change comparison, survives discard and publish, and keeps the key alive when all else is empty. A
   repeat rebuilds layout and lists from the draft as it is now. Refusals are not kept; they are judged again.
6. **Publish and uploads.** A publish whose proposal is gone, or that finds a change open, looks for the pull request on the branch named after that
   proposal; if it is there, it settles the draft and answers with its number. An upload's id is made from its request id, and adding one that is
   already there answers it without counting again.
7. **`take_back`.** Each landed turn keeps its history stamp. It is made only when the draft's `lastAsk.plan.step` is the newest turn's stamp, else refused
   with the reason. After it, `runSteps` reads the outline again from the buffered draft, and a step whose target is no longer there is refused by name.
8. **A typed yes** presses the button that is showing: Do it is free, Build costs what the button says; with a detail missing, the question is asked again.
   Any new message the AI answers ends what was waiting; free commands don't. A reply that never came costs nothing; one that couldn't be used says
   "That didn't work, and it used one ask."
9. **Free commands and Undo in the thread.** `POST /owner/edit/ask/note {id, ask, said, page}` adds a free turn after it has run. When `<conversation>` is
   built, a turn whose history stamp is no longer among the undo steps, and that was not published since, is marked `taken_back`.
10. **Two writers.** The thread is read again just before it is written, and joined by id. Start over writes `{clearedAt}` instead of deleting, and a turn
    that began before it is not added. The browser keeps its own `sending` turns the Worker doesn't have, and asks for them by id when the page loads.
11. **Guards read two texts:** `ask` (this message and the ones it answers) for write-ups, time questions, prices and percents; `said` (every owner message
    kept) only for web addresses, phone numbers and email addresses.
12. **Twelve photos.** `maxPlanPhotos` becomes 12, and the turn's own photos always go to the plan, whatever `size_up` names. A place chip sends "Put this
    in <place>" as the owner's next message with the same photos: one ask, and the AI writes the description from the picture.
13. **The phone's keyboard.** While the box has the focus, its home is lifted by `innerHeight - visualViewport.height - visualViewport.offsetTop`, and the bar's
    second row, or a form's Save row, is hidden until it loses it. The box moves only when a screen opens or closes, gets its focus back in the same
    step if it had it, stops the microphone, and keeps the photo input inside its own node. A real iPhone and Android are Grant's walk: our browser
    tests show no keyboard.
14. **Offers by tap, and new sections.** `POST /owner/edit/ask/offer {page, block, list, limit}` writes `askout` with words written in code. It is offered only
    with the ask box on and big builds available; else the owner gets Duplicate and Send to a person. A list action, Duplicate or a button on a new
    section first folds that section's edits into its content and removes them, then changes the content itself. Design and hidden are set on the entry and
    published in `insert_block`. Steps name a list by section key, not by number.

**The chat screen, after the film's notes.** The newest message stands right above the box and older ones move up; two exchanges fit a phone. A reply is one
heading, one or two short lines, then its one main button; cost, reach, Change my ask and Cancel are smaller and under it. A photo in a message is
at least 120 px wide. The reply arrives in one piece. After a yes the sheet closes by itself. The names **Microphone**, **Add photo**, **Send**,
**Build**, **Do it** and the reply's heading do not change from screen to screen.
