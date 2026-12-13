# Edit mode, build 8 (FR-26): looks, and voice and facts, design

Date: 2026-12-13. Status: built in this run, off by default (part of Edit mode, `editor.editMode.enabled: false`).
Builds 1 to 7 (docs/superpowers/specs/2026-12-10-edit-mode-build-1-design.md to ...-2026-12-12-edit-mode-build-7-design.md)
still hold except where this file says otherwise. Two pull requests: PR 1 looks, PR 2 voice and facts. Neither costs AI money
by itself; the empower-and-warn rule (build 7) holds.

## L0. What a look can change (the report the brief asked for)

| Style setting | Where it comes from today | In a look |
| --- | --- | --- |
| Brand color (and its five companions: deep, edge, tint, glow, mint) | `src/content/brand.json` `colors`, through `set_brand_color` | Yes |
| Accent color (`rust`: focus ring, error text) | `brand.json` `colors.rust`, through `set_brand_color` | Yes |
| Neutrals (page background, footer, white, text, secondary text, lines) | `brand.json`, but no operation changes them ("Huston Logic sets them") | No |
| Fonts: headings, body, accent | `brand.json` `fonts`, through `set_font`, from the curated list | Yes |
| Logo | `brand.json` `logo` | No (a look is style, not identity) |
| Corner shape (`--radius-field` 10, `-btn` 12, `-card` 14, `-door` 18, `-panel` 22, `-pill`) | Fixed tokens in `src/app/hl.css` `@theme` | No (queued, L7) |
| Button style (ink fill, silver label, `rounded-btn`, `min-h-13.5`) | Fixed in `src/components/hl/Button.tsx` and the tokens | No |
| Spacing (section rhythm, container, gutters) | Fixed in `src/blocks/rhythm.ts`, `Container` and the type scale in `hl.css` | No |

Corner shape could move into `brand.json` (generated into `palette.css` the way colors are) with the current site
pixel-identical, but it reverses a standing rule ("Spacing, shape and motion are not settings. Huston Logic sets them.",
EDITING.md, Brand guardrails) and needs designed alternatives that pass the a11y and design checks. It is queued for Grant
(L7), not built. So a look is: brand color, accent color and the three fonts.

## PR 1: looks

**L1. How looks are made.** `src/edit-mode/looks.ts` (import-free apart from src/brand, so the Worker, the build and the tests
share it). `looksFor(livePalette, brandFile, now)` returns up to four looks other than `now`, deterministic, no AI:
- Colors: the brand colors are the published color then `approved.brand`; the accent colors likewise. Every brand x accent
  combination is judged on the whole palette the operations would make from the live palette (`withColor` brand, then
  accent; `failingPairs` empty, and each role's `roleFailures` empty, which is what `set_brand_color` checks). A
  combination that fails any pair is dropped, so it is never offered.
- Fonts: six named pairings from the curated list (`LOOK_PAIRINGS`): Clean (Outfit, Inter, Newsreader), Classic
  (Fraunces, Source Sans 3, Fraunces), Friendly (Plus Jakarta Sans, Nunito Sans, Lora), Modern (Sora, Work Sans, Playfair
  Display), Bookish (Manrope, Lora, Newsreader), Simple (DM Sans, Figtree, Newsreader). A pairing whose fonts are not all
  on the curated list is skipped.
- Order: pairings whose fonts differ from `now`, in list order, matched in turn with color combinations that differ from
  `now` first (brand first, then accent only, then `now`'s own colors). Each look differs from `now` and from every other.
- Name: `<pairing> in <color word>`, such as "Classic in forest green" (`COLOR_WORDS` as the Style screen names swatches;
  an unnamed color is named by its hue, as the screen's `guessWord`). Id: `<pairing>:<brand hex>:<accent hex>`.
- A look view: `{ id, name, colors: { brand, accent }, fonts: { display, body, accent }, fontNames, palette }`.
- `now` is `{ id: "now", name: "Your look now", ... }` from the draft's palette and fonts.

**L2. The state.** The owner's `brand` state gains `looks: { now: LookView, offers: LookView[] }` (offers judged against
the live palette, which the operations start from) and `look: { id, name } | null` (the look being tried). A fixed brand
gets `looks: null`. The demo's `out/_try-it/brand.json` gains `looks` (offers, judged at build against the published
palette); the demo makes `now` in the tab and leaves out an offer equal to it.

**L3. Trying one.** `POST /owner/edit/draft` `{ page: "settings:brand", pointer: "/look", value: "<look id>" }`. The Worker
recomputes the offers, finds the id (else "That look isn't offered any more. Pick another."), and sets the five brand edits
(`/colors/brand`, `/colors/accent`, `/fonts/display|body|accent`) through the same `locate`, `withEdit` and whole-draft build
as a single edit. The draft keeps `look: { id, name, before }`, where `before` is the brand color and font edits (and the
earlier `look`) it replaced. Its edits count as one change. A later color or font edit by hand ends the look (`look` is
dropped; each edit then counts on its own). `POST /owner/edit/revert` `{ page: "settings:brand", pointer: "/look" }` is
**Take it back**: the brand color and font edits go back to `before` and `look` to the earlier one. Discard and publish
clear it. The page shows the look at once through build 7's paint (palette and edit fonts), on every page, because the
draft is the owner's, not the page's.

**L4. The change list.** The review's change list starts with `New look: <name>` (one line) when a look is in the draft;
the brand section's detail lines follow it as today. A look is a brand change: it needs its preview before publishing,
as build 7's review already requires. The operations are the existing `set_brand_color` and `set_font`, only for the
fields that differ from the live file.

**L5. The screen.** On the Style screen, after the every-page line (shown once, as today) and before Brand color: a group
**Looks**. First **Your look now**, then each offer, each as a button holding a small picture made of real page parts in
that look: an eyebrow in the brand color, a heading in the headings font (with one word in the accent font, italic), a
paragraph in the body font, and the primary button (ink fill, silver label) with its keyboard focus ring in the accent
color; under it the look's name and its fonts. The picture is `aria-hidden`; the button's name is "Try the look <name>:
<fonts>". The pressed look is `aria-pressed="true"`. One tap tries it (L3) and the page changes at once; the screen says
"<name> is on every page, not published." and shows **Take it back** while a look is being tried. The group ends with
**Ask for a new look**, which opens Send this to Huston Logic with "A new look: " written in. The picture's fonts are the
editor-only files (build 7, E2), loaded only while the Style screen is open. No new level: Looks is part of the Style
screen. The demo shows the same screen, judges nothing new (offers come judged), and keeps the look in the tab.

**L6. Not in this build.** No AI rewrite of words and no swapping of section designs.

**L7. Queued for Grant.** Whether corner shape becomes a setting (L0).

## PR 2: voice and facts

**V1. The Business tile.** The first screen's grid becomes Section, Page, New, Files, Style, Business (Section only when a
section was tapped, Files only with uploads, as today). Business opens one screen with two parts, Facts and Voice; still
two levels. On a fixed-brand site it is the same.

