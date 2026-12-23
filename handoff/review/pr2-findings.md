# Review findings for PR 2 (confirmed or unsure after a second reader tried to refute them)

## 1. [important] (code-worker) worker/editor/edit-mode/undo-rows.ts:62

**What:** The 'Undo last change' review leaves out real reversals whenever the same file also has at least one visible row. The fallback in orWhole (lines 56-60) fires only when a file produced no rows at all. sectionRows compares list length, text and image fields, section hidden and variant, but not an item's own `hidden` flag. Item and catalog rows compare only docEditableFields, so a video or episode `url` and a piece's price, available, filters or options are never listed.

**Scenario:** One publish hides a FAQ question (items[2].hidden) and changes the page headline. Undo last change shows only the headline row, and publishing it also puts the hidden question back on the page without saying so. The same happens for a piece whose description and price (or availability) were published together, where only the description is listed.

**Suggested fix:** In sectionRows, add a row when a list item's `hidden` differs ('Shows again question 3' or 'Hides ...'). In the items branch, compare `url` and the catalog whole fields (pieceWholeField names) and add a row for each that differs, or add the 'as it was before the change' row whenever an uncompared key differs.

**Second reader (confirmed):** orWhole (undo-rows.ts 60-64) adds its fallback row only when a file gave no rows. sectionRows checks a list only for a length change, then text/image fields from blockFields, which never emits an item's `hidden`. Hiding a list entry is a real owner edit (ITEM_HIDDEN_RE, drafts.ts 1118). So for an undo of 'headline + hidden question' on one page, only the headline is listed. Item rows use docEditableFields, whose ITEM_FIELDS leave out a video/episode `url` and a piece's price, available, filters, options and photos, all editable in drafts (1044, 1057), so those go unsaid next to a visible row. script.ts 6343-6359 shows the rows in place of the full changeList, so the owner does not see the missing reversal. undo-rows.test.ts covers only the file-with-no-rows case.

## 2. [minor] (code-worker) worker/editor/edit-mode/own-rules.ts:65

**What:** A vague menu name is not pre-checked, so it reaches the validator and the owner now reads only 'Something in this change doesn't fit. Send this to Huston Logic.' The owner could fix it by typing another word, but the message does not say so.

**Scenario:** In the sheet's page settings the owner sets 'Name in the menu' to 'More' (or 'Here'). locateMeta accepts it, validate.ts line 685 refuses it with vagueLinkProblem, problemsWith turns that into UNFIT, and the owner is told to contact Huston Logic about an ordinary word choice.

**Suggested fix:** In ruleRefusal, for a page target with pointer '/menu/label', return an owner-worded sentence when vagueLinkProblem(value, "") is not null. Add a case to owner-words-drafts.test.ts.

**Second reader (confirmed):** ruleRefusal's label check (own-rules.ts 65) needs field.word === 'Button'. The menu field from META_FIELDS (drafts.ts 689) has no word, so '/menu/label' falls through to null. validate.ts 685 then refuses 'More' or 'Here' (both in VAGUE_LINK_TEXT) through validateSet, which returns rules: true (service.ts 528). saveAs calls problemsWith with detail false for a page, so ownerProblems replaces the reason with UNFIT. It applies only where the page has a menu entry and fixedMenu is off.

## 3. [minor] (code-worker) src/edit-mode/owner-words.ts:228

**What:** Two different fields in one list item get the same change name when both map to the same owner word. The definition labels that told them apart are no longer used.

**Scenario:** In a before-and-after section the owner replaces both photos of pair 1. Both pointers (/items/0/before and /items/0/after) are named 'Item 1, photo', so Your changes shows 'Item 1, photo: new photo' twice, and Undo, the 'Also in' places and the AI plan's report cannot say which is before and which is after. The two business address lines likewise both read 'Address'.

**Suggested fix:** Give the two before-after image fields distinct names, for example by having ownerNames append 'before' or 'after' (or the line number for /address/<n>) when the word alone is shared by sibling fields.

**Second reader (confirmed):** ownerWord returns 'Photo' for every image without a `word`, and before-after/definition.ts sets none on `before` or `after` (labels 'Photo before' and 'Photo after'). ownerNames therefore gives both '/items/0/before' and '/items/0/after' the row 'Item 1, photo'. withEdit stores changeName (row first) as the edit label, and drafts.ts 1449 prints '<label>: new photo', so the two rows read the same. plan.ts 100 and undo-rows.ts 83 use the same name. Business address lines: IN_DOCUMENT maps `address` to 'Address' for every /address/<n>, and documents get no row, so the lines also share one name.

## 4. [important] (code-script) worker/editor/edit-mode/script.ts:1283

