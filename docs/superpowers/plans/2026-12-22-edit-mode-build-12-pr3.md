# Edit mode build 12, PR 3: Quick changes

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]` boxes.

**Goal:** One screen, "What do you want to do?", opened from the bar and from the owner home, that lists the common jobs
in the owner's words, shows only the jobs this site can do, and takes the owner straight to the right place.

**Architecture:** The jobs are data (`src/edit-mode/jobs.ts`, from PR 1). Each job gains where it goes (`go`). What a
site can do is worked out by one import-free module from the site's files and settings; the Worker runs it for the state
answer, the build runs it for the demo. The screen is one editor layer file with its demo twin. Going to a thing on
another page keeps the job in the tab's session storage and finishes it when that page's editor starts.

**Spec:** `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md`, sections 8.1 and 11, and the code map.

## Global constraints

- Jobs are shown in the file's order unless `src/content/quick-changes.json` (`{ "jobs": ["closed-day", ...] }`, optional,
  tier 3 in the change scope) reorders or leaves some out; an id not in the jobs file fails `npm run check:content`.
- A job is never shown when the site cannot do it. A job is never a dead end: its screen opens ready, or the hint says
  what to tap.
- The screen holds the ask line first, then at most eight jobs, then "More things you can do" (the rest). Targets 44 px;
  the list is a list of buttons; the screen fits the sheet's height rules and scrolls inside.
- No AI call: opening the screen and choosing a job are free. The ask line works as it does in `askView`.
- A production build with Edit mode off is byte for byte `main`'s. The 25-call budget holds.
- Exact owner words are in this plan and the jobs file; list them in the PR under "Needs your eyes".

## Review focus

- A job whose thing is on another page: the owner lands there with the thing in view and its screen open, also after a
  slow load, and the job is dropped (not replayed) on any later page.
- A job that points ("Tap the photo you want to change.") on a page with no photo: it goes to the first page that has one.
- A site with a fixed menu or a fixed brand; a site with no hours shown; a site with no gallery.
- `/owner/edit?job=<id>` with an unknown id, or a job this site cannot do: Edit mode opens plainly.
- The keyboard alone at 1280: the bar's button, the list, a job, and focus landing in the opened screen.

---

### Task 1: What a site can do

**Files:** Create `src/edit-mode/capabilities.ts`, `capabilities.test.ts`. Modify `src/edit-mode/jobs.ts` (+ test).

**Interfaces (produces):**
- `type SiteView = { pages: { path: string; blocks: { type: string; index: number; content?: unknown }[] }[]; business:
  unknown; notice: unknown; settings: { fixedMenu: boolean; fixedBrand: boolean; uploads: boolean; reviews: boolean;
  booking: boolean; giftCards: boolean; catalog: boolean; blog: boolean } }`.
- `capabilities(view: SiteView): { can: Record<Need, boolean>; where: Partial<Record<Need, { page: string; block:
  number }>> }`. Rules: `hours` and `contact` are always true (the Business facts exist on every site); `gallery`,
  `services` (a highlights or price-list block), `team`, `faq`, `events`, `video`, `priceList`, `offer`, `hiring`,
  `beforeAfter`, `reviews` (a testimonials block and the reviews switch) need a live page with that block, and `where`
  is the first such page and block; `photo`, `price`, `button` need at least one such thing on a live page (`where` is
  the first); `menu` is false with a fixed menu; `brand` false with a fixed brand; `pdf` needs a button or link to
  `/files/`; `social`, `pages`, `announcement` are true; `booking`, `giftCards`, `catalog`, `blog`, `uploads` follow
  the settings.
- `Job` gains `go: Go`, `type Go = { screen: "closure" | "hours" | "announcement" | "business" | "post" | "new-page" |
  "style" | "search-text" | "menu"; focus?: string } | { add: Need } | { point: "words" | "photo" | "price" | "button" |
  "section" } | { ask: string }`. Until its screen exists (PRs 4 to 6), a job names the nearest one there is: `closure`
  and `hours` open Business at the hours, `announcement` and jobs 29 and 31 are `{ ask }` with the words filled in
  ("Put an announcement at the top that says "); each later PR changes its jobs' `go`.
- `jobsFor(jobs: readonly Job[], caps, order?: readonly string[]): Job[]`.

- [ ] Tests first: the template's own pages (no gallery, no photo) hide the gallery and photo jobs; the sample site
  shows them; a fixed menu hides the menu job; an order file reorders and hides; `where` is the first page in menu order.
- [ ] Implement. Commit.

### Task 2: The Worker and the demo

**Files:** Modify `worker/editor/edit-mode/drafts.ts` (the state answer gains `jobs: { id; words; go; where? }[]`, built
from the snapshot it already reads and the editor's settings; cached with the rest), `worker/config.ts`,
`scripts/check-content.mjs` (the optional order file), `scripts/change-scope-rules.mjs` (tier 3), `scripts/finish-build.mjs`
(`site.json` and the sample's own `site` gain `jobs`), `src/edit-mode/try-it-site.ts`, `worker/editor/owner-page.ts`
and `owner-routes.ts` (a card "What do you want to do?" above the tiles with the first six jobs as links
`/owner/edit?job=<id>` and "More" to `/owner/edit?job=list`; `/owner/edit?job=` is passed on to the editor page as
`sessionStorage["hl-edit-job"]`; ids are checked against the jobs file), `worker/editor/call-budget-routes.ts`, tests.

- [ ] Tests first (Worker tests on the rig): the state lists only doable jobs in order; the owner home shows the card
  with real links and no job the site cannot do; an unknown `?job=` is dropped; the budget scenario for `state` still
  passes. Then implement. Commit.

### Task 3: The screen

**Files:** Create `worker/editor/edit-mode/layers/quick.ts` (spliced at `/*HL_QUICK*/`),
`worker/editor/edit-mode/try-it/layers/quick.ts`, `tests/a11y/edit-mode-quick.spec.ts`, `try-it-quick.spec.ts`. Modify
`script.ts` (the marker; the bar's **Quick changes** button, first in the bar whether or not there are changes; `begin`
picks up `hl-edit-job`), `routes.ts`, `try-it/editor-js.ts`, `tests/a11y/taps/scripts.ts` and `ceilings.ts`.

**Behaviour and words:** the bar button "Quick changes" opens the sheet titled "What do you want to do?". First the
ask line with the placeholder "Say it in a sentence…" and the microphone (not focused on touch). Then the jobs as
buttons, each the job's words. Then, when there are more than eight, a button "More things you can do" that shows the
rest in the same screen. Choosing a job: a `screen` opens that screen (with `focus` on its field); an `add` goes to
`where.page` when it is another page (keeping the job in `hl-edit-job`), scrolls the thing into view and opens its Add
(until PR 5 gives lists an Add on the page: the New screen's row for that list); a `point` closes the sheet, puts the
hint's ring on every thing of that kind in view and one line above the bar ("Tap the photo you want to change.", "Tap
the words you want to change.", "Tap the price you want to change.", "Tap the button you want to change.", "Tap the
part of the page you want to hide."), going first to `where.page` when this page has none; an `ask` opens the ask
screen with the words in the box. The line and the rings go at the next tap. Back from an opened screen returns to
Quick changes. More (PR 2) gains "Quick changes" as its first row.

- [ ] Specs first (owner rig and demo; phone, and 1280 by keyboard): the button is in the bar; only doable jobs show;
  each kind of `go` lands right, including across pages; `?job=` from the owner home opens the job's screen; the
  pointing line and rings; axe clean. Then implement. Commit.

### Task 4: The jobs' numbers, the docs, the pull request

- [ ] Job scripts for the jobs whose shortest way is now Quick changes (19, 23, 24, 25, 32, 33): lower their ceilings;
  `npm run report:taps`; the numbers go in the spec.
- [ ] First-time owners on jobs 19, 24, 25 and 33 and on "I don't know where to tap" tasks ("Change the picture of the
  bread"); fix what they trip on.
- [ ] Docs: `docs/EDITING.md` (a new part "Quick changes": the list, the order file, how a job is added, the owner
  home's card), `docs/EDITING-LANES.md`, AGENTS.md (the jobs file and the order file in "Edit mode").
- [ ] `npm run check`, the whole a11y suite, the production-build proof, one review pass and a design critique at 390
  and 1440, then the PR ("Needs your eyes": every job's words and the screen's words; `Owner note:` "A Quick changes
  list takes you straight to the things owners change most."), auto-merge, the required checks.
