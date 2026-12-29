# Website process

How sites are built from this template: the one home for the build rules. Each rule says what, why, who decided and
what enforces it. `npm run check:process` fails if a rule has no "Why" or this file loses "Where facts live".

## Where facts live

- This repo, `huston-logic/site-template`, owns the website build rules (this file, `docs/PROCESS.md`), its status (`docs/STATUS.md`) and the handbook (`docs/pipeline/`, the technical reference).
- Blocks and what a client can change: `docs/BLOCKS.md` (generated from the block registry) and `docs/EDITING-LANES.md`.
- Client site repos follow these rules. Change them here first, then port them to the client repos.
- Business facts (offers, prices, priorities, clients, feature order) live in the Google Doc "00 Huston Logic: Source of Truth" and the "09 Feature Requests" doc. Find them there and do not copy them into this repo. No links to them are recorded here, so the docs are named only.

## Rules

### 1. Design first

- **What:** The home page and one inner page are mocked up and approved by link in the planning chat before any build starts. A build starts only when `incoming/` holds the approved design reference and the copy deck.
- **Why:** Feedback comes in minutes, not hours.
- **Decided:** Grant, 2026-11-24
- **Enforced by:** Convention (no automatic check): a build plan's first step is to check that `incoming/` holds both files (and the search brief, rule 19).

### 2. A new site is one sprint

- **What:** One branch, one PR. Tasks are commits.
- **Why:** The first client build (Nov 23 to 24) ran 12 tasks as 12 PRs in sequence and spent hours waiting on CI.
- **Decided:** Grant, 2026-11-24
- **Enforced by:** CLAUDE.md, "Autonomous runs" (convention).

### 3. Live preview while building

