# Review findings for PR 8 (confirmed or unsure after a second reader tried to refute them)

## 1. [minor] (code-worker) /home/user/site-template/.claude/worktrees/agent-ac07b23dc0644ec9d/src/pristine/words.ts:228

**What:** The 'Use normal capitals' fix capitalizes the first letter after any leading digits, so an ordinal or a number at the start of a sentence gets a wrong capital. The pattern's [^\p{L}\uE000]* swallows the digits and upper-cases the next letter.

**Scenario:** A headline '1ST CHOICE PLUMBING' is offered and saved in one tap as '1St choice plumbing'. '24 HOUR EMERGENCY SERVICE' becomes '24 Hour emergency service'.

**Suggested fix:** Do not upper-case the letter when the text between the sentence start and that letter contains a digit (for example, exclude \p{N} from that class). Add both inputs to words.test.ts.

**Second reader (confirmed):** src/pristine/words.ts line 65 (the finding cites 228, but the file has 87 lines): after lowercasing, `([^\p{L}\uE000]*)(\p{L})` consumes the leading digits and upper-cases the next letter. I ran wordsWarnings on both inputs: the fix values are '1St choice plumbing' and '24 Hour emergency service'. Nothing downstream corrects this: layers/looks.ts line 490 posts w.fix.value as given. Only a name in `keep` (the business's own name) that covers those words would restore them.

## 2. [minor] (code-worker) /home/user/site-template/.claude/worktrees/agent-ac07b23dc0644ec9d/worker/editor/edit-mode/layers/looks.ts:295

**What:** After a check, every link is cached as answering (""), including the ones the Worker reported in 'skipped' and never asked. The re-check after a one-tap fix then sends none of them, gets skipped: 0, and sets out.whole to true.

**Scenario:** The draft has 11 changed outside links (the 11th dead) and one all-capitals headline. The first pass shows only the capitals warning. The owner taps 'Use normal capitals'; the second pass sends an empty link list and the review says 'Looks good.', although link 11 was never asked.

**Suggested fix:** Cache "" only for links that were actually asked (when res.skipped is non-zero, cache only the dead answers and the first 10 distinct checkable ones), or keep the 'not whole' flag for the rest of that Publish press.

**Second reader (confirmed):** worker/editor/edit-mode/looks.ts lines 40-48 ask only the first 10 distinct checkable links and return the rest only as the count `skipped`. In layers/looks.ts line 295, lgPass then caches "" for every link still undefined, including the skipped ones, without looking at res.skipped. After a one-tap fix, lgFixed (line 420) calls lgPass again without resetting LG.links (only reviewDraft resets it, line 356). So line 293 sends an empty list, skipped is 0, out.whole is true (line 298), and with nothing else found and the measure pass complete, good is true and openReview shows 'Looks good.' although link 11 was never asked. It needs more than 10 distinct changed outside links plus a one-tap fix, so it is rare; minor severity fits.

## 3. [important] (code-script) worker/editor/edit-mode/layers/looks.ts:140

**What:** The measuring frames do not have a drafted brand font, so the fit check measures with the wrong typeface. The editor shows a picked font through document.fonts.add(new FontFace('HL Edit <name>')) plus a CSS variable on <html> (script.ts loadEditFont and paintBrand). The frame is a separate document, so it gets the variable but not the face. Other pages (lgThere) copy only className, so they get neither the drafted font nor the drafted variables.

**Scenario:** The owner picks a wider heading font in Style, types a headline and taps Publish. Inside the frame 'HL Edit <name>' does not exist and the text falls back to system-ui. A headline that runs to 5 lines in the new font measures 4, and the screen says 'Looks good.'. The reverse can also raise a false warning. No test changes a font.

**Suggested fix:** In lgFrame, register the same edit fonts in the frame document (its own FontFace, or an @font-face style node) before awaiting fonts.ready. In lgThere, also copy the <html> style variables.

**Second reader (confirmed):** loadEditFont (script.ts:476-484) registers the picked font only through document.fonts.add(new FontFace('HL Edit ...')). No @font-face rule for that family exists anywhere in the source. paintBrand (485-503) sets the font variable inline on <html>. lgHere clones <html>, so the frame gets the variable; lgFrame (looks.ts:140-166) imports those nodes into a separate document and never adds a face, so the text falls back to ui-sans-serif/system-ui and is measured in that. lgThere (131) copies only className, so another page is measured in the old live font. Line counts can be wrong in either direction, and nothing marks the result as unreliable.

## 4. [important] (code-script) worker/editor/edit-mode/layers/looks.ts:360

**What:** After Skip the check, closing the sheet no longer cancels the pending review. The checking screen's onLeave only bumps LG.run while LG.run equals the value captured when the screen was made, and Skip has already bumped it. When the review answers, openReview finds the sheet closed and lgScreen opens it again.

**Scenario:** Tap Publish, tap Skip the check, then press Escape or Close while the review request is still running (slow for a brand change, which builds a preview). The sheet pops back up with 'Ready to publish' after the owner closed it. If they had opened another sheet in the meantime, it is replaced.

**Suggested fix:** Have the checking screen's leave guard compare against the current run (for example, keep the screen's run in a variable that Skip updates), so leaving after Skip still cancels lgReview.