**What:** The 'Also in N other places' offer for a button look cannot be used by touch or mouse. lookGroup calls offerSame (line 3582) while the modal sheet is still open, so the box is added to ui.over behind the sheet, where it is inert. The capture-phase pointerdown listener then removes it on the next press anywhere outside ui.over, including every press inside the sheet, on Close or on the backdrop. The same happens to a words offer when the save came from Ask, More or Where it goes, because leaveWords opens a sheet right after the save. This replaces build 10's dialog, which did let the owner apply a look everywhere.

**Scenario:** Two buttons share a look. On a phone: tap one, More, How it looks, pick another look. Then tap Close. The pointerdown on Close runs dropAlso(), so 'Change that too?' is never seen and the other button keeps the old look. Only Escape or the phone's Back keeps it. No spec covers the offer for a look.

**Suggested fix:** Treat the offer like the saved line: hold it while sh.open or session, show it from afterClose, and only let a pointerdown dismiss it once it is actually visible.

**Second reader (confirmed):** In lookGroup, pick() saves the look, keeps the sheet open, and calls offerSame at line 3582. offerSame (6123-6151) stops only for `session || dead`, not for sh.open, so it appends the box to ui.over in the bar. The sheet was opened with showModal (2173), so that box is inert. The capture pointerdown listener (1283) runs dropAlso() for any press whose path misses ui.over, which includes Close, the backdrop and everything in the sheet. Unlike the saved line (ui.savedWaits / afterClose), the offer is never held or shown again. Only closing by Escape or Back keeps it. For words, leaveWords opens Ask, More or 'goes' right after the save, and commitText's offer then lands behind that sheet the same way. The same-words specs found (edit-mode-build10-same, try-it-build10-same) check the offer for words in the bar; I found none for a look.

## 5. [minor] (code-script) worker/editor/edit-mode/script.ts:2974

**What:** placePhoto reads the old description and crop before the upload starts and saves them when it finishes. 'Describe it' and 'Choose what shows' stay enabled during the upload, so anything saved there in the meantime is overwritten. If the owner has left the screen and the upload fails, the error is written into a detached node and nothing is said.

**Scenario:** Tap a photo, Choose a photo. While it says 'Uploading 40%', tap Describe it, type the new photo's description and Save. The upload then finishes and savePhoto writes the new photo with the old description, so the typed words are gone.

**Suggested fix:** Read shown(slot) inside ctl.done (at save time), or switch off the two smaller buttons while the upload runs. Send an upload error to say() when the photo screen is no longer showing.

**Second reader (confirmed):** placePhoto (2972) reads `old = shown(slot)` before upload() starts, and ctl.done saves old.alt and old.focus when the upload ends. busyOf(choose) switches off only the Choose button, so 'Choose what shows' and 'Describe it' stay usable. Nothing aborts the XHR when the screen changes or the sheet closes. An altView or focusView save made during the upload is therefore overwritten by the later savePhoto. ctl.error writes to `err`, the old screen's sh.err node, which is detached after leaving, so an upload failure is silent. The same goes for a savePhoto refusal other than PHOTO_WORDS.

## 6. [minor] (code-script) worker/editor/edit-mode/script.ts:1235

**What:** Redo now lives inside the Your changes sheet, but stepHistory still reports only through say(), which writes to the bar behind the modal sheet. A success is not read out (that region is inert), and a refusal is not visible to the owner.

**Scenario:** Another window has changed the draft. Tap the count, then Redo. The Worker refuses with a reason, the list redraws unchanged, and the reason sits under the dimmed backdrop and the bottom sheet, so Redo appears to do nothing.

**Suggested fix:** When the sheet is open, also pass stepHistory's result text or message to sheetSay / sh.err after changesView() redraws.

**Second reader (confirmed):** The Redo button (1235) ignores stepHistory's result and only redraws changesView. stepHistory (6496) reports a refusal through say(result.message) and a success through say(text, true). Both write to ui.alert or ui.good in the bar's ui.over, which is inert behind the modal sheet and covered by the bottom sheet on a phone. It never calls sheetSay or announce, so sh.err and sh.live get nothing. The bar's text does remain and can be seen once the sheet is closed with Escape or, for a refusal, by any close.

## 7. [minor] (code-script) worker/editor/edit-mode/script.ts:2842

**What:** A tap on the hours now opens the Business form as the thing's own screen with the Ask and More row under it. Those buttons replace the form without saving or warning, unlike Ask and More under the words card, which save first.

**Scenario:** Tap the hours, change Saturday's closing time, then tap More (or Ask) at the bottom instead of Save. Press Back: renderMain rebuilds businessView from the saved state and the typed time is gone, with no message.

**Suggested fix:** Leave the quiet row off the form screens (hours, logo), or have it save the form first or stop with a 'Save first' line when the form has unsaved edits.

