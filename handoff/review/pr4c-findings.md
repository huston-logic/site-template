# Review findings for PR 4c (confirmed or unsure after a second reader tried to refute them)

## 1. [minor] (code) src/settings/closure-sentence.ts:145

**What:** CLOSURE_SHORT treats the dot of 'a.m.', 'p.m.', 'am.' or 'pm.' as never ending a sentence. A sentence that ends in a time is glued to the next one, which hides a plain 'Closed Friday.' after it.

**Scenario:** Today 2026-12-22, announcement 'Christmas Eve we close at 2 p.m. Closed Friday.' No split happens after 'p.m.'. The merged text contains 'closed' and cannot be read, so closedInWords returns null and no offer is made. With the two sentences in the other order, the offer appears.

**Suggested fix:** Take [ap]\.? ?m out of CLOSURE_SHORT. The existing 'next word is not lowercase or a digit' rule already keeps '10 a.m. to 2' together. Add this announcement to ANNOUNCEMENTS in closure-sentence.test.ts.

**Second reader (confirmed):** Ran closedInWords for 2026-12-22: 'Christmas Eve we close at 2 p.m. Closed Friday.' gives null, and the reverse order gives Dec 25 closed. CLOSURE_SHORT (closure-sentence.ts:145) matches 'p.m.', so line 154 never splits. The merged text contains 'closed' and is unreadable, so line 173 returns null. The result is a missed offer, not a wrong one.

## 2. [minor] (code) src/settings/closure-sentence.ts:174

**What:** The 'another sentence says the shop is open then' guard only sees an open sentence that parseClosure reads with both times. Any other wording of 'open that day' is ignored, and the offer still asks to mark that day closed.

**Scenario:** Today 2026-12-22: 'Closed December 24 to 26. Open December 26 from noon.' The second sentence is unreadable and has no 'closed', so the offer is 'Show Thursday, December 24 to Saturday, December 26 as closed in your hours too?'. Yes marks the 26th closed although the announcement says it is open.

**Suggested fix:** For an unreadable sentence containing 'open', return null when it names a date or weekday inside the closed range. A blanket 'open' veto would wrongly block 'Open again Monday!'.

**Second reader (confirmed):** Ran it: 'Closed December 24 to 26. Open December 26 from noon.' returns Dec 24 to 26 closed. CLOSURE_OPEN_RE needs both times, so the second sentence reads as null. It has no 'closed', so lines 172-173 ignore it. closedOffer (day-off.ts:78-87) only checks known special hours and the weekly hours, so nothing later stops the offer when the hours show any of those days open. The owner still has to answer Yes to a question that names the range.

## 3. [minor] (code) src/settings/closure-sentence.ts:154

**What:** A single ellipsis character is not a sentence end, and closureWords does not strip it either. Phone keyboards commonly turn three typed dots into this character.

**Scenario:** 'Closed Friday… See you Saturday!' gives no split and no offer, while the same words typed with three dots give the offer.

**Suggested fix:** Turn the ellipsis character into '.' at the start of closedInWords (or of closureWords), and add a test row.

**Second reader (confirmed):** Ran it: 'Closed Friday… See you Saturday!' gives null, and the same words with three typed dots give Dec 25 closed. Line 154 splits only on '!', '?' or '.', and closureWords (line 117) strips only '.', '!' and ','. The merged text contains 'closed' and is unreadable, so it returns null. The result is a missed offer only. That phone keyboards make this character is the reviewer's claim, which the code cannot show.

## 4. [minor] (a11y) worker/editor/edit-mode/layers/hours.ts:568

**What:** WCAG 1.4.4 / 1.4.10. When the Save bar is too tall to stick (.savebar.flow), only the Save button is scrolled into view, not the confirmation line after it, although the comment at line 567 says both are shown. This probably behaved the same before this change, which also used showNear(save).

**Scenario:** A sighted owner using 200% zoom or a small 320 px screen scrolls to Save in the Hours list and presses it. The redrawn bar adds 'Saved, not published.' and the Google link. Where the line wraps below the button, restoring scrollTop = o.at and then showNear(save) leaves Save at the bottom edge and the line below the visible area, so nothing on screen confirms the save until they scroll. Screen reader users are not affected because announce() speaks it. Found from the code only; not rendered.

**Suggested fix:** In the flow branch, after showNear(save), also call showNear(said) with the same 'nearest' behavior. Focus stays on Save. Add a flow-bar case to the browser test that asserts the line is in the viewport.

**Second reader (confirmed):** Traced from the code, not rendered. hrFit() adds .flow (position:static) when the bar is taller than half of sh.body. The bar's DOM order is Save, said, Google link, err, in a wrapping flex row, so a wrapped line sits below Save. In hoursView (hours.ts 565-570), after Save, showView focuses Save with preventScroll. Then scrollTop is set back to o.at, and the flow branch calls only showNear(save), which is scrollIntoView with block 'nearest'. That does nothing when Save is already fully visible, which it is because the owner just pressed it at that scroll position. Nothing later scrolls to `said`: hrFit and its ResizeObserver only toggle the class and clear the scroll padding, and announce() writes only to screen-reader-only live regions. So a wrapped 'Saved, not published.' can stay below the fold, contrary to the comment on line 567. Limits: it needs both flow mode and a wrapped line, meaning a very narrow or zoomed phone or large text. At a plain 320px width with normal text the short line probably fits beside Save and only the Google link wraps. The old code also called only showNear(save), so this is not a regression. Minor is the right severity.

## 5. [minor] (security) /home/user/site-template/.claude/worktrees/agent-a8ad3b89c487fcf69/worker/editor/edit-mode/layers/hours.ts:93

**What:** Not a security defect; a wrong status message. hr.done is set before the closure request and cleared only by a refusal, an error, or the next saved line. When the closure succeeds with count 0, noteSaved (script.ts:149) returns early, so no saved line shows and hr.done stays set. The next unrelated save then starts with the old closure sentence. Found by reading the code, not by running it.

**Scenario:** The live site has Friday, December 25 as a day off and the announcement 'Closed Friday, December 25.' The owner removes the day off, changes the announcement, then types the original words back. The offer appears and they tap Yes. The draft now equals the live site, so the count is 0 and no line shows. They then remove the day off again and close the sheet. The bar says 'Friday, December 25 now shows as closed in your hours. Saved, not published.', which is the opposite of what was just saved.

**Suggested fix:** In the Yes handler's success path, clear hr.done when res.count is 0 (before refresh).

**Second reader (confirmed):** Traced through the code. layers/hours.ts:93 sets hr.done before the POST. It is cleared only at line 77 (a saved line showed), line 95 (refusal) and line 97 (error). In saveClosure (drafts.ts:2694), withEdit (1336-1378) drops the /specialHours edit when the list equals the edit's `before`, so putting back the live day off leaves an empty draft and countOf returns 0. noteSaved (script.ts:149) returns early on res.count === 0, so savedWaits is never set, showSaved does nothing and hr.done stays set. The success path (line 96) does not clear it. The next save with a count above 0 (removing the day off again, count 1) sets savedWaits. When the sheet closes, the wrapper at lines 72-82 writes the stale 'Friday, December 25 now shows as closed in your hours. Saved, not published.' One condition the scenario leaves out: the live announcement must already have a last day, as one made by the closure screen does. Without one, `until: true` adds /endsOn (drafts.ts:2709-2715), the count is 1 and the line shows normally. Narrow case and minor severity, but real. Clearing hr.done on success when res.count is 0 fixes it.
