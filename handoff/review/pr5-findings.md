# Review findings for PR 5 (confirmed or unsure after a second reader tried to refute them)

## 1. [important] (code-worker) worker/editor/edit-mode/drafts.ts:1702

**What:** checkDate accepts a past day for an offer's last day (/endsOn) with no refusal or warning, although this PR is what first lets the owner pick that day by tapping. Once published, the offer can no longer be reached in the editor. The build writes only a `hidden` stand-in carrying data-hl-ended (src/edit-mode/markers.ts goneMark), and no editor script reads it.

**Scenario:** The owner taps 'Ends December 26' and picks December 1 by mistake (today is December 22), then publishes. The whole Special offer disappears from the site. In Edit mode there is no bar, no 'Change the last day' and no 'Remove', so only undoing the whole publish brings it back.

**Suggested fix:** Warn or refuse in checkDate and its demo twin when a block's endsOn is before today in the business time zone. Alternatively, ship the 'Ended <day>' bar of design 7.6 before the day becomes tappable.

**Second reader (confirmed):** checkDate (worker/editor/edit-mode/drafts.ts:842; the reviewer's line number 1702 is wrong) checks only the shape of the day, so any real past day saves. dayCard in layers/lists.ts:662 sets no min date and gives no warning, and the demo twin (try-it/script.ts:830) is the same. An existing test even saves 2026-01-03 without complaint. After publish, blockEnded is true once day < today, so BlockRenderer emits only goneMark with `hidden`. A grep finds no editor script that reads data-hl-gone or data-hl-ended; script.ts:897 also has [hidden]{display:none!important}. The section therefore has no fields to tap and no bar. pr5-screens-report.md line 88 admits it: 'an offer whose day passed still cannot be reached in the editor. Picking a past day gives no warning.' The one mitigation is that the change list shows the chosen day before publish.

## 2. [important] (code-script) worker/editor/edit-mode/layers/lists.ts:689

**What:** A half-typed date or time box reads as empty, and the date card saves that as 'remove it'. Nothing checks validity.badInput.

**Scenario:** An offer has last day 2027-01-12. At 1280 the owner starts retyping it, leaving the month blank, and presses Enter, Done or taps outside. day.value is "", the field is optional, so keepValue(slot, null) removes the last day without a word. On an event, a half-typed time (hour only) saves the day alone and drops the time. The same happens in dateStep and in the add form's 'Time (optional)' box.

**Suggested fix:** In dayCard, dateStep and addDocView's Save, if any date or time input has validity.badInput, show an error ('Pick a day.' or the time wording) and keep the card open.

**Second reader (confirmed):** No badInput check exists anywhere in worker, src or tests. dayCard.finish (layers/lists.ts 688-693) turns day.value "" into null; for a field that is not required (offer endsOn) null differs from the saved day, so keepValue(slot, null) runs, and the Worker's checkDate accepts null for an optional date. A half-typed date input reports "" with badInput true. For a datetime, an incomplete time gives time.value "" and the day alone is posted, which passes when the field has dayAlone. dateStep (926-929) and addDocView's Save (1101) read .value the same way. Enter, Done and an outside tap all reach finish.

## 3. [important] (code-script) worker/editor/edit-mode/script.ts:3545

**What:** On the new item sheet for a collection item (and on the sheet of a newly added one), the ask line's free commands act on the whole section.

**Scenario:** Tap the dots on 'Team member 2'. The chip reads 'About this team member'. Type 'take out' or 'hide' and Send. itemHere returns null for ctx.kind 'item' with a doc (item.list is null) and for 'docform', and itemOf(null) is never a hit, so freeTarget returns {section}. The whole team section is removed or hidden. Before this change a tapped collection field turned the chip off (its slot target is not the page).

**Suggested fix:** In freeTarget, return null (or handle the doc: remove only that item, and refuse hide and move) when ctx.kind is 'docform', or is 'item' with ctx.item.doc.

**Second reader (confirmed):** itemCtx for a collection item has slot null, kind 'item' and the section's key, so lineAim turns the chip on ('About this team member'). itemHere returns null because ctx.item.list is null, so freeTarget (script.ts 3545-3553) falls through to { section: e }, and freeRun hides, removes or moves the whole section. The item sheet has the quiet row with Ask, so the line is reachable. Two details: per free-commands.ts the matching words are 'hide', 'remove this' or 'take out this'; bare 'take out' does not appear to match. The docform screen is a form with no quiet row, so the clear case is the item sheet opened from the dots, including a newly added item's.

## 4. [important] (code-script) worker/editor/edit-mode/layers/lists.ts:867

**What:** A pending reload fires between the steps of a new item and throws away everything typed. keepLine calls closeCard() before openStep, and closeCard calls afterClose(), which reloads when pendingReload is set.

**Scenario:** Publish a words-only change (the Add buttons stay, see the next finding). While it is going live, press Add a question and type the question. The poll sees 'live' and reloadSoon() defers because a card is open. Press Next: closeCard runs with session null and no dialog, so location.reload() runs. The question is lost. The same closeCard in sendPend's refusal path (closeCard(); openStep(at, said)) also triggers it.

**Suggested fix:** Do not let afterClose reload while pend is set and not finished (for example, check !pend in afterClose/reloadSoon, and run afterClose after Cancel or the final Done).

**Second reader (confirmed):** publish() with no layout change leaves lay.frozen false and the Add buttons in place, so addItem opens a card. When poll sees 'live', reloadSoon sets pendingReload because session is set. keepLine on Next (867) calls closeCard, which clears session, drops openDialogs to 0 and calls afterClose, which runs location.reload(). Nothing checks pend, and pend.values lives only in memory. There is no beforeunload guard. The later openStep call does not stop the reload.

## 5. [minor] (code-script) worker/editor/edit-mode/layers/lists.ts:139

**What:** The furniture is not hidden while a change goes live unless sections or lists moved. publish() only redraws the lists when layoutChanged() is true, so drawFurniture's st.draft.published check never runs.

**Scenario:** Change a headline and publish. The Add buttons and item dots stay on the page and usable while the change is checked. After a reload they disappear. After a change that ends 'stopped' following such a reload, they stay missing until another layout change, because poll() does not redraw them.

**Suggested fix:** Call drawFurniture() after publish() sets st.draft.published, and again in poll() when the publishing state ends.

**Second reader (confirmed):** publish() calls applyLists only if sectionsMoved; paintAll and update reach only furnitureShown/handlesShown, not drawFurniture, so its st.draft.published check is not re-run and the buttons stay (the Worker then refuses with the PUBLISHING message). After a reload, begin() runs applyLists with published set and draws none. When poll later ends in 'stopped' with lay.published false, it only calls say, paintAll and update, so the furniture stays missing until a later refresh or applyLists.

## 6. [minor] (code-script) worker/editor/edit-mode/layers/lists.ts:886

**What:** If the add-item POST succeeds but the following state refresh fails, the card stays open with the network message, and Done posts add-item again.

**Scenario:** The connection drops after the POST answers and before GET /owner/edit/state does. layoutCall's catch reports NETWORK, sendPend re-enables Done, the owner presses it once back online, and the draft holds the same question twice.

**Suggested fix:** Note when the POST was accepted (res.ok). If only the refresh failed, close the card and retry refresh() instead of re-enabling Done.

**Second reader (confirmed):** layoutCall runs refresh() inside the same promise chain after an accepted POST. If that GET rejects, the shared catch reports NETWORK and returns false. sendPend's then branch sets sent and saving to false and re-enables Done with the card open. A second Done posts add-item again, and lists.ts gives it a new id with no duplicate check, so the draft holds the item twice.

## 7. [minor] (code-script) worker/editor/edit-mode/layers/lists.ts:579

**What:** While the big-change question is up the price box stays editable and repaints the page, but 'Yes' still saves the number captured when the question was asked. A tap outside does nothing and says nothing.

**Scenario:** Price $45: type 450 and Done, so it asks '$45 to $450'. Change the box to 46 without pressing Fix it. The page shows $46, a tap outside is ignored, Cancel is hidden, and 'Yes, $450' saves $450.

**Suggested fix:** On input in the price box, hide the question and show Done and Cancel again.

**Second reader (confirmed):** In priceCard the question only hides s.acts and s.quiet. The price box stays enabled, and its input listener still repaints the page with the new number without hiding the question. finish returns silently while ask is visible, so Enter or an outside tap does nothing. The Yes handler saves the captured text ('$450') whatever the box now says.

## 8. [important] (a11y) worker/editor/edit-mode/layers/lists.ts:179

**What:** Add buttons and item handles are named by item word and number only, so two lists with the same word give controls with identical names (WCAG 2.4.6; the requirement that the name says which list or item).

**Scenario:** Screen reader or voice control on the sample page: highlights and price-list both have a button 'Add an item' (tests/a11y/try-it-lists-page.spec.ts:23) and both have 'Item 1: options'. In a buttons list or by voice the owner cannot tell which list they will change. Two FAQ or two team sections do the same.

**Suggested fix:** When a word repeats on the page, add the section's name (sectionName) to the accessible name or description of its Add button and handles. A role=group labelled by the section on the host would also do it. Keep the visible words at the start of the name.

**Second reader (confirmed):** addButton is labelled only "Add " + withA(itemOne(list)) (lists.ts:179, 220) and addHandle only thing.name + ": options" (line 102), with no section name. tests/a11y/try-it-lists-page.spec.ts expects 'Add an item' in both highlights and price-list, so the sample page has duplicate names, and 'Item 1: options' repeats the same way. Two mitigations bear on severity: the plan itself prescribes "<Item word> <n>: options", and each section is a region labelled by its heading, which helps when reading in order. Neither helps a buttons list or voice control.

## 9. [important] (a11y) worker/editor/edit-mode/layers/lists.ts:241

**What:** A new video or episode drawn on the page is a copy whose play control keeps the copied item's aria-label. plainCopy removes aria-label only from the copy root and from elements with data-hl-f, not from the VideoFacade button (VideoFacade.tsx:69) or the AudioFacade control (AudioFacade.tsx:72/76).

**Scenario:** Screen reader: add a video, then Tab to the new, unpublished card. The play button is announced as playing the OTHER video, by that video's title, and it plays nothing (the clone has no handler). The episode link also loses its href, which leaves an aria-label on a plain a element.

**Suggested fix:** In drawDoc, take the copied play or listen control out of the tab order and accessibility tree, or replace it with a non-interactive box. At minimum remove its aria-label and make it inert.

**Second reader (confirmed):** plainCopy returns early for any descendant without data-hl-f (line 240), and drawDoc never touches the play controls, so the copied aria-label still names the other item. The finding has the two controls swapped. The video control is an <a>: drawDoc line 309 removes its href, so it is not a Tab stop but keeps the stale aria-label. The hydrated episode control is a <button> (AudioFacade.tsx), so it stays in the Tab order, is announced as playing the other episode, and the clone has no play handler. The Tab scenario is therefore real for episodes; for videos only the stale label is left.

## 10. [minor] (a11y) worker/editor/edit-mode/layers/lists.ts:176

**What:** An item's handle is numbered by its file index (ref), not its place on screen, and an added item is numbered by place. The names go out of order after a move and can repeat.

**Scenario:** Screen reader: move question 2 up, and the handles then read 'Question 2: options' before 'Question 1: options'. With three file items and one added, move the added one up once: both it and the third file item are 'Question 3: options'.

**Suggested fix:** Name each handle from its position among the shown items (the loop's place), for both kinds of ref, and use the same number in the move announcement.

**Second reader (confirmed):** Line 176 calls itemName(list, typeof ref === 'number' ? ref : place). list.refs is in the owner's order, and placeInOrder moves the nodes to match. After moving item 2 up, refs [1,0] read 'Question 2' then 'Question 1'. With refs [0,1,'@a',2], the added item gets place 2, so 'Question 3', and ref 2 is also 'Question 3'.

## 11. [minor] (a11y) worker/editor/edit-mode/layers/lists.ts:121

**What:** The 44 px handle reaches above its item (24 px, or 34 px for a text item) into the previous item, so it can sit over that item's words or controls.

**Scenario:** Paragraph lists (photo with text, text, legal) with a gap of about 16 px: a touch or mouse user taps the last words at the right end of the previous paragraph and gets the next paragraph's options. In the FAQ it can overlap the previous question's open/close arrow. Worked out from the offsets; confirm in a browser at 320 px and with 200% text.

**Suggested fix:** Limit the upward offset to the real gap above the item, or give items extra space in Edit mode.

**Second reader (confirmed):** positionHandles puts the 44 px host 34 px above an item that is itself a data-hl-f element, and 24 px above any other item, with z-index 5 and no added spacing. photo-text paragraphs use space-y-5 (20 px), so the handle covers about 14 px of the previous paragraph's box at its right end, enough to catch taps on the end of a full-width last line. In the FAQ the 24 px reach goes into the previous item's bottom padding (12 px on a closed summary, plus the divider), so it can touch the edge of the previous icon. Worked out from the code, not measured in a browser.

## 12. [minor] (a11y) worker/editor/edit-mode/layers/lists.ts:559

**What:** In the price card the words around the number (currency sign, 'from', 'each', 'per person') are loose spans. The box's name is only 'Price' and its description only the error line (WCAG 1.3.1).

**Scenario:** Screen reader: the price box opens focused and reads 'Price, edit text, 45'. The owner does not hear that the page says 'from $45 per person', so they may type the currency or those words again and get the not-a-price error.

**Suggested fix:** Give the two spans ids and add them to the box's aria-describedby, along with hl-card-err.

**Second reader (confirmed):** In priceCard, around() adds plain spans with no ids. The box has only aria-labelledby=hl-card-label ('Price') and aria-describedby=hl-card-err, so the surrounding words are not announced when it takes focus. One part of the scenario is overstated: readTyped accepts a currency sign, so typing '$45' works; only words such as 'from' give the error.

## 13. [minor] (a11y) worker/editor/edit-mode/layers/lists.ts:583

**What:** While the big-change question is shown the price box stays editable, but Enter and Done do nothing and say nothing, and the Yes button keeps the earlier number.

**Scenario:** Keyboard alone: Shift+Tab from 'Yes, $450' back to the box, correct it to 45, press Enter. Nothing happens and nothing is announced; Yes still saves 450.

**Suggested fix:** Hide the question and show Done/Cancel again on any input in the box (the same steps as Fix it).

**Second reader (confirmed):** finish() returns at once with no message while the question is showing (line 583). The box is never disabled, and its input handler neither hides the question nor brings back Done. The Yes button closes over the earlier `text` (line 597). So a corrected number plus Enter does nothing, and Yes saves the old number. The page preview also shows the newly typed number in the meantime.

## 14. [minor] (a11y) worker/editor/edit-mode/layers/lists.ts:924

**What:** The date step of a new item, and the optional line boxes on the photo step (line 1012 area), are not linked to the card's error line, and no box is marked aria-invalid (WCAG 3.3.1).

**Scenario:** Screen reader: 'Pick a day.' or the too-long message is spoken once. Returning to the box later gives no sign it is the one in error.

**Suggested fix:** Add aria-describedby=hl-card-err to these inputs, as priceCard and dayCard do, and set aria-invalid on the box at fault.

**Second reader (confirmed):** dateStep sets only aria-labelledby on its input (line 924), and the optional line inputs in photoStep (lines 1004-1009) have only a label. None is described by hl-card-err. aria-invalid is set nowhere in the cards, only in addDocView. The errors are role=alert, so they are spoken once, as the finding says.

## 15. [minor] (security) /home/user/site-template/.claude/worktrees/agent-a82fba85281f63888/worker/editor/edit-mode/drafts.ts:2138

**What:** The consent tick on a review is enforced only by add-doc (line 2830) and change-doc (line 2124). The draft route (saveAs, through locate at line 1240) still accepts a new /quote or /name on a published testimonial with no consent flag, whether editor.editMode.reviews is on or off. This behaviour existed before the branch and is tested in edit-mode-build7.test.ts:175. However, AGENTS.md line 34 now says a review 'needs the owner's tick (consent: true) on every save', and changeDoc's own comment says new words need the tick again.

**Scenario:** With reviews on, the owner ticks the box, adds a review and publishes it. The next day they tap the quote on the page, type different words and press Done. POST /owner/edit/draft with page item:testimonials/<slug> and pointer /quote saves it with no tick, and it can be published. With reviews off, the same edit to any existing review also works. Only the signed-in owner can do this, so it is a gap in the attestation and not an access hole.

**Suggested fix:** Decide which rule is meant. Either have the draft route require consent: true (and the card show the tick) when /quote or /name of an item:testimonials/ target changes, or correct AGENTS.md to say the tick covers only a review added in this draft.

**Second reader (confirmed):** The draft route calls saveAs (drafts.ts:2138, from 2600-2602). saveAs and locate never look at a consent flag, the reviews switch or the testimonials kind. locate only checks the pointer against docEditableFields, and /quote and /name are allowed there for a testimonial (edit-mode-build7.test.ts:175 saves /quote this way with no tick). CONSENT_WHY is returned only by changeDoc (2124) and add-doc (2830), and changeDoc refuses any item already on the site ('Tap its words to change them'), which sends the owner to the route with no tick. AGENTS.md:34 says the tick is needed 'on every save', and docs/EDITING.md:143 says it goes with 'every save of a review, the first and each change, and the Worker refuses one without it', so both are wrong for a published review. The save behaviour predates the branch and only the signed-in owner can do it. Minor: a gap between docs and code.

## 16. [minor] (security) /home/user/site-template/.claude/worktrees/agent-a82fba85281f63888/site.config.ts:175

**What:** The new comment on the reviews switch says 'No AI ever adds or rewrites a review, on or off.' That is true of the ask box, suggestions and plans, but not of the editor's MCP tools. applyItemOp in worker/editor/operations.ts:438 accepts add_item for testimonials, and set can change one, with no check of the reviews switch or consent. Only the written instruction in worker/editor/instructions.ts:24 limits it. The MCP path is older than this branch; the claim is new.

**Scenario:** Huston Logic leaves reviews false for a client, relying on the comment that no AI can add one. The owner's connected AI app proposes add_item with collection testimonials and status live. The editor builds it, and it can be published after the owner's yes in chat, with no tick and the switch off.

**Suggested fix:** Narrow the comment to 'No ask, suggestion or plan in Edit mode ever adds or rewrites a review; the AI app over MCP is not covered by this switch.' If the switch is meant to cover MCP too, refuse testimonials in add_item while it is off.

**Second reader (confirmed):** site.config.ts says 'No AI ever adds or rewrites a review, on or off.' applyItemOp in operations.ts accepts add_item for any COLLECTION_KINDS value, testimonials included, with status live, and has no reviews or consent check. set can also change a testimonial. In service.ts the reviews setting appears only at line 588, where it is passed on as a dependency; operations.ts and tools.ts never mention it. The only limit on the MCP path is the written instruction 14 in instructions.ts:24, which allows a testimonial the owner gave in the conversation. So the connected AI app can propose a review with the switch off and no tick. The comment is too broad; the MCP behaviour itself is older than the branch.
