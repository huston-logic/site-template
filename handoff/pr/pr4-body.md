Needs your eyes: `site.config.ts` gains `timed: { rebuild: false }` (off). `package.json` gains two test folders in `test:worker` (no dependency). AGENTS.md changed (the Worker and Edit mode paragraphs, the list of modules the Worker may import). `docs/SECRETS.md` gains the optional secret `REBUILD_HOOK_URL` (a name only). No change to CLAUDE.md or README. Every new or changed word an owner sees is under "Owner words to approve". One thing only you can do is under "Needs Grant".

Owner note: You can now mark a day off or different hours in one step, and change your hours and the announcement right where they show.

## What changed

Edit mode build 12, PR 4: hours, closures and announcements (design spec section 6).

- **A day off or different hours, as one flow.** "Closed or different hours": which day (and a last day, if more than one), **Closed** or **Open different hours**, and a box "Also say so at the top of the site". One Save, one Undo step. The day shows under the weekly hours on the page and in the search data (`specialOpeningHoursSpecification`), and it leaves both after its last day.
- **The weekly hours in one short screen.** A tap on the hours opens **Hours**: each day one row, **Same as the day above**, one **Save**. The seven-day form left the Business screen.
- **The announcement where it shows.** A tap on the line at the top types in it at once, with **Show until** (a date) and **Take it down**.
- **Said in a sentence.** "We're closed Friday for the holiday" typed in the ask line is read by code, with no AI call and no credit: "Done: closed Friday, December 25. That one didn't use a credit." with **Undo**.
- **Words that say "closed" offer the real thing.** In the first round every simulated owner wrote the closure as an announcement and left the hours saying open. After such words the editor now asks once: "Show Friday, December 25 as closed in your hours too?" **Yes**.
- **One thing done is one change.** The words and their last day, or a day off with its line at the top, count as one change with one Take back.
- **Coming down on its own (off until you turn it on).** A build writes `_timed.json` (the moments something ends; no page links it). With `timed.rebuild` on and a deploy hook set, a 15-minute timer asks Cloudflare for one rebuild after such a moment, so an ended announcement, day off, offer or event leaves the site with nobody publishing. With it off, the editor says so honestly.
- **Also on Google.** After a day off or changed hours: "Also update your Google profile (opens in a new tab)" (a link; no Google API).
- **The owner rig** types a whole date or time into a date or time box, as a phone's wheels do.

## Why

Jobs 1, 2 and 3 of the owner homework are the ones every owner does: a closed day, the regular hours, a line at the top. Before this, a closed day could not be done at all (the three simulated owners wrote words somewhere else), and nobody managed to change Saturday's closing time.

## Numbers

| Job | Budget | Before | Now |
| --- | --- | --- | --- |
| We're closed or have different hours for a day | 2 | could not be done | 3 taps, or one sentence alone |
| Change our regular hours | 2 | 2 (through a 46-choice form) | 2 |
| Put an announcement at the top of the site | 2 | could not be done | 2 |

First-time owners (three simulated owners who have never seen the editor; two rounds of nine sessions, every result checked against the saved draft):

| Job | Before | Now |
| --- | --- | --- |
| Closed this Friday | "done" by 3 of 3, but as words in another place; 6, 7, 9 taps; 2, 3, 4 wrong | 3 of 3, with Friday closed in the hours AND said at the top until that day; 4, 4, 4 taps; no wrong tap |
| Saturday closes at 4 | 0 of 3; all gave up | 3 of 3; 5, 5, 5 taps; no wrong tap. They did not see the hours while scrolling and went through More; the next pull request (Quick changes) puts "Change our regular hours" one tap from the bar |
| Change the line at the top | not run | 2, 2, 2 taps; no wrong tap |

What still made them stop and think, and where it is fixed: "After December 25 it stops showing the next time you publish." read as a chore to remember, and "does it still show on the 25th?" (reworded in the lists pull request, one sentence for everything that ends); the Hours list jumping back to Monday after Save, no line after **Yes** saying the hours changed, and an announcement of two sentences ("Closed Friday. Happy holidays!") getting no offer (a small follow-up pull request).

## Needs Grant (per site, to turn the timer on; nothing here did any of it)