- **What:** Start `npm run dev` at the start of a build and leave it running (http://localhost:4821). Push after each page so the Cloudflare preview updates. Cloudflare Workers Builds is connected before the build starts (an owner step).
- **Why:** Grant can see pages while they are built, instead of after about 15 hours.
- **Decided:** Grant, 2026-11-24
- **Enforced by:** Convention (no automatic check). The Workers Builds connection is on the client onboarding checklist (`docs/pipeline/client-onboarding-checklist.md`).

### 4. Fast check on every commit, full check before the PR

- **What:** `npm run check:fast` (everything in `check` except the production build) runs on every commit. `npm run check` (the fast check plus the build) runs once before the PR opens.
- **Why:** The pre-commit hook ran the full check, including the production build, on every commit.
- **Decided:** Grant, 2026-11-24
- **Enforced by:** The pre-commit hook (today it runs the full check; the owner batch installs the `check:fast` version), the pre-push hook in the same batch (full `npm run check` before `git push` and `gh pr create`), and `check:process` rule 7, which the batch switches on.

### 5. One review at the end, not one per task

- **What:** The review agents (review-code, review-a11y and review-security) run once each on the whole branch. Then a design critique runs from screenshots at 1440 and 390 pixels wide (the design:design-critique skill if it is installed, otherwise human-touch-design in audit mode). Fix what they find before the PR opens.
- **Why:** Each of the 12 PRs in the first client build was reviewed about three times.
- **Decided:** Grant, 2026-11-24
- **Enforced by:** CLAUDE.md, "Autonomous runs" (convention).

### 6. One feedback round

- **What:** Grant gives feedback once, from the preview link. Every fix is batched into one PR.
- **Why:** One round of fixes costs one CI wait, not one per fix.
- **Decided:** Grant, 2026-11-24
- **Enforced by:** Convention (no automatic check).

### 7. After launch, every change is its own PR

- **What:** From launch on, each change is its own PR with all required checks. Client change requests use `change/` branches with the scope check (`docs/CHANGE-SCOPE.md`).
- **Why:** After launch, every merge deploys to the live site.
- **Decided:** Grant, 2026-11-24
- **Enforced by:** The "Protect main" ruleset's required checks and `npm run check:scope`.

### 8. Model routing

- **What:** Process and tooling runs: Opus plans and does one final review, a Sonnet subagent implements, and a Haiku subagent reads, searches, summarizes and writes docs. Site builds: one Sonnet session builds the whole site inline (superpowers:executing-plans), with no implementer or reviewer per task. Haiku is used for reading and docs. Each subagent gets only the files it needs. Every agent file sets its own `model:`.
- **Why:** The expensive model goes where judgment matters. Reading and docs do not need it.
- **Decided:** Grant, 2026-11-24
- **Enforced by:** `npm run check:process` (every `.claude/agents/*.md` has `model:`); CLAUDE.md.

### 9. Context caps

- **What:** `docs/STATUS.md` shows only the current state, Needs Grant, For the master and the last run, and is at most 150 lines. Older history moves to `docs/history/STATUS-history.md` unchanged. Plans are at most 150 lines. Agents read `docs/pipeline/` only for a task about hooks, CI or deploy.
- **Why:** Long files cost tokens on every run and bury the current state.
- **Decided:** Grant, 2026-11-24
- **Enforced by:** `npm run check:process` (STATUS.md and newest plan line caps). The `docs/pipeline/` rule is written into CLAUDE.md and the `scout` and `docs-writer` agent files (owner batch); no automatic check.

### 10. "For the master" holds decisions only

- **What:** The "For the master" section of STATUS.md holds only changes to scope, product or a business decision: one plain line each, no PR numbers, at most 12 lines.
- **Why:** The master doc copies these lines. PR numbers and build detail mean nothing there.
- **Decided:** Grant, 2026-11-24
- **Enforced by:** `npm run check:process`.

### 11. Every run ends with a timing table

- **What:** The last-run section of STATUS.md ends with a table: wall-clock time, number of commits, time in checks, and time waiting on CI.
- **Why:** Without numbers, nobody can tell whether a process change made runs faster.
- **Decided:** Grant, 2026-11-24
- **Enforced by:** CLAUDE.md, "Autonomous runs" (convention).

### 12. Lighthouse runs 3 times per page

- **What:** `lighthouserc.cjs` sets `numberOfRuns: 3` (it was 5). Every threshold and assertion is unchanged and still uses the median.
- **Why:** Two fewer runs per page cut CI time. The median of 3 still smooths out one bad run.
- **Decided:** Grant, 2026-11-24
- **Enforced by:** `lighthouserc.cjs`; the required `lighthouse` check.

### 13. Hosting

- **What:** Huston Logic hosts every client site in its own Cloudflare account, from a repo in the `huston-logic` GitHub org. The client's domain registration and mailboxes stay in the client's name, and their data stays theirs: the client keeps only the registrar and email logins. The domain's nameservers point at a zone in Huston Logic's Cloudflare account; Resend, Turnstile and uptime monitoring are Huston Logic's accounts too. On request Huston Logic offboards the client: code and hosting move to the client's own GitHub and Cloudflare, and Huston Logic's liability ends at handover. The steps are in `docs/OFFBOARDING.md` (not yet rehearsed). At handoff the owner gets a site guide built from the site's own settings (`npm run handoff:guide`, `docs/EDITING.md` "The handoff guide"; it is marked DRAFT until its facts in `src/content/handoff.json` are filled in). The hosting fee is a business fact and lives in the master doc, not here.
- **Why:** Owners want it handled for them. Hosting costs Huston Logic about $25 a month in total (Cloudflare Workers Paid $5, Resend Pro $20) whatever the number of clients. One Cloudflare account also fits Cloudflare's rule that a GitHub account points to only one Cloudflare account.
- **Decided:** Grant, 2026-11-24
- **Enforced by:** `docs/LAUNCH-CHECKLIST.md` section A and `docs/pipeline/client-onboarding-checklist.md` (convention, no automatic check).

### 14. Every site has its own rate-limit ids

- **What:** Each site sets its own rate-limit namespace ids: the contact pair (`contact.rateLimitIds` in `site.config.ts`), plus one for the site editor (`editor.rateLimitId`), taken from the register in `docs/HOSTING.md`. New sites start at 2001. The register is updated in the same PR that gives a site its ids.
- **Why:** Rate-limit bindings with the same `namespace_id` in one Cloudflare account share their counters, even across Workers (Cloudflare docs, "Rate Limiting" binding). Two sites on the same ids would count each other's visitors.
- **Decided:** Grant, 2026-11-24
- **Enforced by:** `npm run check:config` fails if the ids are missing or not numbers, if the two ids match, or if a configured site (a real `domain.workerName`) still uses the template's 1001 or 1002. The register itself is convention.

### 15. Form contacts go to the client's own tool

- **What:** A form contact goes into the client's Pipeline app copy if they use it (`contact.destination: "pipeline"`), otherwise into another tool they name, and into a Google Sheet (`"sheet"`, the default) only as the fallback. The notification email always goes to the client's inbox and says whether the app or the Sheet saved the contact. The visitor sees success only if the contact reached the client somewhere: the app, the Sheet or the notification email. "Another tool the client names" is not built. Its one place in the code is `saveSubmission` in `worker/contact.ts`, marked "THIRD DESTINATION GOES HERE": add the destination name to `site.config.ts`, `scripts/config-rules.mjs` (secret names) and that function, with tests.
- **Why:** The owner works from their Pipeline app, so a contact should land where they already look. The Sheet stays as the fallback because it needs no other product.
- **Decided:** Grant, 2026-11-24
- **Enforced by:** `npm run check:config` (the destination, its URL and its secret names), the Worker tests (`npm run test:worker`), and `wrangler.jsonc`'s `secrets.required`, which follows the destination.

### 16. A new block passes the block gate

- **What:** A block joins the library (or a site's own `src/site-blocks/`) only with: its registry entry (the definition: description, fields with their limits, variants, placement and motion); an example that passes the content check; a place in the showcase (`/blocks`, added automatically from the registry); passing `npm run check:design` (tokens and motion) and `npm run check:content`; and a design critique from screenshots of the showcase at 1440 and 390 pixels wide. A section whose design changes passes the same gate again.
- **Why:** A client builds pages from these blocks by chatting, and nobody reviews each client page. So every block must look designed on its own, at both widths, with any content inside its limits.
- **Decided:** Grant, 2026-11-25
- **Enforced by:** `npm run check:content` (registry, example, catalog), `npm run check:design` (tokens and motion), the `a11y` and `lighthouse` jobs (they cover the showcase), and the design critique (convention, no automatic check).

### 17. The Lighthouse test server compresses like Cloudflare

- **What:** `scripts/preview.mjs`, the server the `lighthouse` and `a11y` jobs audit, gzips html, css, js, json, txt, xml and svg files when the browser accepts gzip, as Cloudflare does on the live site. Images and fonts are sent as they are. Every Lighthouse threshold and assertion is unchanged.
- **Why:** Uncompressed, a page led by a photo on a phone's first screen (a blog post with a lead photo, or a photo section right under a short hero) scored 77 to 79 and failed the required check although the live site is fast; with gzip it scored 90 and every other page 100 (`docs/proposals/lighthouse-compression.md`). The check should measure the site visitors get, not a slower test server. Gzip is a conservative stand-in for Cloudflare's brotli.
- **Decided:** Grant, 2026-11-25
- **Enforced by:** `scripts/preview.test.mjs` (text files come back gzipped when asked and plain when not; images and fonts never re-compressed); the required `lighthouse` check.

### 18. A run is finished only when its PRs are green on GitHub

- **What:** A run (or a task in it) is finished only when every required GitHub check on each of its PRs is green: `check`, `a11y`, `lighthouse`, `dependency-review` and the CodeQL code scanning rule. A passing `npm run check` on this Mac is not enough. The run's summary names each PR and the state of its required checks.
- **Why:** `npm run check` does not run the accessibility suite or Lighthouse, and CI runs on a slower machine than this Mac. In December 2026, on a site built from this template, `lighthouse` failed on `main` for two pages sitting just under the bar, and `a11y` failed on a PR whose suite had outgrown its 5 minute cap, while `npm run check` passed locally for both.
- **Decided:** Grant, 2026-12-02
- **Enforced by:** The "Protect main" ruleset's required checks (a PR cannot merge until they pass); the run's summary (convention).

### 19. The search brief gates every site build

- **What:** A site build starts only when `incoming/` holds the search brief as well as the design reference and copy deck from rule 1. The search brief has each page's main search phrase, the customer questions to answer, the business facts sheet, and the "During the build" rows (B1 to B10) from the Drive doc "10 Huston Logic: SEO and AI SEO Process". If it is missing, stop and say so; do not write one yourself. The PR description lists every row with its result.
- **Why:** Claude runs the SEO checklist at every checkpoint (master doc, Decisions, 2026-11-27), and Claude Code cannot read Drive.
- **Decided:** Grant, 2026-11-27
- **Enforced by:** Convention (no automatic check): the build plan's first step checks that `incoming/` holds all three files.

### 20. Every PR description carries an Owner note

- **What:** Every pull request description has a line `Owner note: <one plain sentence>` saying what the site owner would see or understand changed ("Your menu now has a Services link."). It is one line, plain words, no markdown, links or code, under 160 characters. A PR that changes nothing the owner would notice (docs, tooling, tests, upkeep) says `Owner note: none`. The pull request template (`.github/pull_request_template.md`) has the line.
- **Why:** The monthly note lists what Huston Logic did for the owner (`plainWords` in `scripts/owner-note/sources.mjs`). Without the line it falls back to the PR title, which reads as developer shorthand and can mislead.
- **Decided:** Grant, 2026-12-14
- **Enforced by:** The pull request template (the line is there to fill in); `scripts/owner-note/sources.mjs` trims the line, drops markdown and treats `none` as upkeep (tests in `scripts/owner-note-sources.test.mjs`); otherwise convention.

### 21. An owner's change never fails a check

- **What:** Whatever an owner taps in Edit mode, the editor either says no at once or publishes something every required check passes. Three things keep it so. (a) No test of the code depends on what the site says today: it brings its own content (`worker/editor/fixtures/`, a literal). (b) The browser specs are in two groups (`tests/a11y/groups.ts`): site specs scan whatever pages there are, and every other spec runs, on a client site, on a snapshot of the content (`tests/site-snapshot/`). A developer who changes content, or ports, runs `npm run snapshot:site` and commits it; while the editor is off, `npm run check:snapshot` (part of `check:fast`, and on GitHub inside `test:worker`, so in the required `check`) fails until they have. (c) The busy owner (`npm run check:busy`) plays two owners' sessions through the editor and runs the real checks on the two sites they leave. On a branch that starts with `change/` its slow stages do not run: that prefix is for content, and it is safe because the ordinary required checks and the busy owner's quick stage still run there, on the very content being published. A new way to change something goes on the list `src/edit-mode/abilities.ts` with the recipe the busy owner proves it by, or the reason it has none. When the busy owner breaks a check, the fault is in the code: fix the cause, never the check and never the recipe.
- **Why:** On 26 December 2026 an owner put up an announcement and one closed day, and it never went live: one unit test wanted the site's announcement empty, and the browser specs opened the site's own Home. Nobody had written anything wrong.
- **Decided:** Grant, 2026-12-27
- **Enforced by:** The required `check` job (`src/content/no-content-pins.test.ts`, `worker/editor/tap-keys.test.ts`, `scripts/owner-edits.test.mjs` and `worker/editor/busy-owner.test.ts`, whose slow stage runs there on every pull request but a `change/` one), the page scans of both copies, in the same job where the `a11y` job has three shards or fewer, else one copy in each of its first two (`scripts/test-a11y.mjs`), and the required `lighthouse` job (`scripts/test-lighthouse.mjs`).

## What still stops for Grant

- Adding or upgrading a dependency. (In an autonomous run this item is replaced; see "Autonomous runs" in CLAUDE.md.)
- Changing required checks, `lighthouserc` thresholds or CI behavior.
- Anything involving credentials, secrets, accounts, DNS, email sending or payments. (Also listed as: secrets or credentials, DNS, accounts or money, sending real email.)
- Deleting user data.
- A change to the meaning of copy.
- Lowering any threshold or required check.
- Any owner-only path: `.claude/hooks`, `.claude/agents`, `.claude/skills`, `.claude/settings*.json`, `.github/workflows`. For these, write `<file>.proposed` to the scratchpad and list it for hand-copying.

This list is CLAUDE.md's; if the two differ, CLAUDE.md wins.

## Timings

Measured on Grant's Mac, `.next` deleted first so the build starts cold.

### Before (2026-11-24)

| Step | Time |
|---|---|
| `check:config` | 0.2 s |
| `lint` | 3.4 s |
| `typecheck` | 2.1 s |
| `test:worker` | 0.4 s |
| `test:scripts` | 5.0 s |
| `build` | 4.6 s |
| `npm run check` as one command | 12.8 s |

### After (2026-11-24)

| Step | Time |
|---|---|
| `check:config` | 0.2 s |
| `check:process` (new) | 0.1 s |
| `lint` | 2.0 s |
| `typecheck` | 1.6 s |
| `test:worker` | 0.3 s |
| `test:scripts` | 4.2 s |
| `build` | 4.3 s |
| `npm run check:fast` as one command | 8.0 s |
| `npm run check` as one command | 12.3 s |

Single runs vary by a few seconds (one `npm run check` on the same day took 19.5 s). The template's build is small, so
`check:fast` saves only about 4 seconds here; on a client site the build is the step that grows, and it now runs once
before the PR instead of on every commit. CI time is separate: Lighthouse now does 3 runs per page instead of 5.
