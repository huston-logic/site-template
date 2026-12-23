# Edit mode build 12, PR 9: prove it, and write it down

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]` boxes.

**Goal:** Show, with simulated first-time owners, that every tier 1 and tier 2 job is done by all three personas with
no wrong tap; fix what trips them; then one design critique, one accessibility review, and the run's record in
`docs/STATUS.md`.

**Architecture:** No new product code is planned here. The round runs on `main` once PRs 2 to 8 have merged, on the
sample page, through the owner rig (`npm run sim:owner`, docs/EDITING.md "The first-time-owner rig"). A trip becomes a
small fix on this branch with a test. The main session judges each session from `out-sim/<name>/log.jsonl`, the
screenshots and `draft.json`, never from the simulated owner's own verdict.

**Spec:** `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md`, sections 10, 11 and 9.

## Global constraints

- A simulated owner is a fresh agent on Sonnet (a second look at a disputed session may use Opus). It gets one
  sentence, a persona and screenshots at 390 by 844. No docs, no code, no hints, no tool but the rig's commands.
- A **wrong tap** is one that had to be undone, closed or backed out of, or that opened something the job did not
  need. A tap on the page that selects the right thing is not wrong. Count from the log, not from the agent's count.
- **Done** means the draft holds the change the sentence asked for, in the right place, and nothing else. "Done as
  words somewhere else" (job 1 in the baseline) is not done.
- A fix never adds an instruction screen, a tour or a tooltip that must be read. It changes where a thing is, what it
  is called or what a tap does. A fix that changes an owner word lists it for "Needs your eyes".
- Never weaken a test, a ceiling, a threshold or an axe rule. A ceiling moves down only.
- Everything in CLAUDE.md holds: one PR, all required checks green, auto-merge queued, an `Owner note:`, STATUS caps.

## Review focus

- A session that ends "done" but whose draft is empty, or holds the change twice, or holds a second unasked change.
- A persona that succeeds only by typing the whole task into the ask line: counted as done for tier 1 (one sentence in
  Ask is within budget) and recorded as "by sentence"; for tiers 2 and 3 it is recorded, and the tap way is run again.
- Jobs the sample page cannot do (29 booking days, 30 catalog piece, 31 gift card amounts): recorded as "not on the
  sample page", never as passed. Say so in the table.
- A fix for one persona that slows another: after any fix, all three run that job again, not only the one that tripped.
- The rig itself: a swipe that scrolls the page behind a sheet, a photo picker that cannot be answered, a session that
  times out. These are rig faults, not owner trips; fix the rig or the prompt and run the session again.

---

### Task 1: The whole homework, three owners

**Files:** none in the repo. Results in `out-sim/` (git-ignored) and the scratchpad.

**The session prompt** (keep the wording between rounds so numbers compare):

- Role: the owner of Example Bakery, on a phone, who has never seen the editor and has read nothing.
- Personas. *Hurried:* two minutes between customers, skims, taps the first thing that looks right, ignores small
  print. *Cautious:* afraid of breaking the site, reads every word, avoids anything that might delete or go live.
  *Not technical:* uses a phone for calls, photos, texts and Facebook; does not know the words section, block, link,
  upload, URL, draft, publish, menu or page title; guesses when a screen uses them.
- Rules: before every command one line in character (what I see, what I want, where I tap, what I expect; start with
  "HESITATION:" when unsure); look at the new screenshot after every command; open no file but the screenshots; finish
  when you believe the change is saved; give up after about 12 actions without progress; call end once.
- Result fields: outcome, believes saved, taps, each regretted tap and why, each hesitation, what was confusing.

**The sentences** (one per job, in an owner's words, no editor words; reuse the eight from the baseline round for jobs
1, 2, 4, 5, 7, 11, 13, 17 word for word): write the other 25 before the round and keep them in the PR description.
Examples: 3 "Tell people we're closing early on Christmas Eve, at 2." 6 "The sourdough is $9 now." 8 "Put up the
photos from Saturday's market." 12 "Ten percent off all cakes until the end of the month." 14 "Write a short post:
we now bake gluten-free on Fridays." 22 "Take the holiday orders part off the site for now."

- [ ] Build `main`, start the rig on its own port, run 33 jobs by 3 personas (99 sessions, at most 8 at a time).
- [ ] Judge every session from its log and draft. Table: job, tier, budget, done (of 3), taps and wrong taps per
  persona, where they tripped. Save it as data (`sim/final-round-1.json` in the scratchpad).
- [ ] List the trips by cause (one cause usually trips several jobs), worst first.

### Task 2: Fix the trips, run again

**Files:** whatever the cause names (an editor layer under `worker/editor/edit-mode/layers/`, its demo layer,
`src/edit-mode/owner-words.ts`, a job script and its ceiling), each with a test that fails before the fix.

- [ ] One implementer per cause, test first, in a worktree; `npm run check:fast` per commit.
- [ ] After each fix all three personas run every job that cause touched. Repeat until every tier 1 and tier 2 job is
  done by all three with no wrong tap. At most three rounds per cause: a cause still open after three is written up
  with what was tried, queued in STATUS, and the job's row says so. It is not hidden.
- [ ] Tier 3: fix what is cheap; record the rest with its numbers.
- [ ] `npm run report:taps`: every doable job within its budget, or its ceiling's written reason still true. Lower
  every ceiling that can go down.

### Task 3: One design critique and one accessibility review of the whole build

- [ ] Screenshots at 390 by 844 and 1440 by 900 of: the first visit (hint), a tap on words, on a photo, on a button,
  on a price, on the hours, on the announcement; Quick changes; each list's Add; the post screen; the Looks good
  screen with and without warnings; the calm publish; the owner home with a question card. Light and the dark fixture.
- [ ] Design critique from the screenshots against docs/STYLE-GUIDE.md and the human-touch-design list (PROCESS rule
  5): hierarchy, one clear next action per screen, nothing cut off, consistent words, tap targets. Fix what it finds.
- [ ] Accessibility review of the whole build (the `review-a11y` agent on the changed files, plus by hand in a
  browser): every flow by keyboard alone at 1280; focus goes into a sheet and back to the thing tapped; every control
  has a name a screen reader says; 44 px targets; reduced motion; 200% text; the axe run clean on every new screen.
- [ ] `review-code` and `review-security` once on this branch's own changes.

### Task 4: The record

**Files:** Modify `docs/STATUS.md` (under 150 lines; move older history, unchanged, to
`docs/history/STATUS-history.md`), `docs/EDITING.md` only where a fix changed what it says.

- [ ] **Current state:** what build 12 put on `main`, PR by PR, and what is off by default (reviews, timed rebuild,
  big builds).
- [ ] **Needs Grant**, in order: the deploy hook and `REBUILD_HOOK_URL` per site, then `timed.rebuild: true`; the
  reviews switch; the calls in the design's section 13; real-AI checks for Shorten, Describe and Tidy; the owner
  page's plain-form fix (found in this run, already merged) to confirm on a live site.
- [ ] **The iPhone walk** (under ten minutes, in order, what only a real phone can prove): the keyboard and the typing
  card; the photo picker and camera; the microphone; a swipe on a sheet; the date and time boxes; Safari's toolbar over
  the bar; a publish on a real site and the time the page takes to change.
- [ ] **Results table:** per job: budget, taps before (design 11), taps now, done by 3 before and now, wrong taps
  before and now. Then the six faults of 21 December, each with what happens now.
- [ ] **For the master:** at most 12 plain lines, no PR numbers. **Last run:** the PRs, then the timing table
  (wall-clock from 07:39 UTC on 22 December, commits, time in checks, time waiting on CI), from `date -u` and GitHub.
- [ ] **To port** to hustonlogic.com and the client sites, as the last part of the PR description and the final
  summary: the files and settings each site needs, in order, and what each site must decide.
- [ ] `npm run check`, the browser suite, the production-build comparison with the PR's base; open the PR with "Needs
  your eyes" (STATUS, any owner word a fix changed) and an `Owner note:`; queue auto-merge; watch the checks to green.
