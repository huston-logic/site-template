# PR 8 back end: report

Worktree: `/home/user/site-template/.claude/worktrees/agent-a76f19b61a99f819a`
Branch: `worktree-agent-a76f19b61a99f819a` (not pushed). Rebased onto `origin/main` 42397e9 (PR 4b landed while I worked; no conflicts).

Commits, oldest first:
- 6f69c64 Words: tidy them as they are saved, and say what is worth a warning
- fb73f8a Fit: the lines each kind of words may take, and the sentence for it
- 15224d6 Links: POST /owner/edit/looks asks the owner's outside links whether they answer; phone and email checks
- d654170 Demo: the word, fit and link rules as window.HLPristine

`worker/editor/edit-mode/script.ts` and `try-it/script.ts` are unchanged. No docs changed.

## Verification

- TDD: each new module's test was run first and failed (module or export missing), then passed. The draft-route test failed 3 of 5 before the change and passed 5 of 5 after. The slow-link test first hung because `AbortSignal.timeout` does not hold Node's event loop open; the fix is in the test only.
- `npm run check` on the rebased branch: exit 0; worker tests 2636 pass, script tests 1058 pass, 0 fail. 2 lint warnings, 0 errors, in files I did not change.
- Call budget: `POST /owner/edit/looks` is 21 outgoing calls cold (20 link fetches + 1 Access certs), now the heaviest route, budget 25.
- Browser (port 4827, after the rebase and a normal build): edit-mode, edit-docs, edit-mode-business, try-it specs, 32 passed.
- Production-build proof on the rebased branch: `differ`, `onlyBase`, `onlyHead` empty, `staticDiff` {} (104 files each). The first run, before the rebase, showed a smaller CSS only because the baseline had already moved to PR 4b.
- `out/` currently holds a normal build.

## What was built, for the screens' builder

Exports:
- `src/pristine/words.ts`: `tidyWords(text: string): string`; `type WordsWarning = { id: "caps" | "placeholder" | "zero-price"; line: string; fix?: { label: string; value: string } }`; `wordsWarnings(text: string, word: string): WordsWarning[]` (`word` is accepted but no sentence uses it). Order returned: placeholder, zero-price, caps.
- `src/pristine/fit.ts`: `LINES: Record<string, { phone: number; wide: number }>` (keys `Headline`, `Small heading`, `Button`, `Name`, `Role`, `Price`, `Date`, `Title`); `fitWarning(word: string, at: "phone" | "wide", m: { lines: number; overflow: boolean }): string | null` (overflow wins over lines; an unlisted word warns only on overflow; the word must be spelled as in `LINES`).
- `src/pristine/links.ts`: `checkable(href: string): boolean`.
- `src/settings/business-facts.ts`: `looksLikePhone(text)`, `looksLikeEmail(text)`, `EMAIL_RE` (moved from business.ts, unchanged).
- `worker/editor/edit-mode/looks.ts`: `checkLinks(links, fetcher, timeoutMs = 5000)`, `postLooks(body, fetcher?)`, `type DeadLink = { href: string; why: "gone" | "no-answer" }`.
- Demo only: `window.HLPristine = { tidyWords, wordsWarnings, LINES, fitWarning, checkable, looksLikePhone, looksLikeEmail }` (`pristineScript()` in scripts/brand-judge.mjs, prepended by finish-build.mjs).
- `EditRouteContext.fetch?` is new; owner-routes passes `ctx.fetch` through (tests can set `rig.ctx.fetch`; it must still answer the Access certs call).

Route: `POST /owner/edit/looks`, body `{ "links": string[] }`, same guards as every Edit mode POST (same origin, JSON, 16 KB, Edit mode on).
- 200 `{ ok: true, dead: [{ href, why: "gone" | "no-answer" }], skipped: n }`. `href` is the string as sent; dead ones keep the order sent. `skipped` counts checkable links beyond the first 10 after dedupe; links that are not checkable are ignored silently and not counted.
- 400 `{ ok: false, message: "Say which links to check." }` (not an array of strings)
- 400 `{ ok: false, message: "Check at most 40 links at a time." }`
- 413 `{ ok: false, message: "That is too much to send at once." }`; also the usual 403, 415, 404, 405.
- HEAD, then one GET on 405 or 501; redirects manual (a 3xx answers); 404 and 410 are gone; a failure or 5 s timeout is no-answer; User-Agent `site-link-check`, nothing else sent. Log: `looks_checked {checked, dead, skipped}`.

Draft route: every text value that goes through `checkShape` (block text, document text, button labels, search title and description, menu name, business lines including each address line, voice, catalog piece name and description) is tidied before it is checked and stored. A value exactly equal to the live value is left as it is. `href` is not tidied. The `draft` answer does not return the stored words; read them from the state answer's `draft.edits`.

## Owner-facing sentences added here

