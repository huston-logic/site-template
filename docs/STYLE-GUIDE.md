# [[CLIENT_NAME]]: Design System (style guide)

> Template skeleton. Fill every `[[placeholder]]` per client. The `human-touch-design` skill, the `scan-src` hook and
> the code comments read this file by section number, so keep the headings and numbers. Version: [[VERSION]].

## 1. Direction
[[DIRECTION: what this design replaces, the feeling, what it is not]]

## 2. Color
[[PALETTE: every token name, hex value and use; AA contrast pairs checked]]
Contrast pairs: every foreground and background pair the design uses is listed in src/brand/contrast-pairs.ts; a brand change must pass all of them.
Approved colors for the owner's Style screen (Edit mode) go in `approved` in src/content/brand.json: up to 8 brand and 8 accent colors, lower-case `#rrggbb`; only Huston Logic edits them.

## 3. Typography
[[TYPE: fonts (loaded through next/font only), scale, weights, line heights]]
Fonts come from the curated list in src/brand/fonts.ts; the chosen fonts are in src/content/brand.json. The design uses weights 400 to 700 for display and body and italic 400 for the accent, and only those faces load (DESIGN_FACES in src/brand/fonts.ts).

## 4. Space, shape, depth, grid
[[SPACING_SHAPE_DEPTH_GRID: container width, gutters, radii, shadows]]

## 5. Layout: the Home first screen
[[FIRST_SCREEN: measured layout at 1440 × 900 and 390 × 844]]

## 6. Signature elements
[[SIGNATURE_ELEMENTS: logo mark use, recurring motifs]]

## 7. Components
[[COMPONENTS: one subsection per component, with states]]

## 8. Line art and icons
[[ICONS]]

## 9. Motion
[[MOTION: one focal animation per page, timing tokens, reduced-motion behavior]]

## 10. Responsive
[[RESPONSIVE: breakpoints and what changes]]

## 11. Accessibility (WCAG 2.2 AA; the `a11y` check)
[[ACCESSIBILITY]]

## 12. Performance budget (the `lighthouse` check: 90 or higher on mobile, all four categories)
[[PERFORMANCE]]

## 13. Banned
[[BANNED: patterns this design never uses]]

## 14. Acceptance check
[[ACCEPTANCE: the list to pass before calling the design done]]
