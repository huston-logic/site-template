# Edit mode, build 7 (empower and warn): plan

Spec: docs/superpowers/specs/2026-12-12-edit-mode-build-7-design.md. One branch, one PR. Opus plans and reviews; Sonnet
implements (A and B in parallel worktrees, then C on top); Haiku writes the docs.

## Contract (shared by A, B and C)

State answer `brand` (owner: `brandState` in worker/editor/edit-mode/drafts.ts; demo: `tryBrandState` in
worker/editor/edit-mode/try-it/script.ts from out/_try-it/brand.json). Both give exactly this shape:

```
brand: {
  fixed: boolean,
  colors: { brand: "#rrggbb", accent: "#rrggbb" },         // after the draft
  palette: { <token>: "#rrggbb", ... },                    // after the draft
  fonts: { display: id, body: id, accent: id },            // after the draft
  fontOptions: { <role>: [{ id, name, file: "/_edit-fonts/<role>-<id>.woff2" }] },
  fontVars: { display: "--hl-outfit", body: "--font-inter", accent: "--font-newsreader" },
  logo: { src, alt, width?, height? } | null,              // after the draft; owner src "upload:<id>", demo "data:..."
  logoRules: { minWidth: 160, minHeight: 80, maxRatio: 6, altMax: 200, photoBytes },
  approved: { brand: Swatch[], accent: Swatch[] },         // published color first, then brand.json `approved`, no repeats
  swatches: { brand: Swatch[], accent: Swatch[] }          // BRAND_/ACCENT_SWATCHES minus approved
}
Swatch = { value: "#rrggbb", ok: boolean, palette?: Palette, reason?: string, nearest?: "#rrggbb" }
```

Every Swatch is `judgeSwatch(draftPalette, role, value)` (src/edit-mode/site-view.ts). The demo's brand.json holds the
same `approved`, `swatches` (judged against the published palette), `fontOptions` with `file`, `fontVars`, `logoRules`.

Draft route `POST /owner/edit/draft` on `settings:brand`:
- `/colors/brand|accent`: an unreadable value answers `{ ok: false, problems: [reason], nearest: "#rrggbb" | null }`.
- `/logo`: value `{ src: "upload:<8 chars>", alt }` or `null`. Refused with `LOGO_WORDS` sentences (missing upload, a
  PDF, too small, too tall, too wide, no description, description over 200). Becomes `{ op: "set", settings: "brand",
  pointer: "/logo", value }`; the review's `brand` flag is true for it.

`src/edit-mode/logo-rules.ts` (import-free): `LOGO_TIPS: string[]`, `LOGO_WORDS` (svg, notImage, tooSmall(w,h),
tooTall(w,h), tooWide(w,h), noAlt, altTooLong, notPhoto, missing), `logoProblem(width, height): string | null`, re-exporting
the three limits from src/settings/brand.ts. The owner's boot and the demo get the words through `brand.logoRules` plus a
`words` object, so the browser never hard-codes them.

The demo's judge: `window.HLJudge = { judge(palette, role, hex) -> Swatch }`, defined at the top of the demo layer by the
build (B). The owner's editor never needs it (the Worker judges).

Meta fields (`/title`, `/description`) carry `why` (spec E5) in the state and in refusals; the form shows it under the
counter when over the limit.

## A. Worker and shared (Sonnet, worktree)

1. `src/edit-mode/logo-rules.ts` + test. `src/settings/brand.ts`: optional `approved` (`brand`, `accent`: up to 8 `#rrggbb`
   each), validated; `src/content/brand.json`: `"approved": { "brand": ["#1e4fa3", "#1f6b3a", "#0f766e"], "accent":
   ["#9a3412", "#b91c1c"] }`; sync:config and check:content still pass; `docs/STYLE-GUIDE.md` §2 one line.
2. `src/edit-mode/site-view.ts`: `approvedSwatches(brandFile, palette, role)`, `otherSwatches(...)`, `fontOptions()` with
   `file`, `FONT_VARS` (export the role variables from src/brand/fonts.ts). `src/edit-mode/try-it-site.ts` writes the new
   fields. Tests.
3. drafts.ts: brand state per the contract; `/logo` target (locate, liveValue, setOperation, brandState logo, the upload
   record's size from the inbox); colour pre-judge with `nearest`; meta `why`; review `brand` flag counts `set` on brand.
4. service.ts: `PREVIEW_SAFETY_CAP = 50` and its words (spec E4); `dailyChangeLimit` no longer counts previews.
5. Business name (R1): `/name` in doc-fields' BUSINESS_FIELDS; Logo.tsx marks the text name (docMark + field, only in
   builds with markers, as the footer does). Tests in worker/editor/edit-mode-build7.test.ts and existing files.

## B. Fonts and the demo's judge (Sonnet, worktree)

1. `scripts/fetch-font-files.mjs --edit`: one latin woff2 per curated font per role (display and body `wght@400..700`,
   accent `ital,wght@1,400`) into `src/brand/edit-fonts/<role>-<id>.woff2` and the table `src/brand/edit-font-files.ts`
   (path, bytes, sha256). Run it (fonts.googleapis.com and fonts.gstatic.com are reachable); commit the files.
2. `scripts/finish-build.mjs`: copy to `out/_edit-fonts/` only when `editMarkersFor` or `tryItFor` is true; tests.
3. `scripts/brand-judge.mjs`: type-strips src/brand/color.ts, contrast-pairs.ts, derive.ts and `judgeSwatch` into one
   IIFE string defining `window.HLJudge`; `tryItEditorJs` puts it first in out/_try-it/editor.js. Test: the bundled judge
   equals the TypeScript `judgeSwatch` on 300 seeded colours, both roles.

## C. The screens (Sonnet, on top of A and B)

1. script.ts Style screen: per role an "Approved colors" group ("From your brand's style guide"), then "Other colors"
   and "Any color" (also in the demo: drop `noOtherColor`). Unreadable swatches show a mark and the words "Hard to read";
   tapping one, or a refusal, shows the reason and one button **Use <word> (<hex>) instead**. The outside-colors warning
   while a colour is not approved. Fonts: load `file` with FontFace, set `fontVars[role]`; Show before and Discard unset.
   Logo screen (spec E1): tips, Choose a logo file (accept PNG, JPEG, WebP, HEIC and .svg so an SVG gets its reason),
   browser checks, upload, description, save; the header's and footer's logo show it; Use my business name instead.
2. try-it/script.ts: judged swatches and `approved` from brand.json; Any color through `HLJudge`; the logo from a
   `data:` URL with the same checks; meta `why`.
3. Browser specs at 390 wide: tests/a11y/edit-mode-style.spec.ts (owner) and try-it-style.spec.ts (demo): good logo,
   SVG and too-small PNG refused with their words, font at once (computed `font-family` of a heading names the picked
   family, and `document.fonts` has it loaded), approved colour, outside colour and warning, unreadable colour and the
   one-tap shade; axe on each new screen; 44 px targets; keyboard only for one full flow.

## Then (Opus)

Merge, `npm run check`, a11y suite, production `out/` byte check against main, `report:changes -- --all`, sizes of
editor.js and the demo script, reviews (code, a11y, security), design critique of the new screens at 390, docs (Haiku:
EDITING.md rule and sections, STATUS), PR, auto-merge, watch the required checks.
