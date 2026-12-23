# Review findings for pr4be (confirmed or unsure after a second reader tried to refute them)

## 1. [important] (code) worker/editor/edit-mode/drafts.ts:2655

**What:** Taking back only the announcement words leaves the last-day edit that came with them. editRevert drops /endsOn only when there was no announcement before (before === "").

**Scenario:** The live notice is "Closed July 4." with endsOn in the past, so it is hidden. The owner types new words; withNoticeEdit adds /endsOn = null. The owner then uses Take back on the words row. The null last-day edit stays, so the next publish puts the expired "Closed July 4." back on every page with no end date. The reverse case: live "Spring sale" with no end, a closure with announce on, Take back on the words row. "Spring sale" now ends on the closure's day.

**Suggested fix:** When /text is reverted, also drop the /endsOn edit that was made with it. At minimum, drop it when its value is null and its before date is past (the automatic clear), and when it was set by the closure that set the words. Add a test for both.

**Second reader (confirmed):** Traced by reading; not run. editRevert (drafts.ts:2655) drops /endsOn only when the /text edit's before is "". withNoticeEdit (1035-1042) adds /endsOn=null when the live last day has passed; the /text before is then "Closed July 4.", so taking back the words leaves the null edit. setOperations publishes it as a plain set, so the old words show again with no end date. Reverse case: saveClosure (2596-2599) sets /text and /endsOn=entry.to over a live "Spring sale"; reverting /text leaves the closure's end date on it. The leftover last-day edit does stay as its own row in the change list, but nothing removes it or blocks publishing.

## 2. [minor] (code) src/settings/closure-sentence.ts:21

**What:** The 'for <reason>' stripping accepts phrases that change what is meant (a part day or a recurring period), so the sentence is read as a single full-day closure.

**Scenario:** "closed friday for early close" or "closed friday for a late opening" gives {closed: true} for the whole of Friday. "closed friday for the winter" gives one Friday only. Once Task 6 wires the parser, this is saved with no AI and no question.

**Suggested fix:** Add early, late, earlier, later, before, after, close, closing, open, opening, season, winter, summer, spring, fall and holidays (as a period) to CLOSURE_NOT_A_REASON, keeping 'for the holiday' as the allowed ending. Add table rows.

**Second reader (confirmed):** I ran parseClosure: "closed friday for early close", "closed friday for a late opening" and "closed friday for the winter" (today 2026-12-22) each return a single full-day closure for 2026-12-25. CLOSURE_NOT_A_REASON has none of early, late, close, opening or winter. The parser is not wired to the ask box yet (Task 6), so the no-question save is a future effect.

## 3. [minor] (code) src/settings/closure-sentence.ts:68

**What:** A month-to-month range that is already under way across New Year is dated a year late. The 'under way' check builds both ends in today's year, so it cannot see a start in the previous year.

**Scenario:** today = 2027-01-01, "closed dec 30 to jan 2" returns 2027-12-30 to 2028-01-02 instead of 2026-12-30 to 2027-01-02. It is within 400 days, so it saves, and the current closure is missing from the site.

**Suggested fix:** When the end's month and day is earlier in the year than the start's, also try began = last year and ends = this year, and use it if began < today <= ends.

**Second reader (confirmed):** I ran parseClosure("closed dec 30 to jan 2", "2027-01-01"): it returns 2027-12-30 to 2028-01-02. The under-way check in closureRange builds both ends in today's year, so began (2027-12-30) is not before today and last year's start is never tried. The start is 363 days ahead, inside the 400-day limit the finding cites (I did not re-check that limit in special-hours.ts).

## 4. [minor] (code) src/edit-mode/try-it-docs.ts:57

**What:** The demo's public docs.json carries the announcement's words and last day even after that day has passed, although the site no longer shows them. The file's own rule is to hold only what a visitor can already see.

**Scenario:** notice.json is {text: "Closed July 4.", endsOn: "2026-07-04"} and try-it is on. A build in December writes those words to out/_try-it/docs.json, and the demo's Announcement screen offers them as current.

**Suggested fix:** Use empty text and a null endsOn when endsOn < hours.today, and add a test.

**Second reader (confirmed):** tryItDocs (try-it-docs.ts:57) pushes the notice's raw /text and /endsOn with no comparison to hours.today, and finish-build.mjs:103-106 passes notice.json unfiltered and writes docs.json. The site hides an expired notice through noticeToShow in Notice.tsx, so the public file holds words a visitor cannot see, against the file's header rule. Only builds that carry try-it mode are affected.

