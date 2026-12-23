# Rules for every builder of an Edit mode screen in build 12 (read this first, once)

You are building screens for the in-page owner editor ("Edit mode") of huston-logic/site-template. The owner is a
small-business owner on a phone who has never seen the editor and reads no instructions. The goal of the whole build:
they make the changes owners make most without one wrong tap, and nothing they do can make the site look worse.

## How the editor is put together (what you need, no more)

- The owner's editor is ONE browser script, a template string in `worker/editor/edit-mode/script.ts` (about 8,000
  lines; never read it whole: search, then read with offset and limit). Layers are spliced into it at markers
  (`/*HL_FREE*/`, `/*HL_ASK*/` and the build 12 markers listed in "PR 2 interfaces" below). A layer is its own file under
  `worker/editor/edit-mode/layers/<name>.ts` that exports a string of plain browser JavaScript; it may reassign a
  function of the base script to extend it. The demo ("try-it") has a twin layer under
  `worker/editor/edit-mode/try-it/layers/<name>.ts` that answers from the tab's memory: it calls no `/owner/` route,
  uploads nothing, saves nothing, spends nothing, and shows every flow with prepared answers marked "Sample".
- Rules that do not need a browser live in import-free modules under `src/` (shared by the Worker, the editor and the
  demo). They reach the browser through the one general mechanism named in "PR 2 interfaces". Never copy a rule by hand
  into a script.
- The script builds every node with `textContent`, never HTML. No inline event attributes. Styles are the editor's own
  (its palette, its classes in the script's own style text), never Tailwind classes.
- Tap edits never call AI and never cost a credit. A new AI path exists only where your task names it, behind a button
  whose label says what it costs, through the existing meter.
- Every editor request stays within 25 outgoing calls (`worker/editor/call-budget.test.ts`); each KV key is written at
  most once per request. A new route gets a scenario in `worker/editor/call-budget-routes.ts`.
- Visitors' pages carry nothing new: a production build with Edit mode off must be byte for byte what `main` builds
  (see "Production comparison").

## Owner words

- Plain, short, consistent. Use the exact words in your task. A word an owner sees must be on the list in
  `src/edit-mode/owner-words.ts` (`OWNER_WORDS`) or on the editor's own list (`EDITOR_WORDS` in
  `tests/a11y/taps/words-sweep.spec.ts`); add a new one only when your task names it, and list every new or changed
  owner-facing word or sentence, word for word, in your report (they go to the owner of the business for approval).
- Never show a block's title ("Hero", "Highlights"), a field's definition label, a pointer, a file name or a web word
  (section, block, URL, upload, draft, link) to an owner. A part of the page is "This part of the page" with its heading
  in quotes.
- Dates read as the site writes them: "Thursday, November 26", "Ends December 26".
- No button label wraps at 390 or 320 wide. No screen's buttons are cut off at 390 by 844. Targets are at least 44 px.
- The editor uses the device's own system font, which differs by device. On Linux the browser suite lays text out in
  CI's font (DejaVu Sans, wider and taller than most; `tests/a11y/ci-fonts.conf`), so what fits here fits on CI. Never
  size a layout to one font's widths: a sheet takes the height its content needs, and a row of buttons stacks when it
  would wrap.