**Second reader (confirmed):** For ctx.kind 'hours', renderMain sets sh.mainId to 'business' and calls businessView, so showView (2412) appends quietRow with no `leave` function. Its buttons call askScreen or moreView directly, and showView clears sh.body. businessView passes no onLeave and has no check for unsaved edits. Back runs backToMain, then renderMain, which rebuilds the form from st.business, so typed hours are lost with no message. The words card does save first, through leaveWords.

## 8. [minor] (code-script) worker/editor/edit-mode/script.ts:1230

**What:** 'Show before' moved into Your changes and closes the sheet, and nothing left on screen says the page is now showing the old version. openChanges no longer switches it off either.

**Scenario:** With one unpublished headline change, tap '1 change', then Show before. The sheet closes, the headline shows the old words, and the bar still reads '1 change, Undo, Publish'. An owner reads this as the change being lost. The way back is behind the count, or by tapping some other thing on the page.

**Suggested fix:** While showBefore is on, show one line above the bar (in ui.over) with a 'Show my changes' button.

**Second reader (confirmed):** ui.toggle (1230) closes the sheet and calls toggleBefore, which only flips the flag, relabels the button (now inside Your changes) and repaints the page. It says nothing, and update() does not look at showBefore, so the bar still reads '1 change, Undo, Publish'. openChanges does not reset it, and openSheet skips the reset for ctx.list. The ways back are the count then 'Show my changes', or an action that resets it: tapping a thing, More, Undo or Publish. Moving the button into Your changes was specified in the design; the missing on-page sign is the gap, so this is a usability issue rather than a logic fault.

## 9. [important] (a11y) worker/editor/edit-mode/script.ts:902

**What:** WCAG 4.1.3. The new `.ol:empty{display:none}` (and `.bar .going:empty{display:none}`, line 909) comes after and overrides the sr-only `.err:empty` rule at line 895. The saved line, the good-news line and the going-live line are now removed from the accessibility tree while empty. A status region that is un-hidden at the moment its text arrives is often not announced. announce(CHANGED) is also suppressed once no sheet or card is open, so the saved line is the only announcement.

**Scenario:** Screen reader: edit a headline, press Done, the card closes. ui.saved goes from display:none to the 'Saved...' sentence and nothing may be read. The same happens with 'Live! Change N is on your site.' and 'Going live...'.

**Suggested fix:** Hide empty .ol and .going with the same visually hidden declarations that .err:empty uses, not display:none.

**Second reader (confirmed):** script.ts:902 '.ol:empty{display:none}' has the same specificity as '.err:empty' (895) and comes later, so it wins. ui.good and ui.saved (role=status, class ol) are display:none until showSaved()/say() fills them. The going line (class 'note going' or 'ol') is the same. In cardDone, closeCard() clears the session and then announce(CHANGED) returns early at 1793, so the saved line is the only announcement. The CSS and the suppression are certain; whether a given screen reader misses it depends on the reader.

## 10. [important] (a11y) worker/editor/edit-mode/script.ts:1129

**What:** WCAG 1.4.10 / 2.4.11. The typing card is position:fixed with max-height:none and no scroll, and it now holds more: label, box, count, error, why-short line, Shorten button, up to three versions, Done/Cancel, Where it goes, and the Ask/More row. The follow() and cardPlace() code also translates it with visualViewport.offsetTop, so panning cannot bring its lower part into view.

**Scenario:** 320x568 or a landscape phone with the keyboard up, or 200% zoom: type past the limit and press Shorten it for me. The versions, Cancel, Ask and More sit below the visible area or under the keyboard and cannot be scrolled to.

**Suggested fix:** Cap the card's height to the visible viewport height (set it from visualViewport.height in cardPlace) and give it overflow:auto.

**Second reader (confirmed):** dialog.card (1129) sets max-height:none and top:8px, with no height cap anywhere. openCard stacks label, box, count, err, lim.over (why line, Shorten, versions), acts and quietRow. follow()/cardPlace() translate the card by visualViewport.offsetTop, so it stays pinned to the visible top and panning never reveals its lower part. cardPlace scrolls only the page, never the card, and max-height:none also leaves any overflow:auto with nothing to scroll.

## 11. [important] (a11y) worker/editor/edit-mode/script.ts:2121

**What:** WCAG 1.4.4 / 1.4.10. The sheet's touchmove handler calls preventDefault on every swipe outside a scrollable body, including two-finger gestures and one-finger panning while the page is zoomed.

**Scenario:** A low-vision owner pinch-zoomed on a phone opens a photo or section sheet (body does not scroll, or the finger is on the header or title). They cannot pan to the part of the sheet that is off screen, nor pinch back out over it.

**Suggested fix:** Return early when e.touches.length > 1 or window.visualViewport.scale > 1.

