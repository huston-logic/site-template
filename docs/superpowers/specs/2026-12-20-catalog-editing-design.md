# Catalog editing in Edit mode: pieces, prices and bulk price asks

Date: 2026-12-20. Status: building in this run, off by default (`editor.editMode.catalog.enabled: false`, inside Edit mode,
which is off too). Grant's brief of 20 December 2026 is the source. The first catalog client has 324 designs and must add
designs and change prices himself, by tapping, with no help from Huston Logic. Edit mode builds 1 to 11, the catalog design
(2026-11-27, with its 2026-11-30 amendments) and the empower-and-warn rule of 12 December hold except where this file says
otherwise.

## Goals, non-goals, anti-goals

- **Goal.** A signed-in owner taps a piece (gallery card or its own page) and changes its name, description, photos, filter
  values, base price and its own option amounts; hides it or marks it unavailable; adds a new piece as a draft; changes the
  pricing table on a Prices screen; and asks in words for a bulk change ("raise every 14K gold price by 5%").
- **Non-goals.** New filters or filter values, new option groups or choices, renaming ids, or the currency: these stay
  chat or Huston Logic work ("Send this to Huston Logic"). No change to how money
  is taken: nothing under `worker/payments`, `worker/booking` or `worker/gift-cards` changes, and their tests pass untouched.