- A click that no pointer started (`event.detail === 0`: a key's click, a `<summary>` activated by Space) is never "a tap
  outside". Words inside a `summary`, `button`, `label` or `a` must stay editable by keyboard: test it.

## Every screen you build

- Works by touch on a phone-sized screen AND by mouse and keyboard at 1280 wide in the side panel, with the same
  controls in the same order. Focus goes into the sheet when it opens and back to the thing tapped when it closes.
  Every control has a name a screen reader says. Still under reduced motion. axe clean (the specs scan each new screen).
- Has its demo twin, with a spec proving the demo makes no request to `/owner/` and no write.
- Saves through the existing draft route and the existing fixed operations: one Undo step per owner action, a change row
  in the owner's words, and the saved line above the bar.
- Specs first, for both the owner rig and the demo: `tests/a11y/edit-mode-<name>.spec.ts` and `try-it-<name>.spec.ts`,
  phone and 1280 by keyboard. Use the helpers in `tests/a11y/edit-sheet-support.ts` (listed in "PR 2 interfaces").
  Never write a selector with a `:visible` suffix, and never write a Tailwind class name in a test title, a comment in
  `tests/` or a doc: the Tailwind compiler scans `docs/` and `tests/` and would put the class into visitors' CSS.

## Running things on this machine

- `npm run check:fast` before every commit; `npm run check` (adds the production build) before you report.
- Browser specs: `npm run build` first, then
  `PW_PORT=<your port> PW_CHROME=/usr/bin/google-chrome PW_NO_CAP=1 npx playwright test <files> --trace off`.
  The whole suite once at the end (15 to 20 minutes; run it in the background and read its output file when it ends).
  Never run `playwright install`.
- ONE heavy thing at a time (a build, the browser suite, `npm ci`): the machine has one shared memory limit and other
  builders are working. If a command is "Killed", wait a minute and run it again alone.
- Production comparison, after your last commit:
  `bash /tmp/claude-0/s/141306131677/scratchpad/ctl/prodcmp.sh <your worktree's absolute path> <a short label>`.
  Its lists `onlyBase`, `onlyHead`, `differ` and `staticDiff` must be empty, except files your task says a build may gain.
  Paste its output into your report.
- Tap numbers: `npm run report:taps` (after a build). Lower a job's ceiling in `tests/a11y/taps/ceilings.ts` when your
  screen makes it shorter; never raise one; never weaken a test, a threshold or an axe rule.
- Screenshots of every new screen at 390 by 844 (and 320 wide where a row of buttons could wrap, and 1280 by 800 for
  the side panel) into the folder your task names. LOOK at each one yourself before you report: nothing cut off, no
  wrapped button, one clear next action.
- One plain command per Bash call. No shell variables in git commands (the repo's commit guard cannot read them), no
  `cd`, never `--no-verify`, never push. Never touch `.github/workflows/**` or `.claude/**`. No new dependency.
- End every commit message with the attribution lines your own session's instructions give.
- You do not dispatch subagents. Usage is limited: work in as few turns as the task allows, search before you read,
  read with offset and limit, and do not re-read what you know.

## Your report

Write the report file your task names (check with `ls -la` that it exists): what you built; every owner-facing word or
sentence you added or changed, word for word; the tap numbers before and after for the jobs you touched; decisions you
made where the plan and the code disagreed; test commands with their summary lines; the production comparison output;
concerns; what the next builder must know. Reply with ONLY: status; worktree path and branch; commits; a one-line test
summary; concerns; the report path.

## PR 2 interfaces (the tap flow every screen plugs into)

PR 2 is on `main`. Its own words are the authority: read `docs/EDITING.md`, the parts "How the owner uses it" and
"Layers and shared rules", before you write code. In short:

- **One way in.** `openThing(ctx)` in `script.ts` takes a tap, Enter or Space, or a job. `ctx.kind` picks the screen:
  words type at once (a card at the top on touch, in place with a mouse); a photo, a part of the page, a link, a
  taken-out thing, the logo, the hours and a thing that cannot change each open their own sheet screen. `session.ctx`
  holds what was tapped. A new kind of thing plugs in here, from your layer, by extending the function that works out
  the context (`ctxFor`) and the one that draws the screen (`renderMain`); never by adding a second tap handler.
- **Every thing screen** has at most three or four actions and ends with the quiet row **Ask** and **More**. Form
  screens with their own **Save** have no quiet row. `moreView` holds the older tiles; opened from a thing inside a part
  of the page it starts with that part's own group. `askScreen` is the only place with the ask line.
- **The card.** `leaveWords(which)`, `cardDone(next)` and `finishEdit(save, next)` save first, then open a screen. The
  count under the box ("38 letters left"); over the limit Done waits and says why. A kind that is not letters (a price,
  a date) gets its own card mode from your layer.
- **The bar**: More (PR 3 turns it into Quick changes), the count (opens Your changes), Undo, Publish. After each save
  the saved line shows above the bar (`noteSaved` decides which saves show it). Messages while a sheet is open go into
  the sheet (`sheetSay`), not the bar behind it.
- **Layers.** Markers in `RAW_SCRIPT`: `/*HL_SHARED*/`, then `/*HL_QUICK*/`, `/*HL_HOURS*/`, `/*HL_LISTS*/`,
  `/*HL_PHOTOS*/`, `/*HL_POST*/`, `/*HL_NUDGES*/`, `/*HL_LOOKS*/`. Your code goes in
  `worker/editor/edit-mode/layers/<name>.ts` and its demo twin in `worker/editor/edit-mode/try-it/layers/<name>.ts`
  (both exist, empty). `editScript(twins)` splices them; the demo's twin comes after the owner's layer, so its version
  of a function wins. Touch `script.ts` itself only for a hook your layer cannot add from outside, and keep that edit
  to a few lines.
- **Shared rules.** Register an import-free module in `SHARED_RULES` in `scripts/shared-rules.mjs`
  (`{ global, entry, exports }`), run `npm run sync:config` (it rewrites `worker/editor/edit-mode/shared.generated.ts`,
  which is committed and checked by `npm run check:config`), and use the global (`HLWords` is the first) in your layer
  and its twin. Never copy a rule into a script by hand and never embed a function with `toString`.
- **Spec helpers** (`tests/a11y/edit-sheet-support.ts`): `openThing`, `openMore`, `openAsk`, `openChooser`,
  `typingBox`, `fromChanges(page, name, touch)`; `openSheet` means More. In a spec, find the editor's buttons by their
  `data-act` attribute or their name.
- After an axe scan Chromium ignores synthetic touch scrolling: do swipes before scans.

## Added 23 Dec: a rule CodeQL enforces on every pull request

Never check an address with a substring that looks like a host name (`text.includes("example.com")`, `startsWith`, `endsWith`, `indexOf`), in code OR in a test: CodeQL reports it as "Incomplete URL substring sanitization" (high), and that blocks the merge. Parse the address with `new URL(...)` and compare `host` exactly; in a test that checks an address never shows, check each part taken from `new URL(ADDRESS)` (its `host`, its `pathname`, its secret part), never a host name written as a string.