- "This is all capitals. It reads as shouting." with "Use normal capitals"
- "This still says [[Hero headline]]." (the placeholder's own words)
- "This price still says $00."
- "This headline runs to 5 lines on a phone. Shorter reads better." / "... on a wide screen. ..." (kind lower-cased, measured count)
- "This button's words don't fit on a phone." / "... on a wide screen."
- "Say which links to check."
- "Check at most 40 links at a time."

Not added here (screens): the dead-link line and "Fix the link", the phone question with "Save it" / "Fix it", "On your own site, outside links are checked too."

## Decisions

- Tidying: brackets are closed up only inside a matched pair, so a lone ":(" never joins words. Non-breaking spaces inside text are left alone. `( [ {` all count.
- Line breaks in the service area, an address line and the voice were refused ("must be one line"); they now become a space. I changed those 3 assertions in `edit-mode-build8-business.test.ts`.
- `looksLikePhone` / `looksLikeEmail` live in business-facts.ts (the design's home for them); business.ts now imports `EMAIL_RE` from there.
- `checkable` also refuses `.local`, `.localdomain`, `.internal`, `.lan`, `.home.arpa`, `*.localhost` and a trailing-dot `localhost.`.
- Zero price: only a whole value `$0…` or `from $0…` (bold marks ignored).
- Call budget: with at most 10 links there are at most 20 link fetches, so no separate fallback counter. The request totals 21 with a cold Access certs fetch.

## Concerns (for the integrator)

1. **The owner's editor has no copy of these rules.** Only the demo gets `window.HLPristine` (made with `fs` at build time; the Worker cannot do that when it serves `editor.js`). The screens' builder needs a way to run `wordsWarnings`, `fitWarning` and the phone check in the owner editor: for example a generated script file spliced into editor.js, or warnings computed by the Worker.
2. **"Save it anyway?" mostly cannot save.** The validator still refuses a phone that is not 7 to 20 characters of digits, spaces and `+ ( ) - .`. So "call us" is refused whatever the owner taps, and an en-dash number passes `looksLikePhone` but is refused. The warning is only saveable for cases like 16 to 20 digits or a "+" in the middle. The screen must not offer "Save it" for a value the save refuses.
3. The capitals fix follows the rule literally, so "I" and proper names come out lower-case ("WE ARE IN PARIS" gives "We are in paris"). A standalone "I" kept capital would be a small improvement; the owner sees the result and can Undo.
4. Unverified on real Cloudflare: (a) a Worker fetching its own custom domain may get a 52x, which counts as answering, so a dead absolute link to the owner's own site may go unreported; (b) Workers allows 6 open connections at once, so with several slow sites a queued request's 5 s may include waiting and report a false "no-answer". Both only affect a warning.
5. Not tidied: photo descriptions, the add-an-item forms, a new page's name/title/description, a new catalog piece (they do not go through the draft route).
6. AGENTS.md's list of `src/` modules the Worker may import does not yet name `pristine/words.ts` and `pristine/links.ts`; add it with PR 8's docs task (and list it under "Needs your eyes").

## Fix round 1

Commits, after d654170: b972086, cf3f4c8, 284d2c8, 2054b80, b881ade. Not pushed. `script.ts` and `try-it/script.ts` unchanged.

Verification: `npm run check` exit 0 (worker 2650 pass, scripts 1058 pass, 0 fail; 2 old lint warnings in untouched files). Browser specs on that build, port 4835 (edit-mode, edit-docs, edit-mode-business, try-it): 32 passed. The production-build comparison was not re-run this round.

### Findings
- **1 and 5, "Use normal capitals".** A lone "i" is "I" again (I'm, I've, I'll, I'd, straight or curly apostrophe); "i.e." is left alone, and the dot of a dotted abbreviation no longer starts a sentence. `wordsWarnings(text, word, keep: readonly string[] = [])`: each name in `keep` is written as given wherever it stands as whole words in any case (longer names first; names holding `[[` skipped). If the fix would change nothing (a name the site writes in capitals), there is no warning. Pinned in `src/pristine/words.test.ts`: "the fix keeps I as I, and leaves i.e. alone", "the fix keeps the business's own name as the site writes it" (two-word name, name first), "a name the site itself writes in capitals is not shouting". **For the demo builder:** pass the sample's business name as `keep`.
- **2 and 4, link checks.** At most 5 checks at once. Each check has one 5 second limit, created when that check starts and shared by its HEAD and any GET, so two rounds end within 10 seconds. Links beyond 10 are reported in `skipped`, as before. Pinned in `worker/editor/looks.test.ts`: "hanging hosts do not use up the other links' time…" (fakes the six-connection queue), "at most five checks are out at once…", "a GET after a refused HEAD shares the check's time limit…". The call budget test file is unchanged and passes.
- **3, AGENTS.md.** `pristine/words.ts` and `pristine/links.ts` are in the Worker's import list (the Worker does not import fit.ts). **Put AGENTS.md on the "Needs your eyes" line.**

### Ruling (b): phone
No "Save it anyway?". The draft route now refuses a changed `/phone` that the validator would refuse, before the build, in owner words. Pinned in `worker/editor/edit-mode-tidy.test.ts`. `looksLikePhone` is still exported but the Worker does not use it; its limits differ from the validator's (`isPhone`, now exported from business.ts), so the demo should match `isPhone`. Email refusals keep the validator's wording.

### Ruling (a): the looks answer now
`POST /owner/edit/looks` with `{ links }` (may be `[]`) answers
`{ ok: true, dead: [{ href, why }], skipped, words: [{ page, pointer, word, text, id, line, fix? }] }`
- `id` is `placeholder`, `zero-price` or `caps`; capitals are listed last. `word` is the field's label, `text` the whole current words (the screen cuts them). `fix` is `{ label, value }`; apply it with the draft route at `page` + `pointer`.
- Read from: the draft's changed words, sections the owner added (untouched example words too), and added items. Not read: photo descriptions, a new page's name, title and description, voice, prices, links, service area.
- No `fix`: an address line (the address saves as a whole), an added item that is not a catalog piece (the draft cannot change it yet), and any line when the business name cannot be read.
- The business name is the draft's if changed there, else `src/content/business.json` from GitHub, read only when a capitals fix is possible. Worst case 23 outgoing calls (budget 25); with nothing in capitals, no GitHub call. The log line gains a `words` count.
- Pinned in `worker/editor/looks-words.test.ts`.

### Owner-facing sentences new or changed
- New: "That doesn't look like a phone number. Use 7 to 20 digits, spaces and + ( ) - . only, like 555 0142."
- No other sentence changed; the value the "Use normal capitals" fix offers is what changed.