**Second reader (confirmed):** The checking screen's onLeave captures run=N (looks.ts:321-322). Skip bumps LG.run to N+1 (360) and calls lgReview(N+1), but does not replace the screen. Closing the sheet runs teardown -> leaveView -> onLeave, where LG.run === run is false, so nothing is cancelled. When the review answers, run === LG.run (380) passes, and openReview -> lgScreen -> lgOpen calls openSheet again (310-315). If another non-looks sheet is open, openSheet replaces it. Only an open inline text session makes openSheet return early.

## 5. [important] (code-script) worker/editor/edit-mode/layers/looks.ts:505

**What:** Publish anyway stays live while a one-tap fix is still saving and re-checking, and it does not change LG.run. The fix's chain then passes its run check and draws over the review.

**Scenario:** Tap 'Use normal capitals' and then 'Publish anyway' within the few seconds of the re-check (no progress is shown, up to 8 to 12 s). 'Ready to publish' appears, then lgFixed finishes and lgBefore replaces it with 'Before you publish' again. If the review request reaches the Worker before the fix is saved, the listed changes and proposal are for the unfixed words.

**Suggested fix:** While a fix is in flight, disable Publish anyway (or have it wait for the fix). Have Publish anyway bump LG.run so a late re-check cannot replace the review.

**Second reader (confirmed):** lgFixed disables only its own button (looks.ts:415). Publish anyway checks only its own aria-disabled and calls lgReview(run) with the same run (505-508). openReview does not bump LG.run while the looks sheet is open (546), and lgScreen sets LG.leaving so onLeave does not bump it either. The fix chain's check run === LG.run (421) therefore still passes, and lgBefore (or a second lgReview) draws over 'Ready to publish'. Nothing makes the review request wait for the draft save, so it can be built from the unfixed words.

## 6. [minor] (code-script) worker/editor/edit-mode/layers/looks.ts:130

**What:** 'Looks good.' is shown when changed words were never measured. lgThere returning null (non-OK fetch such as a draft new page, or no matching node) sets neither narrow nor an unmeasured flag, and out.measured becomes true. Words in an added section on another page (/blocks/@id/...) are also dropped by LG_FIELD at line 96, and things past the 5-page or 60-element caps are dropped silently.

**Scenario:** Make a new page, give it a very long headline, go to Home and tap Publish. The fetch of the new page path is a 404, nothing is measured, and the review says 'Looks good.'. The same happens for a long headline in a section added on another page.

**Suggested fix:** Set a flag in out whenever a changed thing was skipped or not found, and require it to be clear for good.

**Second reader (confirmed):** lgThere returns null for a non-OK fetch or when no node matches (looks.ts:116-130). one() then returns null without setting any flag (212), and out.measured becomes true (231). LG_FIELD accepts only numeric block indexes, so /blocks/@id/... edits on other pages are dropped at line 89, although drafts.ts:191 shows such pointers exist. The 5-page and 60-thing caps also drop silently (77, 80). good needs only no findings, out.whole and out.measured (303), so 'Looks good.' can show for words never measured. The implementers' report lists the unmeasured new parts as a concern, but not that the screen still says 'Looks good.'.

## 7. [minor] (code-script) worker/editor/edit-mode/layers/looks.ts:358

**What:** Skip the check goes to the review without saying the check was skipped: lgReview is called with good=false and an empty note. The plan only names the button, but the task listed this notice as expected behavior.

