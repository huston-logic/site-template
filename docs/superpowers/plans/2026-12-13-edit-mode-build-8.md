# Edit mode, build 8 (looks, and voice and facts): plan

Spec: docs/superpowers/specs/2026-12-13-edit-mode-build-8-design.md. Two PRs. Opus plans, merges and reviews; Sonnet
implements (A and B in parallel worktrees per PR); Haiku writes the docs.

## PR 1 contract (shared by A and B)

`src/edit-mode/looks.ts` (import-free apart from src/brand and ./judge.ts):

```
export const LOOK_PAIRINGS: { id: string; name: string; display: string; body: string; accent: string }[]  // spec L1
export interface LookView { id: string; name: string; colors: { brand: string; accent: string };
  fonts: { display: string; body: string; accent: string }; fontNames: { display: string; body: string; accent: string };
  palette: Palette }
export function lookNow(palette: Palette, fonts: Record<FontRole, string>): LookView        // id "now", name "Your look now"
export function looksFor(live: Palette, brandFile: unknown, now: LookView, max = 4): LookView[]  // spec L1
export function lookColorWord(hex: string): string   // "forest green"; same table and hue rule as script.ts COLOR_WORDS/guessWord
```

Owner state (`brandState` in worker/editor/edit-mode/drafts.ts) adds:
`looks: { now: LookView; offers: LookView[] } | null` (null on a fixed brand) and `look: { id: string; name: string } | null`.

Draft route, `settings:brand`:
- `POST /owner/edit/draft { page: "settings:brand", pointer: "/look", value: "<id>" }` answers `{ ok, count }` or
  `{ ok: false, problems }`. Sets the five brand edits through `locate`/`withEdit` and the whole-draft build; stores
  `draft.look = { id, name, before: Edit[], prior: <earlier look or null> }`; `forgetAsk` for the five pointers.
- `POST /owner/edit/revert { page: "settings:brand", pointer: "/look" }` (Take it back): brand color and font edits := `before`,
  `draft.look` := `prior`. Answers `{ ok, count }`.
- A hand edit of `/colors/*` or `/fonts/*` drops `draft.look`. Discard, publish and `editPublished` clear it.
- Count: the look's covered edits (brand color/font edits whose value equals the look's) count as one.
- `editReview`: when `draft.look` covers at least one edit, `changeList` starts with `New look: <name>\n`.

Demo (worker/editor/edit-mode/try-it/script.ts, the in-tab API): `out/_try-it/brand.json` gains `looks: LookView[]` (offers
against the published palette, written by `tryItBrand` in src/edit-mode/try-it-site.ts); the in-tab draft answers the same
two calls with the same shapes, `T.look` in the tab's saved draft, `tryCount` collapsing a look to one, `tryBrandState` adding
`looks: { now, offers }` (now from the tab's palette and fonts named "Your look now"; offers minus any equal to now) and `look`.

Screen (worker/editor/edit-mode/script.ts, spec L5): in `styleView`, after the warning and `err`, before `colorGroup`:
a group labelled **Looks** (`role="group"`, `aria-labelledby`), buttons `data-act="look-now"` and `data-act="look-<id>"`
(`aria-pressed`), each holding an `aria-hidden` picture (eyebrow in `palette.green`, heading in the display font with one
italic accent-font word, paragraph in the body font on `palette.silver`, primary button `palette.ink` fill with
`palette.silver` label and a 2 px `palette.rust` focus-ring outline), then the name and "<display> and <body>". Accessible
name: "Try the look <name>: <display> and <body>" ("Your look now: ..." for the first, which does nothing when pressed).
Fonts for the pictures: `loadEditFont` with each role's `fontOptions` file. After a try: `announce("<name> is on every page,
not published.")`, focus returns to the pressed look; a status line under the group says the same and holds **Take it back**
(`data-act="look-back"`). **Ask for a new look** (`data-act="look-ask"`) opens `sendView` with "A new look: " filled in.
Targets at least 44 px; reduced motion: no transition on the cards. The sheet stays within its half-screen cap (scrolls).

## PR 1 tasks

A (Sonnet, worktree): looks.ts + `src/edit-mode/looks.test.ts` (every offer passes `failingPairs`; an unreadable approved
color never appears; at most four; none equals now; deterministic ids and names); drafts.ts per the contract +
`worker/editor/edit-mode-build8.test.ts` (one change, the operations, take it back, a hand edit ends it, stale id, change
list line, fixed brand refused); try-it-site.ts `looks` + test; try-it/script.ts in-tab API.

B (Sonnet, worktree): script.ts screen per the contract; `tests/a11y/edit-mode-looks.spec.ts` (owner) and
`tests/a11y/try-it-looks.spec.ts` (demo) at 390 wide: open Looks, an unreadable approved color is never offered (the fixture's
brand.json carries one), try one, `--hl-green` and a heading's font change, go to a second page through Page and it holds,
take it back; try one, Review and publish shows `New look:` once; axe on the Style screen with Looks; 44 px. Keep to about
three tests per file (the a11y suite is near its time cap; Needs Grant 51).

## PR 2 contract (written after PR 1 merges into the session branch)

- `src/settings/voice.ts` (validateVoice, VOICE_FIELDS, VOICE_LABELS, caps 60/300/200/200/240), `src/content/voice.json`
  seeded per spec V3; `SETTINGS_NAMES` gains `voice`; `parseDocKey` accepts `settings:voice`; `docEditableFields` gives its
  five text fields (`required: false`).
- business.json `serviceArea` (optional, up to 120) in `validateBusiness`; `src/edit-mode/business-facts.ts` (import-free):
  `checkHours`, `checkSocial`, `hoursRows = formatHours` (moved from business.ts into an import-free file, re-exported).
- drafts.ts: `settings:business` `/hours` (object or null), `/social` (array), `/serviceArea` (text); state `business:
  { facts, hoursRows, voice }` with the draft applied; the demo's docs.json gains the voice document and hours/social.
- BusinessDetailsBlock: `field("/hours")` on the hours list (marker builds only); the editor redraws it from `hoursRows`.
- Ask: `buildPrompt` and `buildSuggestPrompt` take `voice` and `facts` (spec V4); service.ts and worker/try-it/ask.ts pass them.
- Screens: tile **Business** last in the grid; `businessView(ctx)` with Facts then Voice, each with its Save; the line
  "Suggestions will sound like this." on Voice; the every-page line on the fields that show on every page.

## PR 2 tasks

C (Sonnet): settings, drafts, prompt, demo API, Worker tests. D (Sonnet): screens, the hours redraw, browser specs (owner and
demo: hours on the page; voice saved; with the mock AI an ask carries the voice and facts).

## Then, for each PR (Opus)

Merge the worktrees, `npm run check`, the a11y suite (local Chrome config), production `out/` byte check against `main`,
`report:changes -- --all`, sizes of editor.js and the demo script, reviews (code, a11y, security), design critique of the new
screens at 390, docs (Haiku: EDITING.md, EDITING-LANES.md, STATUS.md), `build:launch` as the host would run it, PR, auto-merge,
watch the required checks until green.
