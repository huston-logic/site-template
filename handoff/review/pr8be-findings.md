# Review findings for pr8be (confirmed or unsure after a second reader tried to refute them)

## 1. [minor] (code) src/pristine/words.ts:50

**What:** The one-tap 'Use normal capitals' fix lower-cases the pronoun I (and I'm, I've) everywhere except at the start of a sentence, so the offered fix writes a grammar error. The site's voice is first person.

**Scenario:** A headline 'WHAT I DO AND HOW I HELP' is offered the fix value 'What i do and how i help'; one tap saves it.

**Suggested fix:** After recasing, capitalize a standalone 'i', including before an apostrophe, using letter lookarounds and leaving 'i.e.' alone. Add a row to the capitals table in words.test.ts.

**Second reader (confirmed):** I ran wordsWarnings('WHAT I DO AND HOW I HELP') from the worktree and the fix value is 'What i do and how i help'. sentenceCase (src/pristine/words.ts:44-52) lower-cases everything, then capitalizes only the first letter of the text and of each sentence; nothing restores a standalone I. It follows the plan's literal wording (sentence case), and the implementer's report lists it as concern 3, but the output is still a grammar error. No screen applies the fix on this branch yet, so the one tap arrives with the screens task.

## 2. [minor] (code) worker/editor/edit-mode/looks.ts:36

**What:** All 10 checks start at once, and each 5 s AbortSignal starts when fetch is called. Workers lets only 6 connections wait for response headers at a time, so queued checks spend their time limit waiting. This rests on the platform's documented limit and was not reproduced on real Cloudflare (the implementer's report lists it as unverified).

**Scenario:** 10 links where the first 6 hosts hang: links 7 to 10 are queued for about 5 s, abort, and are reported 'no-answer' although they are healthy, so the owner is told working buttons do not answer.

**Suggested fix:** Run the checks in batches of at most 6 (or a small pool), creating each signal when its request starts.

**Second reader (confirmed):** Code part traced: checkLinks (worker/editor/edit-mode/looks.ts:36) starts up to 10 checks in one Promise.all with no pool, and line 17 creates AbortSignal.timeout(5000) as each fetch is called, so a queued fetch's clock is already running. The catch on line 27 reports any abort as 'no-answer'. With Cloudflare's documented limit of 6 connections waiting for headers per invocation, 6 hanging hosts use up the time of links 7 to 10. The platform queueing comes from Cloudflare's documentation as I know it, not from this repo, and was not reproduced on real Workers. Nothing in the code prevents it; the implementer's report lists it as concern 4b. The effect is only a false warning.

## 3. [minor] (code) AGENTS.md:

**What:** The list of src/ modules the Worker may import does not name pristine/words.ts or pristine/links.ts, which the Worker now imports (drafts.ts:28, edit-mode/looks.ts:4). AGENTS.md says to update it when a rule changes.

**Scenario:** A maintainer later reads the list, treats these imports as breaking the rule, or adds a non-import-free dependency to words.ts or links.ts without knowing the Worker bundles them.

**Suggested fix:** Add both modules to the list in this pull request (planned for the docs task) and name AGENTS.md on the 'Needs your eyes' line.

**Second reader (confirmed):** AGENTS.md in the worktree has no occurrence of 'pristine', while its list of src/ modules the Worker may import names individual files. The Worker imports src/pristine/words.ts (worker/editor/edit-mode/drafts.ts:28) and src/pristine/links.ts (worker/editor/edit-mode/looks.ts:4). This is a documentation gap, not a runtime fault. The implementer deferred it to the docs task (report concern 6), but the plan's Task 5 names docs/EDITING.md and docs/EDITING-LANES.md and does not mention AGENTS.md, so it could be missed.

## 4. [minor] (security) /home/user/site-template/.claude/worktrees/agent-a76f19b61a99f819a/worker/editor/edit-mode/looks.ts:36

**What:** All (up to 10) link checks start at once, and each 5 second timer starts when its fetch is called. Cloudflare documents a limit of 6 connections per request waiting for headers and queues the rest, so a queued check can use up its time before it is sent. Read from the code and the documented limit, not observed on a live Worker.

**Scenario:** An owner changes ten outside links. Six go to sites that hang. The other four are healthy but wait behind them, and their timers run out at the same moment. The answer lists all ten as "no-answer", so the owner is told that four working links are dead.

**Suggested fix:** Run the checks through a small pool of at most 5 at a time, creating each AbortSignal.timeout only when its own request starts. The worst case is then two rounds, and the call budget does not change.

**Second reader (confirmed):** Nothing in the code prevents it. looks.ts:36 starts up to 10 checks in one Promise.all with no concurrency cap. Each one builds AbortSignal.timeout(5000) as an argument at line 17, so all timers start together, whether or not the platform has sent the request. Any abort lands in the catch at lines 27-28 and becomes "no-answer", so a check still queued behind six hanging hosts is reported dead. No pool sits in the caller either: routes.ts:149 passes ctx.fetch straight to postLooks. The tests do not cover it: looks.test.ts:103 only checks that 4 run together. The one link not provable from the repo is Cloudflare's documented limit of 6 connections waiting for headers. It was not observed live, and the implementer's concern 4(b) names the same risk. The impact is a false warning only.

## 5. [minor] (security) /home/user/site-template/.claude/worktrees/agent-a76f19b61a99f819a/src/pristine/words.ts:49

**What:** The "Use normal capitals" fix lower-cases the pronoun "I". The implementer reported this too (concern 3). The template's own voice rule is first person "I", so it will come up often. Names and acronyms are lower-cased as well, but that cannot be told from the text alone.

**Scenario:** An owner with the headline "WHAT I DO FOR YOU" taps "Use normal capitals". The offered value is "What i do for you", and one tap puts that mistake in the draft, from where it can be published.

**Suggested fix:** After lower-casing, turn a standalone "i" (also before an apostrophe, as in "i'm") back into "I", and add those cases to the words.test.ts table.

**Second reader (confirmed):** Traced through words.ts. "WHAT I DO FOR YOU" has 5 words, 13 letters and no lower-case letter, so allCapitals is true. sentenceCase (lines 44-52) lower-cases everything except placeholders and re-capitalises only the first letter of the text and of each sentence, so fix.value is "What i do for you". Nothing restores a standalone "I", and words.test.ts has no case for it. The code follows the plan's literal wording ("sentence case, the first letter of each sentence up"), so this is a gap in the rule as well as the code. The screen that applies the fix in one tap is Task 4 and is not on this branch, so for now only the offered value is wrong.