**Scenario:** Tap Publish, then Skip the check. 'Ready to publish' looks the same as a run where the check finished with no 'Looks good.' line, so nothing tells the owner the words and links were not checked.

**Suggested fix:** Pass a short 'check skipped' note to lgReview. The words need owner approval.

**Second reader (confirmed):** The behavior is as described: Skip calls lgReview(LG.run, false, '') (looks.ts:363), so openReview shows neither 'Looks good.' nor a note, the same as a timed-out or failed check. Caveat: this is a wording gap, not a break of a written requirement. The plan and design require only the Skip button, docs/EDITING.md:94 says it 'goes on without it', and the implementers chose only to withhold 'Looks good.'. The owner also pressed Skip themselves.

## 8. [minor] (code-script) worker/editor/edit-mode/layers/looks.ts:385

**What:** After Show me there is no way back to the warning list: showRow closes the sheet and drops its history entry. The task listed 'Back returns to the list where it was'; I found no such line in the PR 8 plan or in the design lines I searched.

**Scenario:** With 6 warnings, tap Show me on the third, then press the phone's Back. It does not return to 'Before you publish' (it navigates away or reloads). The owner has to tap Publish again, which re-runs the whole pass and link requests and focuses the first warning.

**Suggested fix:** Keep the last result and position, and reopen 'Before you publish' on Back; or confirm that this behavior is not wanted and drop it from the expectations.

**Second reader (confirmed):** The behavior is as described: lgShow -> showRow closes the sheet with closeSheet({noFocus:true}) (script.ts:6503-6505), and teardown calls dropHistory, so no history entry or saved result remains. For another page it navigates away. Back then leaves or reloads (onPop, 2275-2284). Pressing Publish again resets LG.links, re-runs the pass and focuses warning 0 (looks.ts:356, 371). Caveat: I found no requirement for Back to return to the list. The plan says only that Show me 'scrolls to it', and the spec test expects the screen to close, so this is an optional improvement and not a deviation.

## 9. [important] (a11y) worker/editor/edit-mode/layers/looks.ts:328

**What:** WCAG 2.4.7 and 2.4.11: after a one-tap fix, focus can land on a button that is scrolled out of view. showView sets sh.body.scrollTop = 0 (script.ts:2475) and then focuses with preventScroll (script.ts:2480), and lgScreen focuses with preventScroll again.

**Scenario:** A keyboard user on a 320 x 700 screen has six warnings and fixes the fifth with 'Use normal capitals'. The list is redrawn at the top, focus moves to the fifth row's 'Show me' below the visible area, and no focus ring can be seen. Screen magnifier users lose their place the same way.

**Suggested fix:** In lgScreen, after showView, scroll spec.focus into view (for example scrollIntoView with block 'nearest'), allowing for the sticky footer with scroll-padding-bottom on .sbody.

**Second reader (confirmed):** lgFixed calls lgBefore(run, next, LG.at), which goes through lgScreen to showView. showView clears the body, sets sh.body.scrollTop = 0 (script.ts:2475) and focuses spec.focus with preventScroll (2480). lgScreen focuses again with preventScroll (looks.ts:328). Nothing scrolls the focused row into view afterwards: the focusin handler (grabState) only updates the grab handle. With a list taller than the sheet, a later row's 'Show me' holds focus below the visible area.

## 10. [important] (a11y) worker/editor/edit-mode/layers/looks.ts:42

**What:** WCAG 2.4.11: the sticky .lfoot covers the bottom of the scrolling sheet body, and nothing reserves room for it (no scroll-padding-bottom on .sbody). A control that is inside the scroll area but under the footer counts as visible to the browser, so it is not scrolled clear.

**Scenario:** A keyboard user tabs down a long 'Before you publish' list. The focused 'Show me' or fix button reaches the bottom edge and sits entirely behind the footer with 'Publish anyway' and 'Keep editing'. The shorter versions brought in with scrollIntoView 'nearest' can also end up behind it, with focus on the first one. At 400% zoom or 200% text the footer, especially the one on 'Ready to publish', takes most of the sheet.

**Suggested fix:** While these screens show, give .sbody a scroll-padding-bottom equal to the footer height, and drop the sticky position on very short viewports.

