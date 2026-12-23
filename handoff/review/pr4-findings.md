# Review findings for PR 4 (confirmed or unsure after a second reader tried to refute them)

## 1. [important] (code-worker) worker/editor/edit-mode/drafts.ts:2206

**What:** A last day saved together with the announcement's words (the draft route's new `endsOn`, used by the Announcement screen and the typing card) is not marked `withWords`. Take back on the words therefore leaves that last day on the old announcement. The demo twin does the same: `trySaveNotice` calls `tryNoticeSet(docs, value, day, false)` (try-it/layers/hours.ts:67).

**Scenario:** The live announcement is "Spring sale" with no last day. The owner types "Closed Monday.", picks Monday as the last day, and presses Save (one POST with value and endsOn). They then press Take back on the row "Announcement: Closed Monday.". editRevert sees words.before = "Spring sale" and no withWords on /endsOn, so the date edit stays. Publishing gives "Spring sale" ending Monday: it disappears after Monday, and with timed.rebuild on it is taken down automatically. No test reverts after the combined save.

**Suggested fix:** In saveAs, mark the combined day the way the closure path does: `edits = markLastDay(draft.edits, withEdit(edits, held, NOTICE_KEY, "/endsOn", day))`. In the demo, pass withDay true when the day came in with the words. Add a test that saves both and then takes the words back.

**Second reader (confirmed):** The Announcement screen (layers/hours.ts:562-563) and the typing card (line 641) post /text with endsOn in one save. saveAs (drafts.ts:2203-2207) then stores the day with a plain withEdit and never calls markLastDay. withNoticeEdit marks only a cleared passed day, and its mark would be overwritten by this withEdit, which builds a new edit without withWords. On revert of /text, editRevert (2754-2762) sees words.before = "Spring sale" (not empty) and withWords undefined, so it keeps the /endsOn edit. "Spring sale" then publishes with Monday as its last day. The demo does the same: trySaveNotice passes withDay false (try-it/layers/hours.ts:67), so tryNoticeBack leaves the day. The existing test that lets a day stay covers only a day saved on its own; the combined-save test (edit-mode-hours.test.ts:98) uses Undo and never a revert.

## 2. [minor] (code-worker) worker/editor/edit-mode/drafts.ts:2929

**What:** When new words replace an expired announcement, the automatic clearing of the past last day gets its own Take back row, "Announcement: no last day". Taking back that row alone restores the past date under the new words, with no check, so the words never show.

**Scenario:** The live announcement is "Closed July 4." with a last day 20 days ago. The owner saves "Open again."; the list shows "Announcement: Open again." and "Announcement: no last day". They take back the second row. The draft now publishes "Open again." with the old past date: the publish succeeds and nothing appears on the site.

**Suggested fix:** Do not show a separate row for a `/endsOn` edit that only clears a passed day (let it go with the words row), or have editRevert drop the words edit too when the restored day is before today.

**Second reader (confirmed):** withNoticeEdit (drafts.ts:1097-1100) adds a separate /endsOn = null edit. rowsOf (2238-2243) gives every live edit its own row with its own revert body, and nothing filters this one; editText names it "Announcement: no last day". editRevert with pointer /endsOn just removes that edit (words is undefined for that pointer), with no build or date check. Only the /text set is left, so notice.json keeps the past endsOn and noticeShows returns false. Nothing refuses the publish: notice.ts checks only that the date is real. One mitigation exists: the review's change list text adds "This notice will not show: its end date has passed." (change-list-documents.ts:520). That is a line of text and does not block. Minor severity fits, since the owner has to take back that row on purpose.

## 3. [important] (code-script) worker/editor/edit-mode/layers/hours.ts:283

**What:** Each Remove button guards only itself, and each posts the whole special-hours list as it stood when the screen was drawn, minus its own entry. A second Remove pressed while the first save is in flight puts the first entry back.

**Scenario:** Days off A and B. Tap Remove on A, then Remove on B before the screen redraws. The first request saves [B]. The second saves [A], so A is back and will be published, although the screen says 'Saved, not published.' Change pressed in the same gap is also redrawn over when the first save returns.