## 5. [minor] (code) worker/editor/change-list-documents.ts:519

**What:** With timed.rebuild on and the hook set, the review text still says an announcement comes down at the first publish after its last day. That is now false. The implementer flagged this as concern 3.

**Scenario:** On a site with the rebuild on, the owner reviews a closure with announce and reads that the notice stays until the next publish, but the timer removes it at midnight.

**Suggested fix:** Pass timedAuto into the change-list context and word the line by it.

**Second reader (confirmed):** noticeSection (change-list-documents.ts:519) always says "it comes down at the first publish after that date". timedAuto reaches only the drafts state (factory.ts:93, service.ts:587, drafts.ts:2541), never the change-list code. With timed.rebuild on and a usable hook, the timer rebuilds the site after the last day, so the line is wrong. The timer acts on its next run after the day ends, not exactly at midnight. The implementer's report lists this as concern 3.

## 6. [minor] (security) /home/user/site-template/.claude/worktrees/agent-a5021aa1adc461d61/worker/editor/connections.ts:66

**What:** The Connections row "Comes down on its own" checks only that REBUILD_HOOK_URL is present. The timer (worker/timed.ts:49) and the state answer (`timed.auto`, through `comesDownOnItsOwn`) also need the address to match the deploy hook pattern. The row can therefore promise something the Worker will refuse to do. The implementer's report lists checking by presence as a decision; the false promise is its effect.

**Scenario:** Grant sets the secret with a trailing slash, a query string or the wrong Cloudflare address, and `timed.rebuild` is true. Connections shows the row as connected and says "Announcements, days off, different hours and events leave your site after their last day." The timer refuses the address and never posts, so an ended closure stays up until the next publish. The only sign is a `rebuild_bad_hook` log line, written only when a rebuild falls due, while Edit mode's `timed.auto` says false.

**Suggested fix:** Base the row on the same test as the timer: pass the boolean from `comesDownOnItsOwn(config, env)` into `connectionRows` (a boolean only, never the value), and show "Not set up yet" when it is false.

**Second reader (confirmed):** worker/index.ts:70 passes presentSecretNames(env), which only checks for a non-empty string. connections.ts:66 then shows the row as connected when timed.rebuild is true and that name is present. timed.ts:11-14 needs an exact deploy hook address (anchored regex, so a trailing slash, query string or other address fails). runTimed (timed.ts:48-51) logs rebuild_bad_hook, only when a rebuild is due, and never posts. factory.ts:93 uses comesDownOnItsOwn, so timed.auto is false while Connections promises removal. Nothing else validates the address for that row. Caveats: the implementer's report (lines 112-113) says the row goes by presence 'as asked', and the other rows also go by presence, so this is a deliberate choice whose effect is real but minor.

## 7. [minor] (security) /home/user/site-template/.claude/worktrees/agent-a5021aa1adc461d61/worker/editor/edit-mode/drafts.ts:2655

**What:** Functional, not a security hole. Taking back an announcement's words takes its last day back only when there was no announcement before (`edit.before === ""`). When a closure replaced an existing announcement, taking back the words leaves the closure's last day in the draft, now attached to the old announcement.

**Scenario:** The live announcement is "Spring sale" with no last day. The owner saves "closed Thursday, November 26" with the announcement on, so the draft holds new words and `endsOn` 2026-11-26. In the change list they take back only the "Announcement: Closed Thursday..." row, then publish. "Spring sale" goes live with last day November 26 and disappears after that date. The leftover "Announcement: last day November 26" row is the only hint.

**Suggested fix:** In `editRevert`, when `/text` of `settings:notice` is taken back, also drop the draft's `/endsOn` edit if it came in with those words (for example, if it equals the last day `saveClosure` set), not only when `before` was empty.

**Second reader (confirmed):** With 'Spring sale' live and no last day, saveClosure (drafts.ts:2596-2600) adds two separate edits: /text with before 'Spring sale', and /endsOn with the closure's last day. editRevert (2655-2656) drops /endsOn along with /text only when the text edit's before is an empty string, so here only /text is removed. The remaining /endsOn edit becomes a plain set operation (1361-1363), and nothing in the revert path clears it. The old announcement would publish with the closure's last day, and noticeShows (src/settings/notice.ts:67) hides it after that date. The separate 'Announcement: last day ...' row (1511) is the only hint. Traced by reading, not by running it. Undo, or dropping the ask when the closure came from the ask box (editDropAsk, 2717-2722), does restore both edits, so only taking back the single words row is affected.