1. Cloudflare dashboard, Workers & Pages, the site's Worker, Settings, Builds, Deploy Hooks: make one named "Ended things" for the production branch.
2. In a terminal in the site's folder: `npx wrangler secret put REBUILD_HOOK_URL`, and paste the hook's address when asked.
3. In `site.config.ts` set `timed: { rebuild: true }`, and check `business.timeZone` is the business's own (not "UTC").
4. `npm run sync:config`, then a pull request.
5. Check on the first site: an announcement whose last day is today comes down shortly after midnight. Nothing here proves the hook, the timer or how long the rebuild takes.

## Checks

- [x] `npm run check` passes (Worker tests 2,813, script tests 1,072)
- [ ] Required checks green on GitHub: `check`, `a11y`, `lighthouse`, `dependency-review`
- The whole browser suite, in CI's font: 953 passed, 137 skipped by their own rules, 0 failed.
- A production build of a site with no special hours, no announcement and the timer off is the same as `main`'s, file by file, except the new `_timed.json`.
- No AI call in any tap or in the sentence path (Worker tests with the fake AI; a browser test). Every changed route has a call-budget scenario (25 calls).
- The demo shows every flow from the tab's memory and posts nothing.
- One review pass, four readers (code twice, accessibility, security), each finding checked by a second reader: 16 findings, none refuted, all fixed. The two that mattered most: a last day saved with the words stayed behind when the words were taken back, and two Removes pressed quickly could put a day off back.
- CodeQL flagged one line on the first push: a test that looked for the deploy hook's host name as a substring ("Incomplete URL substring sanitization"). The test now checks that no part of the address shows (host, path, the hook's id, any "http"), which is stricter; no shipped code changed.
- Design critique from screenshots at 390, 320 and 1280 wide.
- Only a real phone can show the date and time boxes as iOS draws them; that is in the test walk in STATUS at the end of build 12.

## Owner words to approve

Screens and buttons: "Hours", "A day off or different hours", "Change", "Remove", "Every week", "Same as the day above", "Closed", "Open", "Opens", "Closes", "Save", "Closed or different hours", "Which day?", "to Last day, if more than one", "Open different hours", "Also say so at the top of the site", "Announcement", "Words", "Show until", "Take it down", "Yes".

Lines:
- "Saved, not published."
- "Nothing to save."
- "It comes down on its own after December 26."
- "After December 26 it stops showing the next time you publish."
- "It stays up until you take it down."
- "This replaces: <its words>"
- "Also update your Google profile (opens in a new tab)"
- "Done: closed Friday, December 25. That one didn't use a credit."
- "Your site already says that, so nothing changed."
- "Show Friday, December 25 as closed in your hours too?"
- "Announcement taken down, not published."
- "The announcement still says: <its words>"
- "The announcement shows at the top of every page once you publish."
- "Your site doesn't show opening hours, so the announcement at the top says it."
- "Not saved yet. Press Save to keep this, or leave again to drop it."
- "Pick a real day." and "One moment, then try again." (existing sentences in new places)

In Your changes and the review: "Announcement: <its words>", "Announcement: shows until January 4", "Closed Friday, December 25 (Christmas)", "Friday, December 25: closed (Christmas)", and under a change "Shows until December 25", "Also says so at the top of the site", "No last day"; Undo names "Days off and different hours: ..."; the place "The top of every page".

Read out only: "Tuesday is now the same as Monday.", "Closed or open", "Monday open".

Handoff guide, Business details: "Change your phone number, email or address. Press Hours to change your hours or add a day off, and Announcement for the line at the top of the site. Under Voice, say how the site should sound."

Gone from Business: "Opening hours" and its seven-day form.

## Placeholders and decisions

- No placeholders.
- **Cancel** stays in the announcement's card (a phone needs a way to drop what was typed).
- Where no page shows hours, a day off always says so at the top of the site, and the box cannot be unticked.
- A half-filled day off is never saved by leaving the screen (that could close the shop by accident): the first way out says so and stays.
- All days off share one row and one Take back in Your changes; one day is taken out with **Remove** on the Hours screen.
- A day off whose own announcement is still up says so on Remove and offers Take it down.
- The timer posts only to an address that matches Cloudflare's deploy hook pattern, only in production, and never logs it.
- Found on `main`, not changed here: making the review writes the draft twice in one request (Workers KV allows one write per key per second). This pull request's new review tests leave the strict one-write check off for that one call; the fix, with the check back on, is in the "pristine" pull request of this build.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01AZUwK2CC5U2KD1gi648JTW