**Second reader (confirmed):** .lfoot is position:sticky with bottom:-12px and an opaque background inside the scrolling .sbody (looks.ts:42, script.ts:1019). No scroll-padding exists anywhere under worker/editor, and no focus handler compensates. A control under the footer is still inside the scrollport, so the browser's focus scroll need not move it clear. host.scrollIntoView({block:'nearest'}) at line 461 aligns the shorter versions with the scrollport's bottom edge, behind the footer. The 400% zoom part is plausible from the CSS but was not measured.

## 11. [important] (a11y) worker/editor/edit-mode/layers/looks.ts:477

**What:** WCAG 1.3.1 and 2.4.6: the sentence that says what is wrong is not associated with the row's buttons, and focus opens on the first 'Show me', which comes after that sentence. Button names are only the action plus w.name, so they can also repeat.

**Scenario:** A screen reader user presses Publish and hears 'Show me: Headline ...' without learning whether it does not fit, is all capitals or is a placeholder. Two dead buttons on other pages have no label slot, so both rows are named 'Show me: Button' (line 279), and social links are all 'Link'. The names cannot be told apart.

**Suggested fix:** Give each row's line paragraph an id and point every button in the row at it with aria-describedby (keeping the cost id on the fix button).

**Second reader (confirmed):** The name and line paragraphs (476-477) have no id. The buttons get only aria-label = action + ': ' + w.name (482), and aria-describedby is used only for the cost. Initial focus is firsts[0], after the warning sentence. For links on another page, label is null (277), so every dead button is named 'Button'. Social links all carry the label 'Link' (243). Names therefore repeat, and the sentence that would tell them apart is not associated.

## 12. [important] (a11y) worker/editor/edit-mode/layers/looks.ts:519

**What:** WCAG 4.1.3 and the requirement for this screen: the number of warnings is never said. Only the title 'Before you publish' is announced, and after a fix the screen is redrawn with the same id, so not even that is repeated.

**Scenario:** A screen reader user cannot tell whether there is one warning or eight, or how many are left after a fix, without walking the whole list. The list also has list-style:none, which makes VoiceOver on Safari drop the list count.

**Suggested fix:** Announce the count when lgBefore draws the list, or show it as the sheet's sub line and announce it, and add role="list" to ul.lwarns. COPY IDEA (not for code): '3 things to look at'.

**Second reader (confirmed):** lgBefore neither shows nor announces a count. showView announces only the title, and only when the view id changes (script.ts:2476), so a redraw after a fix announces just CHANGED (looks.ts:422). ul.lwarns has list-style:none and no role=list. One correction: I found no count requirement in design section 8.3 or by searching the plan, so 'the requirement for this screen' is not supported. The behaviour is as described, but it is closer to minor than important.

## 13. [minor] (a11y) worker/editor/edit-mode/layers/looks.ts:442

**What:** WCAG 4.1.3: waiting states are silent. 'Working on it' is a plain paragraph in no live region, and after a fix lgFixed shows and announces nothing while the whole check runs again (up to 12 seconds, plus the review call). The only sign is the button's aria-disabled.

**Scenario:** A screen reader user presses 'Shorten it for me' or 'Use normal capitals', hears nothing for several seconds and presses again or assumes it failed.

**Suggested fix:** Pass the existing 'Working on it' string to announce() in lgShorten and at the start of lgFixed.

**Second reader (confirmed):** In lgShorten 'Working on it' is a plain p.help with no role and no announce() (442). lgFixed only sets aria-disabled and clears the error, then waits for the save, refresh, and lgPass (up to LG_ALL_MS, 12 s). announce(CHANGED) comes only after all of that (422), and lgReview may follow. Results and errors are announced at the end, but the wait itself is silent.

## 14. [minor] (a11y) worker/editor/edit-mode/layers/looks.ts:35

**What:** WCAG 1.3.1: the fold's '+' and minus signs are CSS generated content, which browsers include in the summary's accessible name, on top of the native expanded or collapsed state.

**Scenario:** A screen reader reads 'plus, See the old and new words, collapsed'.

**Suggested fix:** Use the empty alternative text form (content: '+' / ''), with the plain declaration before it as a fallback, or draw the sign with an aria-hidden element.

**Second reader (confirmed):** Lines 35-36 put '+' and the minus sign in summary::before as plain generated content, with no empty alternative text. The summary has no aria-label (540), so its name comes from its content, and the accessible name computation includes ::before text. The native expanded state is exposed as well. How the sign is spoken varies by screen reader, so this is minor.