- **Anti-goals (a failure even if it works).** A price the owner never set (every figure still comes from the one price
  function and the owner's numbers); a change that skips the draft, build, publish, history and undo path; deleting a piece;
  dropping a key the editor does not know (a client's `taxRate`, `carats`, `budgets`, `cartMax`); depending on code that only
  a client repo has; a price check that refuses in developer words; a bulk change that runs before the owner saw how many
  prices it moves.

## Approaches considered

1. **Generic fields** (offer catalog fields to the existing typing card, one pointer at a time). Cheap, but photos, filters,
   a price range and a grid of amounts are not words, a bulk change would be hundreds of edits, and the owner never sees a
   visitor's price before saving. Rejected.
2. **The chat tools inside the sheet** (send the sheet's choices to `propose_change`). Reuses the chat path but leaves the
   draft (no Undo per step, no tour, no shared publish with page edits) and keeps its 10-pieces-per-proposal cap. Rejected.
3. **Chosen: catalog targets in the Edit-mode draft, with a Piece screen and a Prices screen.** Pieces and the pricing table
   become draft targets with their own locate rules (as voice, business facts and brand already are). A check route prices
   every piece under the draft before saving. Bulk asks reuse the medium ask's say-back and Build, applied by the Worker.

## The data (no new file; one optional field)

- **D1. Hide.** Hiding a piece sets `status: "archived"` (the existing state; never deleted). Shown again: `live`.
- **D2. Unavailable.** New optional item field `available` (boolean, default true; only `false` is written). An unavailable
  piece stays in the gallery and on its page with a tag "Not available right now"; its page shows "This [design] isn't
  available right now. Ask me about something like it." with the existing ask route in place of the quote builder; the
  quote Worker refuses a quote for it (409 `unavailable`, same plain sentence). `/catalog.json` items carry `available`.
  The cart of a client site is client code: the port note covers it. Words go in `src/content/catalog.ts` (copy to approve).
- **D3. A new piece** is written with `status: "draft"` (not on the live site; preview builds show it with the existing
  draft tag). "Show on the site" sets `live`. Its slug comes from the name (the collection slug rule, `-2`, `-3` if taken).
- **D4. Pricing edits** are whole top-level keys of `pricing.json`: `/groups`, `/exact`, `/amounts`, `/perPerson`,
  `/rounding`, `/spread`, `/note`. A piece's own amounts are `/amounts` (and `/exact` for an exact-priced group). Other keys
  (a client's `taxRate`) are never written, so they survive. One save of several keys is one history step.
- **D5. The visitor's price** is one import-free module, `src/catalog/shown-price.ts`: `shownPrice(item, pricing, slug)`,
  the words a card shows. The template's card calls it (pixel-identical). A client port makes it return what that site's
  cards show (the jewelry site: workshop fee plus materials plus tax on materials) and nothing else changes.

## Where the owner starts

- **E1. Tapping a piece.** Gallery cards and the piece page carry a document mark (`item:catalog/<slug>`). A tap opens the
  sheet with a **Piece** tile first, which opens the Piece screen. The ask line's chip reads "About: this [design]".
- **E2. The Catalog tile** (whenever the site has a live catalog page): opens a screen with **Prices**, **New [design]**,
  and **Not on your site** (drafts and hidden pieces, newest first, each opening its Piece screen). The New tile also lists
  "[Design]" when a catalog exists.
- **E3. Depth.** Tiles, then a screen, then at most one level more (a piece's prices from the Prices screen). Two levels,
  as every sheet.

## The Piece screen

- **P1. Fields.** Name (1 to 80), description (1 to 600), photos, filter values (a checkbox group per filter, the values
  `catalog.json` offers), base price (low and high, or "Price on request"), and its own option amounts (a row per choice of
  each group the piece uses; exact-priced groups show "Price with 18K gold"). Each saves to the draft as one history step,
  with Undo, like every edit.
- **P2. Photos.** Add (the existing upload and alt flow; card file made at publish as today), move earlier or later, make
  cover (first), remove; 1 to 6; the 4:5 rule and size limits are the existing upload rules.
- **P3. Visitors see.** Under the price fields: "Visitors see: $1,200 to $1,800" from `shownPrice` on the draft, updated
  after each check.
- **P4. State buttons.** "Hide from the site" / "Show on the site again", "Mark unavailable" / "Mark available", and for a
  draft "Show on the site". None deletes.

## The Prices screen

- **R1. Sections.** Options (each group, each choice: "adds $X" or "multiplies by Y", switchable), Estimate (rounding,
  spread, per-person fee, note), and Each [design]'s prices (search by name, opening that piece's price part: base price and
  amounts, the same controls as P1).
- **R2. Check first.** Every change is checked before it is saved: POST `/owner/edit/catalog/check` with the edits; the
  Worker applies them to a copy of the draft, runs the site's own checks (`validateSite`, which holds the existing price
  check: `validatePricing`, `validateCatalogLinks`) and prices every piece under the old and new table (`priceImpact`).
  The answer: problems in plain words, the impact ("This changes the price of N [designs]" and up to 12 lines), and the
  visitor price of the piece in view.
- **R3. Refused in plain words.** A refusal shows why ("Every 14K gold design needs an amount, because the card shows the
  first choice. Add one for Oval halo."). `src/catalog/plain-problems.ts` turns each validator sentence into owner words;
  a sentence it does not know (a client's own check) shows with its file names taken out. Save stays off until it passes.
- **R4. Warn, never block, on many prices.** A change that moves the price of 10 or more pieces shows a warning box (the
  existing warnbox) with the count and lines, and Save reads "Change N prices". One tap more; never refused for its size.

## Bulk price asks

- **B1.** The size_up tool gains one optional key `price_change`: `{ target: "choice", group, choice, percent }` or
  `{ target: "base", percent, filter?, value? }` (every piece's base price, or only pieces with one filter value).
  `percent` is -50 to 100, as `scale_price`. Unknown ids or shapes drop the key (the ask then goes on as today).
- **B2. Say-back.** The Worker (never the AI) adds the lines: what changes ("14K gold: +5%, on its amounts and exact
  prices"), "This changes the price of N [designs].", and with 10 or more the warning words. The owner can Cancel.
- **B3. Build** (a `base` change over 10 pieces: Q1) applies the change to the draft with the same scaling as `scale_price` (extracted into
  `src/catalog/scale.ts`, used by both), as one history step, with no plan call. Rounding: whole units, or whole cents for
  amounts where the site's own check accepts cents (probed with the validator). Credits as any medium ask.
- **B4. The demo.** Try-it's sample asks gain one catalog sample on the `/blocks` catalog example (scripted, no AI).

## Rules kept

- **K1.** Publish, history, Undo and undo of a published change are the existing ones. One publish holds at most 10 pieces
  (the existing message says to publish first); the pricing table is one file whatever it changes.
- **K2.** Every Worker answer is computed from the repo's files and the draft; the browser sends edits, never prices.
- **K3.** Off by default: `editor.editMode.catalog.enabled` (false). With it off the catalog targets, routes and tiles do
  not exist, and every page is pixel-identical. With Edit mode off nothing ships, as today.
- **K4.** Try-it: the `/blocks` catalog example (60 pieces, built in code) is editable in try-it mode in local, CI and
  preview builds: `out/_try-it/catalog.json` holds its settings, pricing and pieces, and the build adds `window.HLCatalog`
  (price.ts, shown-price.ts, scale.ts and the plain field checks, type-stripped as `scripts/brand-judge.mjs` does). The
  demo's check is the plain field checks and the price function only (no site validator in the browser). Nothing is saved.
- **K5.** Sheet rules: never more than about half the phone screen, two levels, 44 px targets, keyboard and screen reader
  complete, reduced motion respected, no new dependency, mocks and the fake AI only.

## Tests

- Unit: `shown-price`, `plain-problems` (every template validator sentence has words), `scale` (the chat tool's results
  unchanged), the cents probe; a client-shaped fixture (cents amounts, `taxRate`, `carats`, `budgets`, `cartMax`) keeps
  every unknown key through piece, prices and bulk saves.
- Worker (the owner rig): tap a piece, each field, photos, hide, show, unavailable, a new draft piece, prices check
  (refusal, warning, impact), save, Undo, publish (files written, card files made), bulk say-back and Build with the fake AI,
  flag off is a 404. Money paths: `worker/payments`, `booking`, `gift-cards` tests untouched and green.
- Browser: the Piece and Prices screens at 390 wide (touch) and on a computer (mouse and keyboard), axe-clean; try-it on
  `/blocks/catalog`. Lighthouse and the a11y suite stay green with no threshold change.

## Builder check answers (calls made in this run)

- **Q1. Bulk base prices and the cap.** Base prices live in each piece's file, and one publish writes every file through
  GitHub in one Worker request (the Worker's subrequest limit), so K1's 10 pieces per publish stays. A `base` price change
  that would touch more than 10 pieces is said back with the count and offered to Huston Logic ("Send this to Huston Logic",
  words filled in); 10 or fewer apply as B3. A `choice` change is one file (`pricing.json`) whatever it moves: no cap.
- **Q2. By hand.** Amounts are in `pricing.json`, so re-pricing the amounts of 40 pieces is one publish; changing the base
  price of 40 pieces is four publishes (the existing message). Intended.
- **Q3. A piece save that changes its base price and its amounts** is one history step holding two edits (the item's
  `/price` and `pricing.json`'s `/amounts`); the publish counts the piece once and the pricing file once.
- **Q4. `shownPrice`** is today's `cardPrice` logic (`src/components/hl/catalog-data.ts`) moved to the import-free module;
  the client's tax formula appears only in the port note. The client-shaped fixture tests that unknown keys survive.
- **Q5. Cents probe.** Each check or save asks the site's `validatePricing` whether an amount of 0.5 passes on a copy of
  the table; whole units when it is refused (the template), whole cents when it passes (the jewelry site).
- **Q6. Unavailable pieces** stay in the gallery, filters, counts, the price impact and "Visitors see"; only the quote is
  refused. Client carts are the port note.
- **Q7. New piece.** The form asks for name, one photo with its words, description and a price (range or "Price on
  request"); filters are optional. Those are the collection's own rules, so a draft always passes the check, and "Show on
  the site" needs nothing more.
- **Q8. The demo sample ask** is "Raise every small size price by 5%" (the `/blocks` example is pottery: `size` /
  `small`, a multiplier, so the cards' prices move; it has no metal group).

## Amended 2026-12-20 (PR 2 review)

- **A1. A piece's option groups are the owner's.** The non-goal on `options` is dropped: a new jewelry design must get its
  metal and stone prices without Huston Logic. The Piece screen's Prices part lists the table's option groups as tick
  boxes (`/options`, 0 to 4, table order) and shows a row per choice for every group the piece uses, empty where it has
  no amount yet; options and amounts save as one step through the check. A new piece starts with the groups at least
  half the live pieces use. The site's own checks still refuse amounts for a group the piece does not use, in plain words.

## Left to the builder

Exact control layout inside each screen (follow the Business and Looks screens), names of internal functions, the order of
sections in the Prices screen, and the copy of buttons not quoted here (listed in each PR as copy to approve).
