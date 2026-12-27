# Plan: build 13, pull request 5: ask for anything

Design: `docs/superpowers/specs/2026-12-27-edit-mode-build-13-design.md`, sections 5.1 to 5.3 and 5.6, and the asks
in `2026-12-27-edit-mode-build-13-asks.md` (they win over this file). Reading report: `recon/ops-map.md` (every tap
operation, the tools and prompts as they are, quoted in full, and the gap table). It follows pull requests 2, 3 and
4: the buttons, the marks and the names exist when this starts. Two builders on one contract, then the asks are run
by the main session until all pass.

Rules: a failing test first; F5's three asks are three of them; `npm run check:fast` before every commit; no new
dependency; no real AI call anywhere (the fake AI in unit tests, subagents for the asks); the meter, the per-minute
cap, one KV write per key per request and the 25-call budget hold; a tap edit never calls the AI; never a style class
name in a doc, a comment or a test; every new owner word listed in the report.

## The contract (fixed; change it only through the main session)

- **`src/edit-mode/abilities.ts`** (from pull request 1) gains `ask` on every entry: `{ tool, does? }`,
  `{ free: "<the typed command>" }` or `{ never: "<reason, 20 characters or more>" }`. The unit test of spec 5.1.
- **Tools** (`ask/tools.ts`, new; `provider.ts` and `plan.ts` build their requests from it): the eighteen of spec
  5.3, each strict, every key required, no unions, empty values for unused keys. The plan call uses the same tools
  with a `page` key on each, plus `new_page`, and without `ask_owner` and `size_up`. One function builds a request's
  tool list from the abilities the site has (no `set_menu` where the menu is fixed, no `set_style` where the brand
  is, no `button` to the demo where try-it is off).
- **A reply** is read as its tool calls in order (`disable_parallel_tool_use` goes). `ask_owner` or `size_up` beside
  anything else: only it counts. More than 8 step calls in a first call, or 40 in a plan: the reply is unusable.