**Suggested fix:** Use one busy flag for the whole screen: while any hrPost is in flight, ignore Remove, Change, Save, Take it down and the closure link. It can live in hrPost. The demo uses the same screen, so this covers it too.

**Second reader (confirmed):** hrPost (hours.ts 134-142) only guards the button passed to it. Remove (283-287) goes through keep(), which calls next at once when the week is unchanged, then posts list.filter(e !== entry) from the list captured at draw time. With A and B, the first Remove posts [B] and the second posts [A] while the first is in flight. locateFact in drafts.ts replaces /specialHours wholesale, with no merge or staleness check, so A comes back. A closure screen opened by Change in the same gap is also redrawn over, because done() runs whenever sh.open.

## 4. [important] (code-script) worker/editor/edit-mode/layers/hours.ts:216

**What:** The new Hours and Announcement buttons at the top of the Business screen replace that screen without saving or keeping what was typed there. Back redraws Business from state.

**Scenario:** Open More, then Business. Type a new phone number or some Voice text, then tap Hours or Announcement before pressing Save, then Back. The typed values are gone, with no message.

**Suggested fix:** Keep the typed Business fields before leaving: save the changed facts and voice first, as Hours does before opening another screen, or restore the typed values when Back returns.

**Second reader (confirmed):** hoursWays (216-225) calls hoursView or noticeView directly. businessView's showView passes no onLeave, showView clears sh.body, and Back runs up() = businessView(ctx), which rebuilds every input from st.business. Facts and voice are saved only by their own Save buttons, so unsaved typing is lost silently.

## 5. [important] (code-script) worker/editor/edit-mode/layers/hours.ts:589

**What:** A date box that holds a half-typed or impossible date reports value "". The card, the Announcement screen and the closure's Last day box all read that as 'no date' and save it without any refusal.

**Scenario:** On desktop, the announcement has last day December 26. In the typing card, clear or retype one segment of the date so it is incomplete, then press Done. hrNewDay is true and endsOn: null is posted, so the last day is removed and the announcement stays up until taken down. In the closure screen, a last day of February 30 saves a single day.

**Suggested fix:** Before reading any of these date boxes, check input.validity.badInput and refuse with 'Pick a real day.' on that box. This applies to the card, noticeView Save and the closure Save (both boxes).

**Second reader (confirmed):** A date input with incomplete or impossible segments has value "". No badInput or validity check exists in worker/editor. Card: hrNewDay compares "" with dayWas and posts endsOn: null (641, 652). noticeView uses day.value || null (559). closureView uses last.value || first.value (463), so a bad last day saves a single day. null is a legal value, so the server does not refuse. The only sign is the help line changing to 'It stays up until you take it down.' An incomplete first day is already refused, because an empty from is not a real day.

## 6. [minor] (code-script) worker/editor/edit-mode/layers/hours.ts:269

**What:** On the Hours screen, changed weekly rows are saved before moving to another screen from it, but Back, Close, a tap outside and a swipe down on the handle drop them silently. The closure and Announcement screens likewise drop typed input on those exits.

**Scenario:** Open Business, then Hours. Change Monday's closing time, then tap Back or the page above the sheet instead of Save. The change is gone and nothing says so.

**Suggested fix:** Give the hours screen an onLeave, or wrap Back and close, so changed weekly rows are saved with the existing keep() path. If discarding on close is intended for forms, at least save on Back.

**Second reader (confirmed):** keep() runs only from Save and from go() (closure link, Change, Remove). hrShow passes no onLeave, backToMain calls up() or hrBack() without saving, and closeSheet/teardown only run leaveView, which has nothing to call. Changed weekly rows, and typed closure or announcement input, are dropped silently. The other Save-button forms, such as Business, also drop input on close, so this is minor and partly a design choice.

## 7. [minor] (code-script) worker/editor/edit-mode/layers/hours.ts:52

**What:** The 'Also update your Google profile' line for a phone or address changed where it shows appears only when the same words stand nowhere else. When the 'Also in N other places' offer shows, offerNone is never called.

