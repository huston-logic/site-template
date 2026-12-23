# Review findings for pr7be (confirmed or unsure after a second reader tried to refute them)

## 1. [important] (code) src/nudges/dates-in-words.ts:49

**What:** A dash or 'to' followed by a smaller number is read as a range of days that runs backwards. The run is then dated to that smaller number (or to next year when a year is written). This includes clock hours written without am/pm, which the WORDS_DAY lookahead does not exclude.

**Scenario:** A page says 'Open house March 14 - 1 to 4 pm' and today is March 5. The match is 'March 14 - 1', the date becomes March 1, and the owner is asked 'Your ... page says ... That date has passed.' about a future event. 'June 14 - 3 bedroom home tour' behaves the same way. 'March 14, 2026 - 1 to 4 pm' becomes 2027-03-01.

**Suggested fix:** When no second month is written and the last day is not after the first, treat it as no range and date it by the first day. Add these cases to dates-in-words.test.ts.

**Second reader (confirmed):** In dates-in-words.ts, 'March 14 - 1 to 4 pm' matches with m[5]='1': WORDS_DAY's lookahead only rejects am/pm directly after the number, and ' to' passes. No second month means lastMonth=3 and lastDay=1. With no year, line 53 calls wordsNearest(3,1), which gives March 1. On March 5 that is before today, and rules.ts line 141 does not exclude it, so the owner is asked. With a written year, over=true adds one, giving 2027-03-01. '- 3 bedroom' takes the same path. Nothing checks that the last day comes after the first.

## 2. [important] (code) worker/editor/edit-mode/nudges.ts:99

**What:** 'Yes, closed' calls saveClosure with announce: null. On a site that shows no hours, saveClosure announces anyway with the standard words, so it replaces a current announcement and its end date without showing it or saying so. Design 6.3 (lines 254-256) says a closure that replaces a showing announcement shows those words and says 'This replaces it.' first.

**Scenario:** The site has no hours and shows 'Holiday sale: 20% off through December 24'. The owner taps 'Yes, closed' on the Thanksgiving card, on the owner home or the line. The draft now holds 'Closed Thursday, November 26.' with that end date. Publishing it removes the sale announcement, and after Thanksgiving no announcement is left.

**Suggested fix:** When the site shows no hours and a current announcement exists, do not save in one tap. Return a go to the closure screen (which shows the replace warning), or say in the question and answer that it replaces the showing words.

**Second reader (confirmed):** nudges.ts line 99 passes announce:null, but drafts.ts line 2624 sets announced = isObject(input.announce) || !shows. On a site with no hours it therefore writes /text and /endsOn over the current notice (lines 2627-2632), with no check for one already showing. The holiday question does ask when hours are null (rules.ts line 73). The owner home reply is a bare redirect, and the JSON reply only carries announced and text, never that something was replaced. Spec 6.1 (lines 254-256) requires showing the replaced words and saying 'This replaces it.' first. The draft can still be undone, and the change list shows it before publishing. The plan does ask for the announcement on such sites, but not for a silent replacement.

## 3. [important] (code) worker/editor/owner-routes.ts:260

**What:** The redirect targets for answers that open something do not reach it. No code reads ?job= (GET /owner/edit redirects to `to ?? "/"` and drops it), and 'publish' goes to bare /owner/edit, which never opens the changes screen. When go has a job, its page is dropped too.

**Scenario:** On the owner home the owner taps 'Publish them', 'Take it down' (announcement), 'Change them' or 'Add photos'. All four land on the site's home page with nothing open and nothing published or changed. 'Add photos' does not even reach the gallery page that go.page names. The route test only asserts the Location string.

**Suggested fix:** Keep the page in the URL (to=go.page) alongside job. Make GET /owner/edit carry job and the changes screen through to the editor, or land this together with the PR that reads them.

**Second reader (confirmed):** nudgeTarget (owner-routes.ts lines 260-264) returns ?job=... without go.page, and bare /owner/edit for 'publish'. GET /owner/edit (edit-mode/routes.ts lines 244-249) reads only `to` and redirects to `to ?? '/'`, so job is dropped and the changes screen is never requested. No other code reads job. All four answers land on the home page with nothing opened. The implementer's report says ?job= does nothing until PR 3, so this is a known ordering gap for job. The lost gallery page and the 'publish' target are not covered by that note.

## 4. [important] (code) worker/editor/owner-routes.ts:253

**What:** 'Yes, closed' on the owner home saves a draft and returns to /owner with no word that anything was saved or still needs publishing. The card just disappears.

**Scenario:** On Thanksgiving morning the card says 'Today is Thanksgiving. Are you closed?'. The owner taps 'Yes, closed' and sees the question vanish, so believes the site says closed. Nothing is live, and the waiting-draft question only appears after 24 hours, when the day is over.

**Suggested fix:** After a closure from the owner home, show one line 'Saved, not published.' with a link to publish, for example a message page or a redirect flag the home reads.

