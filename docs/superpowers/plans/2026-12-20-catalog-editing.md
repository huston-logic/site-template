# Plan: catalog editing in Edit mode (spec 2026-12-20-catalog-editing-design.md)

Process run, autonomous. Opus plans and reviews; Sonnet implements; Haiku reads and writes docs. One session branch
(`claude/awesome-johnson-0q2pn4`), three PRs merged one after another; after each merge the branch restarts from `main`.
Every commit: `npm run check:fast`. Before each PR: `npm run check`, then the a11y specs this PR adds or touches, locally.

## PR 1: pieces by tapping (spec D1 to D3, D5, E1 to E3, P1 (words, photos, filters), P2, P4, K3, K4)

Task 1.1 Data and seam (Sonnet A)
- `src/catalog/shown-price.ts`: `shownPrice(item, pricing, slug)`, the card's words; `cardPrice` in
  `src/components/hl/catalog-data.ts` calls it. Unit test. Every page pixel-identical (`report:changes` not needed: same markup).
- `available` (optional boolean, only `false` written): `src/collections/definitions.ts` catalog fields, the type in
  `src/catalog/schema.ts`, `/catalog.json` items, card tag and item-page note (words in `src/content/catalog.ts`),
  `worker/quote.ts` refuses 409 `unavailable` (test in `worker/quote.test.ts`). Showcase: one example piece unavailable.
- Doc marks (`docMark("item:catalog/<slug>")`, only in marker builds) on `CatalogCard` and `CatalogItemView`.
- Flag `editor.editMode.catalog.enabled` (false) in `site.config.ts`, `worker/config.ts`, `scripts/config-rules.mjs` and
  its test; flag off: no catalog targets, routes 404, no tiles (boot field false).

Task 1.2 Draft targets and routes (Sonnet A)
- `item:catalog/<slug>` in the draft: words (`/name`, `/description`) through `docEditableFields` (catalog in ITEM_FIELDS,
  draft and live pieces both editable); whole-value fields `/photos` (1 to 6, `{src, alt, focus?}`, `upload:<id>` allowed),
  `/filters` (ids from `catalog.json`), `/available` (false or null) through a `locatePiece` like `locateFact`.
- Items draft (`worker/editor/edit-mode/items.ts`): add `{ added, status: "draft" }` for a new piece, and
  `{ status: "live" | "archived" }` to show or hide an existing piece; operations `add_item` / `set_item_status`.
- Routes under `/owner/edit/catalog`: GET (settings, item word, pieces list with slug, name, status, available, cover,
  visitor price from `shownPrice`; draft applied), POST `new` (name, description, photo, alt, base price: one step),
  POST `status` (slug, live/archived). Plain refusals. All behind the flag.
- Worker tests (owner rig, `worker/editor/edit-mode-catalog.test.ts`): each field, photos add/move/remove/cover, filters,
  hide, show, unavailable, new draft piece, Undo, publish writes files and card files, a client-shaped fixture keeps
  `carats`, `order` and unknown keys, flag off 404.

Task 1.3 Sheet, try-it and browser specs (Sonnet B, after 1.2)
- `worker/editor/edit-mode/script.ts`: TILE entries `piece` and `catalog`; the Piece tile first when the tap is in a
  piece; the Piece screen (P1 words, photos, filters; P4 buttons; "Visitors see"); the Catalog screen (New, Not on your
  site); New tile lists the item word. Follow the Business screen's controls, warnbox, targets.
- Try-it: `scripts/brand-judge.mjs` gains `catalogScript()` (`window.HLCatalog`: price, shown-price), `finish-build.mjs`
  writes `out/_try-it/catalog.json` from `src/catalog/example.ts`; `try-it/script.ts` answers the catalog routes in the tab.
- Specs: `tests/a11y/edit-mode-catalog.spec.ts` (390 touch and desktop: tap a card, change name, photo order, filter,
  hide, new piece, axe-clean, 44 px targets) and `tests/a11y/try-it-catalog.spec.ts` on `/blocks/catalog?try-it`.