**Scenario:** The phone number shows both on the page and elsewhere (a footer or another block). The owner taps it, types a new number and presses Done. Only 'Also in 1 other place. Change that too?' appears, and no Google line, then or after accepting, although spec 6.5 asks for one.

**Suggested fix:** Add the Google link to the same-words offer box when the target is the business phone or an address line.

**Second reader (confirmed):** offerSame (script.ts 6147-6175) calls offerNone only when there is nothing to offer. When places are found it shows only the 'Also in N other places' box, and accepting it ends in say(...), with no Google line. editSame searches page fields and business details, so a phone number also typed literally in a page block triggers it. A footer that reads the same business field would not count as another place, but the other-block case holds.

## 8. [minor] (code-script) worker/editor/edit-mode/layers/hours.ts:134

**What:** hrPost runs done() whenever the sheet is open, even if the owner has since gone Back, or closed the sheet and opened something else.

**Scenario:** On a slow connection, press Save on the Announcement screen, then tap Back to Business and start typing. When the answer arrives, noticeView is drawn over Business and the typed text is lost.

**Suggested fix:** Remember sh.view and sh.ctx when posting, and call done only if both are unchanged.

**Second reader (confirmed):** hrPost line 140 runs done(res) after refresh() if only sh.open is true; it does not compare sh.view or sh.ctx. Back during the save draws businessView, then again(NOT_YET) calls noticeView, whose showView clears the body and the typed text. saveBrand in script.ts already guards this case with 'sh.view === from'; hrPost does not.

## 9. [important] (a11y) worker/editor/edit-mode/layers/hours.ts:85

**What:** The scroll padding that keeps fields clear of the sticky Save bar is a fixed 84px, but the bar wraps and grows. It can hold Save, Take it down, the saved or refusal line, the Google link and the 'shows once you publish' line. A focused or refused field can end up entirely behind it (WCAG 2.4.11, 1.4.10).

**Scenario:** Keyboard alone, 200% text or a 320px screen. On Hours, set Tuesday to close before it opens and press Save. The bar now holds Save plus a two-line error (about 120px at 390 wide, more at 320). showNear() treats a time box 84px above the bottom as visible, so the box it just focused is under the bar. The same happens when Shift+Tabbing up the week after a save, with Save, the saved line and the link on two or more rows. On a short landscape phone the bar covers most of the sheet body. Static estimate, confirm in a browser.

**Suggested fix:** Set the scroll padding from the bar's measured height each time its content changes. Alternatively, make the bar non-sticky when it would take more than about a third of the sheet body, and keep the error beside its field.

**Second reader (confirmed):** hours.ts:84 hard-codes scroll-padding-bottom:84px, while .savebar (line 81) is a wrapping sticky flex row that holds Save, the said line, the Google link and err (389-394). Save alone is about 65px (44 + 8 + 12 padding + border). The refusal 'Tuesday closes at or before it opens. Pick a later closing time.' (business-facts.ts:102) should wrap to about two lines at 390 wide, making the bar roughly 115px, and more at 320 or 200% text. hrRefuse sets the error text first, then calls focus and showNear (scrollIntoView block:nearest), which stops 84px from the bottom, so the focused box ends up under the bar. By my estimate it is only partly hidden at 390 and can be fully hidden at 320 or with large text. Pixel sizes are computed from the CSS, not measured in a browser.

## 10. [minor] (a11y) worker/editor/edit-mode/layers/hours.ts:616

**What:** A refusal about the last day, made from the announcement's card or toolbar, is not tied to the date box. In the toolbar, toolbarError() marks the words aria-invalid and describes them with the date message. In the card, the message describes only the words box (WCAG 3.3.1).

**Scenario:** Screen reader or keyboard with a mouse layout. Type a past date into 'Last day' (typed dates can be below min) and press Enter. 'Pick today or a later day.' is announced, the words field is reported invalid, and the date box has no invalid state or description.

**Suggested fix:** When the message is about the day, set aria-invalid and aria-describedby on session.day, focus it, and leave the words unmarked, as noticeView already does with hrRefuse(err, day).