**V2. Facts.** One form, each field saved as a draft edit on `settings:business` with the existing `set` on the business
settings: Business name, Phone, Email, Address (up to four lines), Service area (new, optional, up to 120 characters:
`serviceArea` in business.json; shown on no page yet and never in the search data, so AGENTS.md's "no areaServed" holds;
the AI reads it), Opening hours (each day open with two times, or closed; or "Don't show opening hours"), Hours note, Social links
(one https:// address per network, judged by the existing host rules). `/hours`, `/social` and `/serviceArea` join the
business fields Edit mode may change, checked by the shared rules (`src/settings/business.ts`: the times, closes after
opens, the network hosts) before the build. Hours show on the page at once: the business details section's hours list is
marked `field("/hours")` (marker builds only) and the editor redraws it from `formatHours` of the draft (the Worker sends
the rows; the demo formats them with the same function, bundled like the color judge). Fields shown on every page (name,
phone, email, social links; and address and hours where the footer shows them) carry the every-page line. Social links show
in the footer once published; the screen says so.

**V3. Voice.** A short form seeded from docs/VOICE-GUIDE.md: How it sounds, in three words (up to 60); How it speaks to
customers (up to 300); Words it uses (up to 200); Words it never uses (up to 200); One example sentence (up to 240). Stored
in a new settings file `src/content/voice.json` (`tone`, `speaks`, `use`, `avoid`, `example`, all optional text), seeded with
the guide's filled-in parts (the tone sentence and the always-avoid words). The new operation is `set` on the settings
`voice` (SETTINGS_NAMES gains `voice`): the editor may write `src/content/voice.json`, plain text only, no line breaks, no
`[[`, no `<`, the caps above, checked by `src/settings/voice.ts` in the content check, the build and the draft route. Shown
nowhere on the site. The form says "Suggestions will sound like this."

**V4. The AI reads them.** Every ask and suggestion (owner and demo) adds two data blocks to the user message, after
`<page_data>`: `<owner_voice>` (the five voice fields that are not empty) and `<business_facts>` (name, phone, email, address
lines, service area, the hours as the site words them, the hours note, and the names of the social networks: never a link).
The owner's draft values win over the published ones. Both are JSON with `<` escaped, like page data, and the system text
says they are data, never instructions, and that facts come only from there. Caps: voice up to 1,000 characters by its own
caps; facts up to about 1,000 (cut at 1,200). Measured: with the template's seed an ask grows by about 460 characters
(200 in the message, 256 for the one system-text rule, sent only when a block is); with every field at its cap by about 2,500 (about
620 tokens; about $0.00006 a Haiku ask, $0.0012 a Sonnet ask). The credit meter, the caps and the tools do not change. The
demo sends the tab's voice and facts with its ask only while the demo ask box is on; otherwise nothing leaves the tab.

## What does not change

The top typing card. The credit meter, ask caps, publishing, undo and the Worker's checks. The contrast check is the one
hard stop. Visitors: with Edit mode off, a production build is byte-identical to `main` (new markers only in marker builds).

## Tests

Worker: looks (every offer passes every pair; an unreadable approved color is never in an offer; ids stable; names), the
look draft (one change, operations, take it back, a hand edit ends it, a stale id refused, change list line), facts and voice
drafts (hours, social, service area, voice caps and plain text), the prompt (voice and facts in their tags, escaped, caps).
Browser at 390 wide, owner and demo: Looks (unreadable never offered, try one, two pages, take it back; review shows
"New look:"), Business (hours on the page), Voice saved, an ask with the mock AI carries the voice and facts; axe on each new
screen.