**Second reader (confirmed):** The touchmove listener (2121-2125, passive:false) calls preventDefault whenever the target is outside sh.body or the body does not scroll. It has no check on e.touches.length or visualViewport.scale. Backdrop touches target the dialog itself, so they are blocked too, and pan and pinch are both cancelled while the sheet is open. The only exceptions are a textarea and a scrollable body.

## 12. [important] (a11y) worker/editor/edit-mode/script.ts:1245

**What:** WCAG 2.4.3 / 2.4.7. The bar's More button opens lineCtx(), whose node is ui.changesBtn (line 3163 area). focusBack() therefore never returns to More. With no changes the count button is hidden, so focus goes to ui.heading, which is now visually hidden (sr).

**Scenario:** Keyboard: Tab to More, Enter, Escape. With no changes, focus lands on an invisible 1px 'Editing' span with no visible focus. With changes, it jumps to the count button.

**Suggested fix:** In the More handler, pass node: ui.more in the context (a copy of lineCtx() with node replaced).

**Second reader (confirmed):** ui.more opens openSheet(lineCtx()) and lineCtx().node is ui.changesBtn (3164), which becomes sh.opener. On close, focusBack() (2231) focuses changesBtn if it is visible. Otherwise sectionKey is null, so it focuses ui.heading, which has class 'title sr' (1px clipped, and .title:focus has outline:none). update() hides changesBtn when nothing is waiting. Nothing returns focus to More.

## 13. [minor] (a11y) worker/editor/edit-mode/script.ts:2050

**What:** WCAG 2.1.1; the design asks for real buttons. The sheet's handle is an aria-hidden span, and growing the sheet (sheetTall) works only through a pointer tap on the header.

**Scenario:** Keyboard or screen reader user at a narrow width (not the side panel) cannot enlarge a cut-off sheet. They can only scroll the body, which at 200% zoom may be very short.

**Suggested fix:** Make the handle a button with a name from the editor's words that calls sheetTall and carries aria-expanded.

**Second reader (confirmed):** The grab is an aria-hidden span (2050). sheetTall() is called only from the header's click handler when sh.tapped is set, and that is set only by the pointer drag code. No keyboard path or named control adds the 'tall' class. The body can still be scrolled, so minor is the right severity.

## 14. [minor] (a11y) worker/editor/edit-mode/script.ts:6638

**What:** WCAG 4.1.2 / 2.4.6. A photo outside a list row is now named only 'Change photo' (it was 'Change photo: <label>'). The aria-label on role=button also replaces the image's alt text.

**Scenario:** Screen reader on a page with a hero photo and a photo-with-text section: two identical 'Change photo' buttons, with nothing to say what either shows.

**Suggested fix:** Append the photo's current description (the owner's own alt text) to the name, and update it when the photo changes.

**Second reader (confirmed):** makePhotoSlot (6638) sets the aria-label to 'Change photo', adding only slot.field.row when there is one; the diff removed the old ': ' + slot.field.label. Photos outside list rows therefore share one name, the describedby is the same generic hint, and the aria-label on the role=button node hides the image's alt.

## 15. [minor] (a11y) worker/editor/edit-mode/script.ts:6121

**What:** WCAG 2.4.3. Pressing 'Change them too' (offerSame) removes its own button with dropAlso() when the save returns, and focus is not moved anywhere. The offer also sits at the end of the document, far in tab order from the edited words.

**Scenario:** Keyboard user presses Enter on 'Change them too'; the line disappears and focus drops to body, so the next Tab starts from the top of the page. The success line is also subject to the display:none issue above.

**Suggested fix:** Before dropAlso(), if the offer holds focus, move focus to the edited field or the bar's Undo button.

**Second reader (confirmed):** offerSame's click handler calls dropAlso() (ui.also.remove()) once changeOthers resolves, or on error, then only say(). changeOthers just posts and refreshes. No code moves focus, so the focused button is removed and focus drops to body. The line also sits in ui.over, at the end of the bar in the host appended last to body.

## 16. [minor] (a11y) worker/editor/edit-mode/script.ts:

**What:** WCAG 1.3.1 / 4.1.3. After a photo is picked, photoMain shows 'Does the description still fit?' and the old description, but focus goes straight to 'Describe it', which is not described by that text, and the question is not announced.

**Scenario:** Screen reader: choose a photo. After the save message they hear 'Describe it, button' and do not learn that they are being asked to check the old description, or what it says.

**Suggested fix:** Give the stillfits block an id and point the Describe it button's aria-describedby at it (stillfits is built in photoMain).

**Second reader (confirmed):** photoMain builds div.stillfits with no id, role or live region (2944-2948). placePhoto's done sets keepFocus='describe' and re-renders, so focus goes to the 'Describe it' button, which has no aria-describedby. The only announcement is CHANGED from savePhoto, so neither the question nor the old description is spoken.