**Second reader (confirmed):** A day-only change goes through hrDayFirst (648-657). The server refuses a past day with 'Pick today or a later day.' (drafts.ts:813), and that goes to hrSessionErr and toolbarError. toolbarError (script.ts:1678-1691) sets aria-invalid and aria-describedby on session.slot.node, which is the words. In the card, session.err is #hl-card-err, referenced only by the words box's aria-describedby (script.ts:1880). session.day is never marked and is described only by hl-card-till. The refusal through commitTextOne, when words and day both change, behaves the same way.

## 11. [minor] (a11y) worker/editor/edit-mode/layers/hours.ts:700

**What:** The Undo button added after a typed closure removes itself while it has focus: its handler calls lineSay(), and the lineSay override removes hr.undo. Focus is not moved anywhere (WCAG 2.4.3). stepHistory's afterStep targets the bar's button, which is inert behind the modal sheet.

**Scenario:** Keyboard alone or a screen reader. Type 'closed Friday', Tab to Undo and press Enter. 'Undid: ...' appears, the button vanishes, and focus falls to the page or dialog root.

**Suggested fix:** Before removing the focused Undo button, move focus to line.box (or to Send on touch).

**Second reader (confirmed):** The Undo handler (699-701) calls lineSay after stepHistory, and the lineSay override (680-684) removes hr.undo with no focus move. stepHistory's afterStep (script.ts:6510) only tries the bar's buttons or heading, which are inert behind the sheet opened with showModal (script.ts:2222). refresh() does not redraw or refocus the sheet. No other code restores focus, and the hours specs have no check for it.

## 12. [minor] (a11y) worker/editor/edit-mode/layers/hours.ts:331

**What:** The weekly time boxes have no visible labels (only aria-label, with 'to' between them), and a day's row is a plain div, not a group named by the day. The review requirements ask for both (WCAG 3.3.2, 1.3.1). Screen reader names do include the day, so the barrier is mainly visual.

**Scenario:** 200% text or a 320px screen, or a user with a cognitive disability. Once the day name scrolls off, two bare time boxes show with nothing saying which opens and which closes. The six 'Same as the day above' buttons share one name and differ only by description.

**Suggested fix:** Label the boxes visibly 'Opens' and 'Closes', as the closure screen already does, and give each .wk row role=group with aria-labelledby set to its day name (every row needs the id, Monday included).

**Second reader (confirmed):** The code facts hold: the weekly boxes get only an aria-label (329-330) with a visible 'to' between them, the .wk row is a plain div with no role or name (316), and every 'Same as the day above' button has the same name with aria-describedby to the day (336-346). The closure screen does show 'Opens' and 'Closes' (425). Two caveats make this minor: the day name sits directly above its times and accessible names include the day, so it is a weak visual-label gap. Also, I found no requirement for visible labels or per-day groups in the PR 4 plan, or in the design spec where I searched it, so that part of the claim is not traceable.

## 13. [minor] (a11y) worker/editor/edit-mode/layers/hours.ts:47

**What:** 'Also update your Google profile' opens a new tab and does not say so, visibly or to a screen reader. The editor's other new-tab link reads '(opens in a new tab)'. This misses the stated requirement (WCAG technique G201, advisory at AA).

**Scenario:** Screen reader or screen magnifier user follows the link from Hours, the closure result, Business or the line above the bar. A new tab opens without warning and Back does not return.

**Suggested fix:** Add the same new-tab wording the preview link uses, in the link text or as visually hidden text.

**Second reader (confirmed):** googleLink() (44-50) sets target=_blank with only the text 'Also update your Google profile', with no visible or hidden new-tab wording. It is used on Hours, the closure result and the line above the bar (offerNone). The editor's other new-tab link says '(opens in a new tab)' (script.ts:6370). Caveat: the plan only says '(a link, new tab)', so it does not explicitly require telling the user. This is an inconsistency and an advisory issue, not a hard AA failure.

## 14. [minor] (a11y) worker/editor/edit-mode/layers/hours.ts:456

**What:** Two pieces of information a sighted user sees are not tied to anything. 'This replaces: <words>' is not the description of the announcement textarea. After Remove, the 'The announcement still says: ...' warning is added above the focus point's later content and is neither announced nor associated, since only 'Saved, not published.' is spoken (WCAG 1.3.1, 4.1.3).