**Second reader (confirmed):** For 'closed', answer() returns no `go`, so nudgeTarget gives a 303 to plain /owner. renderOwnerHome has no saved or unpublished-draft message. Its 'Waiting for your yes' list comes from editor.waiting(), which is proposals and not the Edit mode draft. The draft question needs 24 hours (NUDGE_DRAFT_HOURS). The implementer's own concern 1 says the same.

## 5. [important] (code) src/nudges/rules.ts:130

**What:** An ended announcement is asked about as 'still shows' even when the live build has already dropped it. Events are checked against the build's /_timed.json, but the notice is not.

**Scenario:** timed.rebuild is on, or any publish happens after endsOn. The build leaves the ended announcement off (noticeToShow). The owner is still asked 'Your announcement ended on December 26 and still shows.' with 'Take it down', again every 30 days after 'Not now'. The same text becomes the monthly note's fact.

**Suggested fix:** In nudgeSite, apply the same builtMoments check used in eventsShown to the notice's end-of-day moment, and pass no notice when the live build was made after it ended.

**Second reader (confirmed):** nudgeSite passes the notice from the file plus draft edits, with no build check (drafts.ts line 3324), while events go through eventsShown and builtMoments. nudgeEnded (rules.ts line 130) only tests endsOn < today. The build drops an ended notice through noticeToShow in Notice.tsx, and notice.json keeps the ended words. After any later build the owner is still told it 'still shows'. The implementer's concern 2 admits this and says it was done as instructed, but the statement is still untrue.

## 6. [minor] (code) src/nudges/rules.ts:141

**What:** A yearly date written with no year is reported as passed, because only history words such as 'since' or 'opened' are excluded.

**Scenario:** A page says 'We are closed July 4 every year.' From July 5 to early November the owner is asked 'Your Visit page says ... That date has passed.', again every 30 days after 'Not now'.

**Suggested fix:** Skip a year-less date when its sentence says 'every', 'each year' or 'annually'.

**Second reader (confirmed):** 'July 4 every year' matches as a date with no year. From July 5, wordsNearest gives this year's July 4 for up to 120 days back (about November 1). The only text filter, NUDGE_HISTORY_RE, looks at words before the date and has nothing for 'every' or 'annually'; only legal-sections blocks are skipped. The question is asked, and it returns after each 30-day snooze within that window because the id is the same.

## 7. [minor] (code) worker/editor/owner-routes.ts:91

**What:** Not verified in a browser, and the guard predates this branch. The owner page is served with Referrer-Policy: no-referrer while every POST requires Origin to equal siteUrl. The Fetch standard sends 'Origin: null' for a non-CORS form post under no-referrer, which would make the new script-free card buttons answer 403. The tests set Origin by hand, and the spec test only uses setContent.

**Scenario:** With JavaScript off or on, tap an answer on the owner home in a real browser. If Origin arrives as 'null', the response is 'That form didn't come from this page.'

**Suggested fix:** Post the card once from a real browser against the running Worker. If it is refused, use referrer-policy same-origin on these pages.

**Second reader (confirmed):** Tested in real Chromium 159 with a minimal local server, not the Worker itself: a plain form POST from a page served with Referrer-Policy: no-referrer sent 'Origin: null' (Sec-Fetch-Site: same-origin). The same form under same-origin sent the real origin. pageHeaders sets no-referrer on the owner home (owner-routes.ts line 91), and line 184 refuses any Origin other than siteUrl, so the card's plain forms to /owner/nudge get the 403 'That form didn't come from this page.' The guard predates this branch and affects the other plain owner forms too (publish, discard, undo). It breaks every answer on the new card, so it deserves more than minor severity.

## 8. [important] (security) /home/user/site-template/.claude/worktrees/agent-a9d64baa2cab99f44/worker/editor/owner-routes.ts:91

**What:** The owner home is served with `referrer-policy: no-referrer`, but its form posts must carry `Origin` equal to the site URL (line 184). Under the Fetch standard, a plain (non-CORS) form POST from a no-referrer page sends `Origin: null`. The new question card is made only of plain form posts, so every answer should be refused in a real browser. The header and check were there before this branch and affect the other plain owner forms too (publish, discard, undo, rename, connect). This branch adds a feature that depends entirely on them. The Worker tests set the Origin header by hand, and the browser spec uses `setContent` and never submits a form, so nothing catches it. Found by reading the code and from the standard; I could not run a browser to confirm.

**Scenario:** A signed-in owner opens /owner in Chrome or Firefox, with or without JavaScript, and taps "Yes, closed". The browser posts to /owner/nudge with `Origin: null` and `Sec-Fetch-Site: same-origin`. Line 184 compares null with the site URL and answers 403 "That form didn't come from this page." No closure is saved.

**Suggested fix:** Send `referrer-policy: same-origin` on the owner HTML pages: line 91 here, and the assertion at owner-routes.test.ts:131. It still sends no referrer to other sites, and same-origin posts keep their real Origin. Keep the Origin check as it is. Add one browser test that really submits a card form to the routes with JavaScript off.