- **`runSteps(calls, context)`** (`ask/steps.ts`, new, replacing `runPlan`'s switch): each call is checked by the
  Worker (known tool, ids from this request's map, values in range), then run through the draft method its tap uses,
  inside one `applyAsOne`. A refused call is left out and named; the others land.
- **Ids.** The request's map from an id the model sees (`f12`, `l2`, `b3`, `d4`, a section's number, a file's id, a
  look's id) to the real target and pointer is built once per request and kept with a held ask. An id not on the map
  is refused. A review's words are never on it.
- **Held asks.** `askheld:<ownerKey>` (900 seconds): the checked calls, the map, the say-back's lines, a blank if
  there is one. `POST /owner/edit/ask/do` `{ answer?: "HH:MM" }` applies it with no AI call and no charge;
  `ask/cancel` drops it. One write per key per request.
- **The outcomes** the browser gets: `done` (with the tour), `say-back` (`lines`, `blank?` `{ kind: "time", day,
  question, choices }`, `left`), `question` (`question`, `choices`), `partial` and `nothing` (both with `left`, each
  `{ what, kind }`), and today's sizes. `needs-us` goes.

## Builder B5a: the Worker

Owns: `worker/editor/edit-mode/ask/**`, `drafts.ts` (only what a step needs that a tap already has), `routes.ts`,
`src/edit-mode/abilities.ts`, `ai-context.ts`, `scripts/asks-cases.mjs`, `scripts/asks-judge.mjs` and their tests,
`tests/asks/**`, `package.json` (the two scripts), `worker/editor/edit-mode-rig.ts` (the fake AI), their Worker
tests, `worker/editor/call-budget-routes.ts`, `docs/EDITING.md` ("The ask box", rewritten from the list).

1. The tools and the counter test (strict tools at most 20, optional keys 0, unions 0, for every request the Worker
   can build: first call, plan, suggest, describe, tidy, the demo's).
2. The context (`ask/context.ts`): what spec 5.3 lists, from the request's one site read: the whole page with ids,
   limits and marks; buttons with where they go in words; lists and items; the documents the page shows; the site's
   pages, menu and collections by name; the announcement, hours, special days, looks, files; today and 28 days of
   calendar in the site's time zone. The size cap shortens far sections, never the tapped one. Everything is data in
   tags. The call budget still holds; add the scenario.
3. The system text, rebuilt from the tools: what each is for in one line; the tap is a hint and never a fence; do
   every part you can and `leave_out` the rest; one reply, several calls; never invent a fact, a price, a name or a
   time (leave a closing time empty, ask for anything else); the marks a field allows; the voice and facts blocks.
   No sentence tells the model to refuse a kind of thing a tool can do.
4. `runSteps` and each tool's check and draft call, test first, one test per tool on the rig with the strict KV
   fake. `add_item`, `add_section` and `add_doc` carry their words. `button` to a spot gives the section its
   address. `set_closure` with different hours and an empty time becomes the blank.
5. The service: at once or said back (the Worker decides, spec 5.3); the held ask; `ask/do`; the blank's four time
   chips from the regular hours; `leave_out` with steps (`partial`) and alone (`nothing`); one ask taken however
   many calls; the step's name for Undo from pull request 4's function.
6. The plan call on the same tools and `runSteps`; `make_plan` goes. It fills what it adds.
7. The demo's live ask keeps its small set (spec 5.3) and passes the counter.
8. `npm run asks:cases` and `npm run asks:judge` (spec 5.6): cases from `tests/asks/corpus.json`; one request file
   per case with the exact system text, message and tools; the judge feeds an answer file to the real service as the
   AI's reply and runs the case's check; a table of passes and, for a failure, what the draft held. Each corpus row
   of the asks file becomes a case with its check in code; the ten spoken forms are cases too.
9. The fake AI of the unit tests answers in the new shape; `sample-list.ts` and `npm run test:asks` follow.

## Builder B5b: the screens

Owns: `worker/editor/edit-mode/ask-script.ts`, `script.ts` (the ask line and free commands only), `layers/ask*.ts`
(new), `try-it/script.ts` and `try-it/layers/` twins, `src/edit-mode/owner-words.ts`, `jobs.ts`,
`tests/a11y/**` for the ask screens.

1. The say-back: "Here is what will change:", one line per step in the editor's words, then **Do it**, **Change my
   ask**, **Cancel**; with a blank, its question and four chips in place of **Do it**, and a time box; a chip does
   everything in one tap.
2. A question back shows its choices as chips; a chip answers.
3. `partial` and `nothing`: "I couldn't do 1 part:" and the sentence, then **Send to a person** with its line,
   sending only that part (pull request 4's screen, opened with the words filled in). One exported function decides
   the buttons, so pull request 6 can put **Build it for me** first for a part that needs building.
4. The tour and "Changed: <what>" after **Do it**, as for any ask. The bar's ask count.
5. The demo: the samples are the kept answers of the asks (spec 5.6), marked "Sample": the named sentence, a
   headline, the hidden section, the left part. The say-back, the blank and the chips work in the tab.
6. Browser specs, few: the named sentence end to end on the rig's fake AI at 390 and 1280 (keyboard only at 1280);
   a left part and its one person button; a question with chips; axe on each; no AI call on a tap.

## The main session: the asks

1. `npm run asks:cases`; a Haiku subagent per first-call case and a Sonnet subagent per plan case, each given only
   its request file, each writing its tool calls to `tests/asks/answers/<model>/<case>.json`.
2. `npm run asks:judge`. Failures go back to B5a with the request and the answer; the prompts, tools or context
   change; the failed cases and then all cases run again, until every case passes twice in a row.
3. The answers are committed as fixtures; the demo, the rig and the film use only them.
4. Merge; `npm run check`; the suite with a trace and under load; the three reviews (the security review on the ids
   map, the held ask and words-as-data in particular); the pull request; Needs Grant gets the model table and what a
   stronger model would cost per ask.