**Scenario:** Screen reader. Tab from 'Also say so at the top of the site' into the Announcement box: nothing says an existing announcement will be overwritten. Remove a day off whose announcement is still up: focus goes to 'A day off or different hours' and the warning with 'Take it down' goes unheard, so the site keeps saying closed.

**Suggested fix:** Set aria-describedby on say1 to the replaces line. When o.left is set, include the warning text in the announce() call, or focus its 'Take it down' button with the warning as its description.

**Second reader (confirmed):** The 'replaces' paragraph (455) has no id, and say1 never gets an aria-describedby for it, so an overwrite is not conveyed when the textarea is focused. After Remove, hoursView is redrawn with left set. The warning is a plain div.warnbox with no live role (292-299), focus goes to top.firstChild (the 'A day off or different hours' button, which comes before the warning), and only o.said ('Saved, not published.') is announced (397). The warning can still be reached by reading or tabbing on, but it is not announced or associated.

## 15. [minor] (security) /home/user/site-template/.claude/worktrees/agent-a8ad3b89c487fcf69/worker/editor/change-list-documents.ts:539

**What:** The change list the owner approves drops a special-hours entry's `label`. `withHoursWords` turns each entry into only "<days>: <time>", although `label` (up to 40 free-typed letters) is accepted by the file check and written to business.json. Free text can therefore be published without appearing in the review.

**Scenario:** In the chat editor, the assistant sets /specialHours with label "Dad's surgery" on December 24. The change list shows only "Thursday, December 24: closed", so the owner approves words they never saw. If only the label changes, both sides become the same text and the section is a bare "Business details:" heading with no rows.

**Suggested fix:** In `withHoursWords`, add the label to the line when there is one, for example "<days>: <time> (name: <label>)".

**Second reader (confirmed):** specialEntryProblem (src/settings/special-hours.ts:57-62) accepts a free-text label of up to 40 characters. The chat's `set` on business settings only faces the shape check. withHoursWords (worker/editor/change-list-documents.ts:539-549) maps each entry to `${days}: ${time}` through formatSpecialHours, which never reads the label, and businessSection diffs only those strings. service.ts store() returns exactly that change list for approval, with no other line for the label, while settingsFilesFor writes the full entry. For a label-only change, operations.ts still marks business as touched because the raw file differs. diffValue then sees equal strings and render([]) gives nothing, so the section is a bare 'Business details:' heading. Low impact: no page or search data shows the label.

## 16. [minor] (security) /home/user/site-template/.claude/worktrees/agent-a8ad3b89c487fcf69/src/edit-mode/business-state.ts:59

**What:** The demo's public file `_try-it/docs.json` carries the special hours' `label`, which no page shows. `factsOf` returns the entries with their label, and `tryItDocs` writes that `businessState` into the `facts:business` entry. The entries are also written when the site shows no opening hours, so the days themselves are not on any page either. The header comment of try-it-docs.ts says the file holds only what a visitor can already see.

**Scenario:** This applies only to a site with `editor.editMode.tryIt.enabled` on in production. A closure is saved through the chat with the label "Family funeral". The page shows only the days and "closed", but anyone who opens /_try-it/docs.json reads the label. With try-it mode off (the default) the file is not written.

**Suggested fix:** Remove `label` from the special hours in the facts entry that `tryItDocs` writes. The signed-in owner's state answer can keep it, because the Change screen sends it back.

**Second reader (confirmed):** currentSpecialHours uses specialClean, which keeps `label` (special-hours.ts:103). factsOf (business-state.ts:59) returns those entries, and tryItDocs (try-it-docs.ts:67) puts the whole businessState in the facts:business entry without stripping it. finish-build.mjs writeTryItFiles always passes a voice object ({} at least), so the entry is always written to the public _try-it/docs.json. No page shows the label: formatSpecialHours, chrome-view and specialHoursLd all omit it. chrome-view.ts:57 also hides the days when weekly hours are null, but factsOf does not. This contradicts the file header ('Only what a visitor can already see'). It applies only to a build that carries try-it mode, and only when a label was saved, for example through chat.