**Second reader (confirmed):** owner-routes.ts:91 sends referrer-policy no-referrer on every owner HTML page, owner-page.ts has no meta or form override, and line 184 needs Origin to equal config.siteUrl. nudgeCard (owner-page.ts:495) is plain form posts only, and /owner/uploads.js only drives the upload form. I tested the browser behaviour with a small throwaway server and installed Google Chrome, JavaScript off: under no-referrer a same-origin form POST sent 'Origin: null' with 'Sec-Fetch-Site: same-origin'; under referrer-policy same-origin it sent the real origin. So line 184 answers 403 and nothing is saved. I did not run the real Worker or Firefox. The fault predates this branch and also hits publish, undo, rename, remove and connect, which post plain forms from the same pages. The proposed fix works in Chrome.

## 9. [minor] (security) /home/user/site-template/.claude/worktrees/agent-a9d64baa2cab99f44/worker/editor/edit-mode/nudges.ts:121

**What:** The KV writes in `answer` (lines 104, 121 and 123) are not guarded, though `list` guards the same write at line 82. Workers KV can refuse a second write to one key within a second. The rejection goes up through handleOwner, and I found no catch in worker/index.ts, so the owner gets a bare error instead of the route's plain-words answer.

**Scenario:** Two questions are waiting. The owner taps "Not now" on the first and, under a second later, on the second. Both write the same `nudge:<ownerKey>` key, the second put is refused with a 429, the request fails with an uncaught error and that question is not hidden. In the same way, if the first-day write failed in `list`, "Yes, closed" can save the draft and then fail at line 104, so the owner is told of an error although the closure was saved.

**Suggested fix:** At line 104, ignore a failed write as `list` does, because the closure is already saved. At lines 121 and 123, catch the failure and return the existing `{ ok: false, settled: false, message, problems }` reply with a plain "try again" message.

**Second reader (confirmed):** In nudges.ts, the puts at lines 104, 121 and 123 are awaited with no catch, while line 82 catches the same write. Neither the /owner/nudge branch in owner-routes.ts, postRoute in edit-mode/routes.ts, nor the default handler in worker/index.ts catches a rejection, so a refused KV put becomes an uncaught error. At line 104 this happens after saveClosure has already saved the draft. Whether KV really refuses depends on timing: two writes to one key within about a second, which is narrow on the owner home (each answer reloads the page) and more plausible through the JSON route. Minor is the right severity.

## 10. [minor] (security) /home/user/site-template/.claude/worktrees/agent-a9d64baa2cab99f44/src/nudges/rules.ts:130

**What:** The ended-announcement question looks only at notice.json, not at whether the live build still shows the announcement. Events do get that check (`eventsShown`, drafts.ts:3275). The implementer lists this as concern 2. The result is a false statement to the owner that keeps coming back.

**Scenario:** An announcement ends on December 26 and the timed rebuild takes it off the pages on December 27. notice.json still holds the text and the past date, so the owner home says "Your announcement ended on December 26 and still shows." That is untrue, and it returns every 30 days after "Not now" until the owner edits the notice.

**Suggested fix:** In `nudgeSite`, pass `notice: null` when the live build's /_timed.json is readable and does not list the end of the notice's last day, as `eventsShown` does for events.

**Second reader (confirmed):** drafts.ts:3324 passes notice.json (with draft edits) straight through, and rules.ts:130 checks only text and endsOn < today. The build leaves out a notice past its last day (noticeToShow in src/lib/chrome-view.ts, used by Notice.tsx), and moments.ts lists the notice's end so the timed rebuild removes it, but nothing clears the file. Only events are checked against builtMoments (drafts.ts:3286-3288). After that rebuild, 'still shows' is untrue, and it returns when the 30-day snooze ends. The implementer's report admits this as concern 2 and says it followed instructions, so it is a known choice, but the scenario is real.

## 11. [minor] (security) /home/user/site-template/.claude/worktrees/agent-a9d64baa2cab99f44/src/nudges/rules.ts:141

**What:** Dates that recur every year are reported as passed. A date with no year resolves to its nearest occurrence up to 120 days back, and `NUDGE_HISTORY_RE` exempts only words such as "since" and "updated". Since `pickNudges` shows only one ended or passed question at a time, a false one also holds back a real one until it is hidden.

**Scenario:** A Visit page says "We are closed on July 4 and December 25." On December 26 the owner is told "Your Visit page says '...December 25'. That date has passed.", although the sentence is still right. If the event list also has an event that is over, page dates come after events, so that one is still asked first; but a second page's genuinely passed "Open house December 20" can be held back.

**Suggested fix:** Skip a date with no year that falls on one of the country's fixed-date holidays, or whose sentence says "every", "each year", "annual" or "closed on". Add those cases to rules.test.ts.

**Second reader (confirmed):** I ran the branch's rules.ts with today 2026-12-26 and the text 'We are closed on July 4 and December 25.' It produced: Your Visit page says 'We are closed on July 4 and December 25'. That date has passed. (The quote is the whole sentence, not '...December 25' as the finding wrote; the effect is the same.) NUDGE_HISTORY_RE has no recurring-date words and there is no holiday exemption. With a second page saying 'Open house December 20', pickNudges returned only the Visit question, so the genuinely passed date is held back until the first is hidden.
