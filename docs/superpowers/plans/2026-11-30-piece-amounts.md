# Per-piece amounts that add to the base price

Amends the catalog design (`docs/superpowers/specs/2026-11-27-catalog-and-quotes-design.md`, R4, R5, R6, R13, R18, R20).
Goal: a piece's estimate = base + an amount for the chosen choice of any number of its option groups. Example: base 249 +
1,774 (14K gold) + 504 (lab-grown diamonds) = 2,527. Opus plans and reviews, one Sonnet agent builds, Haiku writes docs.

## Rulings

**A1. Shape.** `pricing.json` gains an optional key `amounts`: item slug to group id to choice id to a whole amount from
0 to `PRICE_MAX`, the same shape as `exact`. Absent means none, so a site's older file stays valid. The template's file
ships `"amounts": {}`. 0 is an amount, not a blank. Cost if wrong: none; a required key would break every older file.

**A2. The sum.** A chosen choice's amount is added to the total and that group's own `add` or `multiply` is not used for
that piece. Order: base (or exact), times every other group's `multiply`, plus every other group's `add`, plus the
amounts, plus the per-person fee. Multipliers never multiply an amount. Cost if wrong: a multiplying group on the same
piece gives a lower figure than intended.

**A3. Both kinds on one piece.** Allowed in different groups: the exact price replaces the base, then the amounts add to
it. The same group with both, on one piece, is refused by the content check, the import and the price function ("This
piece has two kinds of price for the same option."). Cost if wrong: an owner must remove one kind first.

**A4. A picked choice with no amount.** When a piece has amounts for a group it uses, and none for the picked choice,
`priceRange` refuses with "This piece has no price for one of the choices." The group's rule is never used instead. The
quote builder offers only the choices with an amount (`offeredChoices` in `price.ts`), so a visitor cannot pick a refused
one and is never shown "Price on request" for it. The Worker refuses a posted one (409, as any selection that no longer
prices). This holds for a hidden price ("ask") too (security review). Exact prices keep today's rule: a choice without one uses the base and the group's rule.

**A5. The default choice needs an amount.** The content check refuses a piece that is not archived and has amounts for a
group but none for the group's first choice, because that choice is what its card shows. Cost if wrong: a piece not sold
in the first metal cannot be entered until that rule is loosened.

**A6. Rounding one figure.** Today's rule rounds low down and high up, so 2,527 at step 10 shows "$2,520 to $2,530".
The wanted text is "About $2,530", and 249 at step 10 is "About $250". So: when a piece has amounts for a group it uses
and the spread is 0 and both ends come out the same, the one figure rounds to the nearest step, halves up, and never to 0
when the figure is above 0 (it takes one step). Every other estimate, including exact prices, rounds as before. Cost if
wrong: a figure in the lower half of a step shows up to half a step under the sum ("About").

**A7. Checks.** `validatePricing`: shape, slugs, whole amounts. `validateCatalogLinks`: known item, known group the item
uses, known choice, A3 and A5. Archived items keep theirs. A slug not visible in the build is left out of `/catalog.json`
and of the browser's pricing, as for `exact`.

**A8. Import.** The mapping takes `"amounts": { "metal/14k-gold": "Metal 14k" }`, the same form as `exact`: blank = none,
0 = 0. A row with an amount for a group it does not list, or an A3 or A5 problem, is skipped with its line and reason.
`--update` with all amount cells blank clears that piece's amounts, only when the mapping has amount columns. A row that
lists a group with amount columns and fills none of them is imported but named under "Check these rows" (review): the
group's own rule prices it, which a forgotten cell would make too low. Cost if wrong: a note nobody reads.

**A9. Owner tools.** `scale_price` also scales every piece's amount for that choice (whole unit, 0 to `PRICE_MAX`). The
change list's price impact runs unchanged through `priceRange`; a refused selection there reads "not offered", not
"Price on request". `get_item` lists a piece's added amounts, `get_settings` counts the pieces that have them, and the
instructions say where they live.

## Tasks (test first; one commit each, after `npm run check:fast`)

1. `src/catalog/schema.ts` (type), `price.ts` (A2, A3, A4, A6, `offeredChoices`), `price.test.ts`: the two examples in the
   request (through `formatRange`), several groups summing, 0, a group rule not used, other groups' multiply and add
   still used, per-person after, exact + amounts in different groups, same group refused, missing choice refused with the
   fixed sentence, default selection refused when its amount is missing, own keys only (slug `constructor`), a low-high
   base, spread above 0, nearest rounding up and down, never 0. Existing tests unchanged.
2. `validate.ts`, `data.ts`, `src/components/hl/catalog-data.ts`, `src/content/pricing.json` and their tests (A1, A7).
3. `QuoteBuilder.tsx` uses `offeredChoices`; `worker/quote.test.ts`: the estimate in the row and both emails is the
   Worker's sum whatever the browser posts, and an unpriced choice is refused.
4. `scripts/import-catalog.mjs`, its tests and header comment, `scripts/fixtures/catalog-mapping.example.json` (A8).
5. Editor: `operations.ts`, `catalog-read.ts`, `read-tools.ts`, `change-list-documents.ts`, `price-impact.ts`,
   `tool-schemas.ts`, `tools.ts`, `instructions.ts` and tests, including the change list's lines (A9).
6. `scripts/blocks-catalog.mjs` (the `amounts` row), then `npm run blocks:catalog`.

Docs (Haiku): `docs/EDITING.md` "Catalog", the design spec, `AGENTS.md` (one phrase). Opus: `docs/STATUS.md`, review, PR.