Task 1.4 Review and PR (Opus)
- AGENTS.md: the Catalog paragraph names `available` and Edit-mode catalog editing (Needs your eyes).
- review-code, review-a11y, review-security on the branch; design critique of the two screens at 390 and 1440.
- PR "Catalog editing, PR 1: pieces by tapping"; Owner note; queue auto-merge; watch to green (rule 18).

## PR 2: prices (spec D4, P1 (base price, amounts), P3, R1 to R4)

Task 2.1 Worker (Sonnet A)
- `src/catalog/scale.ts`: `scaleChoice(pricing, group, choice, percent, step)` and `scaleBase(items, percent, filter?)`,
  extracted from `scale_price` in `worker/editor/operations.ts` (its tests unchanged and green). Unit tests.
- `src/catalog/plain-problems.ts`: validator sentence to owner words (every template sentence covered by a test that
  walks `validate.ts`'s messages); unknown sentence: file names taken out.
- `settings:pricing` target: whole top-level keys (`/groups`, `/exact`, `/amounts`, `/perPerson`, `/rounding`,
  `/spread`, `/note`); never other keys. Piece `/price` (range or "ask") on the item target.
- POST `/owner/edit/catalog/check` `{ edits }`: apply to a copy of the draft, `validateSite`, `priceImpact`, plain problems,
  `warn` at 10 or more pieces, visitor price of the piece in view. POST `/owner/edit/catalog/save` `{ edits }`: the same
  check, then one history step. Tests: refusal words, warning, impact lines, cents site (client fixture) accepted and
  `taxRate` kept, Undo, publish.

Task 2.2 Sheet and try-it (Sonnet B)
- Piece screen: base price and amounts rows (exact-priced groups too). Prices screen (Catalog tile): Options, Estimate,
  Each piece's prices (search, opens the piece's price part). Check on change, problems in place, warnbox and
  "Change N prices", Save. Try-it: the same in the tab with `HLCatalog` (plain checks and the price function).
- Specs: extend both catalog specs: a refused change shows its words and Save stays off; a 10+ change warns; visitor price
  updates; 390 and desktop; axe-clean.

Task 2.3 Review and PR (Opus): reviews, critique, PR "Catalog editing, PR 2: prices", auto-merge, green.

## PR 3: bulk price asks, docs, STATUS (spec B1 to B4)

Task 3.1 (Sonnet A)
- size_up `price_change` (`ask/service.ts`, the tool schema in `ask/prompt.ts` or `contract.ts`): parsed and checked
  against the pricing table; say-back lines written by the Worker with the count; Build applies `scaleChoice` or
  `scaleBase` as one history step with no plan call. Fake AI tests: choice, base with a filter, unknown ids dropped,
  warning at 10+, Cancel spends only the first credit, cents rounding on the client fixture.
- Try-it sample ask on `/blocks/catalog` (scripted). Spec: say-back shows the count, Build changes the visitor price.

Task 3.2 Docs (Haiku, docs-writer)
- `docs/EDITING.md`: "Catalog in Edit mode" (what the owner can do, the warning, hide and unavailable, the flag, how to turn
  it on), the phone check (5 steps in try-it mode), port notes for a client site (below).
- `docs/STATUS.md`: Needs Grant 0 and 38 corrected from the client repos' own STATUS; the run; For the master; timing table.

Port notes for a client site (in EDITING.md)
- Copy `src/catalog/shown-price.ts`, then make it return what that site's cards show (jewelry: workshop fee plus materials
  plus tax on materials, `formatWholeRange`). Keep the client's own `validate.ts`: the editor calls the site's validator.
- A client cart (`src/cart/`, booking cart lines) must skip pieces with `available: false`.
- Turn on: `editor.editMode.catalog.enabled: true`, `sync:config`, PR.

Task 3.3 Review and PR (Opus): reviews, PR "Catalog editing, PR 3: bulk price asks and docs", auto-merge, green. If the
a11y job hits its cap: rewrite `docs/proposals/a11y-shards/ci.yml.proposed` from the current `ci.yml` and list the copy step.
