# Edit mode build 12, PR 8: pristine by construction

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]` boxes.

**Goal:** Close every way an owner's content can make a page look worse: words are tidied and measured, links are
checked, and a "Looks good" pass runs before Publish. Warnings never block. Publish is calm.

**Architecture:** Each rule has one home: import-free modules under `src/pristine/` (shared by the Worker, the editor
and the demo), one Worker route for outside links, and one editor layer for the measure pass and the Looks good screen.
The measure pass writes the page's own HTML into frames the editor makes (`srcdoc`); it never puts a site page in a
frame, because the site's headers forbid that and stay as they are.

**Spec:** `docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md`, section 8.3 (and 5.2, 9), and the code map.

## Global constraints

- Warnings never block: **Publish anyway** is always there. The only blocks are the existing ones (contrast, a page
  that would break, security, a required line left empty).
- A fix is one tap and is a normal draft change (one Undo step). No fix calls AI unless its button says so ("uses 1
  ask").
- The security headers are not changed (`frame-ancestors 'none'`, `X-Frame-Options: DENY`, the CSP). The frames hold no
  script and make no request except the site's own style sheets, fonts and images.
- The link check: https only, public names only (no IP address, no `localhost`, no port), one request per address with a
  5 second wait, at most 10 addresses per pass, redirects not followed past 3, inside the 25-call budget, nothing about
  the address or its answer in the log but a fixed event and the status number.
- Every rule is listed in `docs/EDITING.md` with what it does and where its code lives. Each has a test.
- A production build with Edit mode off is unchanged. Exact owner words are in this plan.

## Review focus

- A headline of one very long word; a button label that wraps to two lines at 390 px but not at 1440.
- Words typed in ALL CAPS on purpose (a short "SALE"): no warning under 8 letters or for a single word.
- A link that answers slowly, answers 403 to robots, redirects to a login, or is a `mailto:` or `tel:` (not checked).
- A page with 40 changed things: the measure pass finishes in a few seconds and shows at most 8 warnings, worst first.
- A browser where the frames cannot be made: the pass measures at the width the owner is on and says so; it never fails
  a publish.

---

### Task 1: Words

**Files:** Create `src/pristine/words.ts`, `words.test.ts`. Modify `worker/editor/edit-mode/drafts.ts` (the draft route
tidies text on the way in), `worker/editor/edit-mode/script.ts` and `try-it/script.ts` (the card shows the tidied words
after Done), `scripts/brand-judge.mjs`.

**Interfaces (produces):** `tidyWords(text: string): string` (line breaks and tabs to one space, runs of spaces to one,
spaces at the ends off, straight after an opening bracket and before a closing one off; never touches `**` marks);
`wordsWarnings(text: string, word: string): { id: "caps" | "placeholder"; line: string; fix?: { label: string; value:
string } }[]`: "This is all capitals. It reads as shouting." with **Use normal capitals** (sentence case, the first
letter of each sentence up) for text of two words or more and 8 letters or more that has no lower-case letter; "This
still says [[Hero headline]]." for a `[[...]]` left in.

- [ ] Tests first (a table of at least 30 inputs), then implement. Commit.

### Task 2: Fit

**Files:** Create `src/pristine/fit.ts`, `fit.test.ts`, `worker/editor/edit-mode/layers/looks.ts` (spliced at
`/*HL_LOOKS*/`), `worker/editor/edit-mode/try-it/layers/looks.ts`, `tests/a11y/edit-mode-looks-good.spec.ts`,
`try-it-looks-good.spec.ts`.

**Interfaces (produces):** `LINES: Record<string, { phone: number; wide: number }>` (Headline 4 and 3; Small heading 2
and 1; Button 2 and 1; Name, Role, Price, Date, Title 2 and 2; others unlimited); `fitWarning(word: string, at: "phone"
| "wide", m: { lines: number; overflow: boolean }): string | null`: "This headline runs to 5 lines on a phone. Shorter
reads better." / "... on a wide screen." / "This button's words don't fit on a phone." (overflow).

**The measure pass** (in the layer): `measure(pages: { path: string; changed: string[] }[]): Promise<Finding[]>`. For
each page: take its HTML (the document itself, or `fetch` for another page), drop every `<script>`, keep the style
sheet links, set the draft's words into the marked elements, write it to a hidden `iframe` with `srcdoc` and
`sandbox="allow-same-origin"`, 390 then 1440 px wide; wait for fonts (`document.fonts.ready`, 3 seconds at most);
for each changed element read `scrollWidth > clientWidth` and its line count (height over line height). At most 5
pages and 60 elements; 8 seconds in all. A first step proves this under the site's real headers on the preview
server; if a frame comes up empty, measure in the page at the owner's own width and add "Measured at this screen's
width only." to the screen.

- [ ] Tests first: `fit.test.ts`; a spec that makes a 90-letter headline and expects the phone warning with its fix
  buttons, and none for a short one; a spec that the frames make no request to `/owner/` or outside the site and run no
  script. Then implement. Commit.

### Task 3: Links, phone numbers and emails

**Files:** Create `src/pristine/links.ts`, `links.test.ts`, `worker/editor/edit-mode/looks.ts`, `worker/editor/looks.test.ts`.
Modify `worker/editor/edit-mode/routes.ts` (`POST /owner/edit/looks { links: string[] }` answers `{ ok: true, dead: {
href: string; why: "gone" | "no-answer" }[] }`), `worker/editor/call-budget-routes.ts`, `src/settings/business-facts.ts`.

**Interfaces (produces):** `checkable(href: string): boolean` (the rules in the constraints); `looksLikePhone(text):
boolean` (7 to 15 digits after dropping spaces, dashes, dots, brackets and a leading +); `looksLikeEmail(text):
boolean`. The Worker answers `gone` for 404 and 410, `no-answer` for a network failure or a wait past 5 seconds;
anything else (200s, 300s, 401, 403, 405, 429, 500s) is taken as answering. HEAD first, GET on 405.

**Words:** "This button's address doesn't answer: example.com/menu" with **Fix the link**; at save of a phone number
"That doesn't look like a phone number. Save it anyway?" with **Save it** and **Fix it**. The demo checks only links
to the site's own pages and says "On your own site, outside links are checked too."

- [ ] Tests first (the Worker's with a mocked `fetch`: each status, a slow answer, 11 links, an IP address, a port),
  then implement. Commit.

### Task 4: Looks good, and a calm publish

**Files:** Modify the two `layers/looks.ts`, `script.ts` (`reviewDraft`, `openReview`, `publish`, `celebrate`, the
bar's publishing line), `try-it/script.ts`, specs.

**Behaviour and words:** **Publish** runs the pass under one line, "Checking how it looks…" (it can be skipped:
**Skip the check**). All quiet: straight to the review with a small "Looks good." Otherwise the screen "Before you
publish": each warning one line with the thing's word and its own words cut to 40 letters, **Show me** (scrolls to it)
and its one-tap fix where there is one (**Use normal capitals**, **Shorten it for me** (uses 1 ask), **Fix the link**,
**Change the description**); at most 8, worst first (does not fit, dead link, still a placeholder, capitals, old
description); then **Publish anyway** and **Keep editing**. The review itself: "Ready to publish" as its title, the
rows in plain words (the old and new words fold under "See the old and new words"), one button **Publish**, and
"It takes about five minutes. You can close this." After it the bar says "Going live. About five minutes. You can
close this." and, when live, the small celebration with "It's live." The demo shows the same screens and says "This is
a demo. On your own site, this is where you publish."

- [ ] Specs first (owner rig and demo; phone, and 1280 by keyboard): quiet and not quiet; each fix is one tap and one
  Undo step; Publish anyway publishes; a hard stop (an empty required line) still blocks with its own sentence; the
  publishing line and the celebration; axe clean. Then implement. Commit.

### Task 5: The list of rules, the docs, the pull request

- [ ] `docs/EDITING.md`: a new part "Pristine by construction" with the table of every rule (photos from PR 6, words,
  fit, links, descriptions), what is fixed by itself, what warns, what blocks, and each rule's home; "Check it on a real
  phone" gains the steps mocks cannot prove. `docs/EDITING-LANES.md` ("The check on every change").
- [ ] First-time owners: three personas publish a draft that has a headline too long and a dead link ("Put your
  changes on the site"); fix what they trip on.
- [ ] `npm run check`, the whole a11y suite, the production-build proof, one review pass (review-security reads the
  link check for request forgery and the frames for script) and a design critique at 390 and 1440, then the PR ("Needs
  your eyes": every word above; `Owner note:` "Before you publish, your site now checks that your changes look right
  and that your links work."), auto-merge, the required checks.
