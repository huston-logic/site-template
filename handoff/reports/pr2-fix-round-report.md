# PR 2 fix round

Commits on worktree-agent-a3a11bbb640c38638 (not pushed): fbabedb, 99e3836, and the last one (photo screen height).
Specs marked OTM are in tests/a11y/edit-mode-one-tap-more.spec.ts (new, 13 tests, phone and desktop).

## Part A, first-time owners
1. More starts with "This part of the page" (heading in quotes, the four buttons with their reasons, "How this part looks"). The Section tile and its screen are gone. An item's own rows (Take out this item, Move this item up/down, Hide this item, Take out this team member, Change the video address) are plain rows in More under that group, since "How this part looks" would be the wrong name for them. From the part's own sheet, More shows only the design row, because the four are on the sheet beneath. From the bar: no group. Test: OTM "More starts with..."; words sweep; the section, list, tile and history specs.
   Job 22 was already 3 taps with a ceiling of 3 (tap the section's empty space, Hide, Show again). Going by a heading and More is now 4 (was 5). No ceiling could be lowered.
2. No count on a phone number or email address until too long. OTM "a phone number and an email address...".
3. The line under the old description. OTM "after a pick...". The preview is smaller after a pick so nothing is cut off at 390 by 844; at 320 by 640 the screen scrolls.
4. Two-line title clear of the handle at 390 and 320. OTM "a title of two lines...". The header is 8 px taller on every sheet.
5. Three titles. Anything before the page's main part is "Top of every page" (the announcement too), after it "Bottom of every page", inside it "Part of the design". A fixed photo or fixed words in a section had the title "Photo" or "Words"; those are now "Part of the design" too. Words inside main that belong to no section now say the design sentence, not "part of every page". OTM "what cannot change...", the fixed-photo cases.

## Part B, review
1. undo-rows.ts: rows for an item hidden or shown again, a video's and episode's address, a piece's photos, filters, availability, price, options; and one "as it was before the change" row whenever anything else differs, beside other rows too. undo-rows.test.ts, two new tests.
2. own-rules.ts menuName. owner-words-drafts.test.ts (skips where fixedMenu).
3. Change names, plus the other clashes the new test found: numbered steps' two texts, a review's role and business, the before/after words, the voice boxes. A site's own section with two alike fields gets numbers ("Words 1", "Words 2"). owner-words.test.ts "no two fields...".
4. The "Also in" offer waits like the saved line; a press drops it only once shown; Undo, Redo and Take back drop a waiting one. OTM "a button's look...".
5. placePhoto reads the description and crop when the upload ends; the smaller buttons are off meanwhile; errors go to the bar when the screen is gone. The buttons and the error are pinned by OTM "while a photo goes in..."; the late read of the crop has no test of its own.
6. Redo's result is said in Your changes, refusals in red. OTM "a Redo pressed...".
7. Hours and logo have no Ask and More row. OTM "what cannot change..." pins the hours; the logo has no test of its own. The piece screen keeps the row: most of it saves as you press.
8. The Show before line. OTM "Show before says so...".
9. Empty lines are visually hidden, not display none; the same fix for the ask line's status. OTM "the lines above the bar...".
10. Card capped to the visible height, scrolls inside. OTM "the card is never taller..." (a short window stands in for the keyboard; only a phone proves the keyboard).
11. Two fingers, or a zoomed page, are let through. OTM "two fingers..." (the zoomed-page half has no test).
12. Focus back on More. OTM "More starts with...".
13. The handle is a button with aria-expanded, 64 by 44, hidden from a keyboard and screen reader when there is nothing more to show. OTM "the handle is a button...".
14. The photo's name carries its description and follows a change. OTM "after a pick...".
15. Focus moves to Undo (or the bar's heading) before the offer goes. OTM "a button's look..." (checks only that focus stays in the editor).
16. aria-describedby on Describe it. OTM "after a pick...".

## New or changed owner words
- This part of the page (now also a heading in More) / How this part looks (was "Section", then "Design")
- Make this bigger (name of the handle; read aloud, not shown)
- Top of every page / Bottom of every page / Part of the design
- It is read aloud to people who can't see the photo.
- Showing your site as it was. / Show my changes (now also a button above the bar)
- A menu name like "More" doesn't say where it goes. Use the page's own name. (curly quotes; the owner's word)
- Change list: Pair 1, photo before / Pair 1, photo after / Address, line 1 / Address, line 2 / Step 1, first words / Role / Business / Words over the photo before / Words over the photo after / the voice boxes by their own labels; "Pair" for an item of a before-and-after
- Undo last change: Hides question 2 / Shows again question 2 / Video address: ... / Episode address: ... / Photos, Filters, Availability, Price, Options: as it was before the change
- Photo's read-aloud name: Change photo. <its description>

## Checks, on the final code (f90dfe1; the last commit after it changes only the spec's number table)
- npm run check: passed. Unit tests 2648 of 2648 and 1062 of 1062.
- Whole browser suite, port 4828: 906 passed, 134 skipped, 0 failed (12.3 min). A first full run had 3 failures from this round (one spec's opener, on both projects, and the photo screen 3 px too tall); both fixed before the final run. WebKit was not run.
- Production build against main: 104 files each, none different.
- report:taps: 13 of 33 jobs within budget, 12 cannot be done, taps as before the round: jobs 2, 4, 5, 7, 17, 26 take 2; 18, 22, 32 take 3; 19, 23, 24, 33 take 4; 11, 20 take 5; 14, 15, 25 take 6; 10, 13 take 7; 8 takes 8.
- Most choices on one screen: More went from 10 to 15 for the jobs that go through a section's heading (the four buttons and the design row are now there, and the handle counts as one). The handle adds 1 to other sheets.
- Pictures looked at: /tmp/claude-0/s/141306131677/scratchpad/pr2/shots/f1-*.png (20).

# CI round

Commits: the one titled "a typed Space never ends a question; a tap's screen fits in any font", and f69167c.

## A. The system font
- tests/a11y/ci-fonts.conf (copied as given); playwright.config.ts sets FONTCONFIG_FILE on Linux through launchOptions.env; docs/CLOUD-RUNS.md says why. playwright.sheet.config.ts and playwright.tracking.config.ts are unchanged.
- The screen a tap opens (photo, part of the page, link, taken-out item, cannot change) grows with its content up to the screen less 16 px. Pinned by edit-mode-tap.spec.ts "a photo: three actions..." (after a pick, 390) and OTM "the screen a tap opens shows all it holds" (photo before a pick, a part, the top part with its reasons, cannot change; 390 and 320). A link's screen uses the same code but is not in that test.
- A form longer than the screen itself (the hours, a catalog piece) keeps half the screen: it scrolls either way, and full height hid the piece whose price was being changed. The existing catalog specs caught this. A shorter form grows to fit.
- The sweep now measures every screen at 390 and at 320. No action button wraps at either under DejaVu Sans; no button needed a change for it.
- Sample chips already carried data-sample; the sweep leaves that kind out of the two-line rule, with the reason in a comment. Their corners and padding now suit two lines.
- Also uncovered: the ask box's grey words were cut across a second line at 320; they now stay on one line.
- Pictures f2-*.png (12), looked at.

## B. A Space in a question
- onTap: with words open, a click with detail 0 is held back and never ends the edit (in place and card). A screen reader's or script's click outside therefore no longer saves; Done, Enter and a real click do.
- keyup of Space and Enter is prevented on the open words. Enter's keydown was already prevented.
- OTM "signed in: ..." and "in the demo: a click no pointer made...", phone and desktop. The demo one failed on the build from before the fix (the words closed), then passed. The signed-in one loads the script from source, already fixed when first run, so it was not seen failing. The CI browser's own behaviour was not reproduced here.
- Same trap elsewhere: a scan of /, /services, /about, /contact, /privacy, /blog, /blocks and /blocks/sample for marked words inside button, label, a, summary, input, select, textarea or role=button. Found: a question in a summary (faq); words in links (hero, closing-cta, photo-text, latest-posts, offer and hiring buttons; phone and email in business-details and the footer; the business name). None in a button or label. A Space does nothing on a link, and both guards cover them.

## Checks on f69167c
- npm run check passed (2648 and 1062 unit tests).
- Whole browser suite with the CI font: 911 passed, 135 skipped, 0 failed, 13.6 min with PW_NO_CAP=1. The run before it had 2 failures (the catalog piece, above), fixed.
- Production build against main: 104 files each, none different.
- report:taps: unchanged, 13 of 33 within budget, 12 cannot be done.
