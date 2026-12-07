# Search basics enforced by code (2026-12-07)

Process run, two PRs. PR 1 (#50, docs only) added `docs/PROCESS.md` rule 19, the search brief gate. This plan is PR 2:
the checks, on branch `feat/search-checks`. Every task: test first, then code, then `npm run check:fast`.

## Task 1: duplicate titles and descriptions, vague link text (content check)

Where: `src/blocks/validate.ts` (`validatePages`, `checkField`, the menu check) and `src/collections/site-validate.ts`
(`validateSite`). `scripts/check-content.mjs` already runs both, and the editor uses the same validator, so the owner's
changes are judged the same way.

- Duplicate SEO text: among **live** page files, a title or description that equals another live page's (compared
  trimmed, inner spaces collapsed, case ignored) is a problem on the second file: `<file>: the title "<t>" is the same as
  <other file>'s; every page needs its own title so search engines can tell the pages apart.` Same for description.
  Archived pages are ignored (they are not built).
- Live posts (`kind: "posts"`, status live) join the same comparison in `validateSite`: a post whose `title` or
  `description` equals a live page's or another live post's is a problem on the post's item file. Catalog pieces are
  left out (product pages; their description is cut to 170 characters at render). Say so in a comment.
- Vague link text: a link whose whole text, after trimming, lowercasing and dropping trailing punctuation, arrows and
  `»`, is one of: `click here`, `click`, `here`, `read more`, `learn more`, `more`, `find out more`, `see more`,
  `view more`, `more info`, `more information`, `link`, `this link`, `this`, `go`. Message: `<where>: <label> "<text>"
  does not say where the link goes. Name the page or action, such as "See our services".` Applies to: a button's label
  (`action` fields), a body link's text (`Link text` in body parts, so posts are covered), and a menu label. Export the
  list as `VAGUE_LINK_TEXT` from `src/blocks/schema.ts` (import-free, next to `GENERIC_ALT_WORDS`).
- Tests: in `scripts/check-content.test.mjs` (validatePages: duplicate title, duplicate description, archived page
  ignored, vague button label, vague body link, vague menu label, "Read more about pricing" passes) and in
  `src/collections/*.test.ts` (a live post duplicating a page title; a draft post does not count).
- If the template's own pages, items or library examples fail, fix the example text; never weaken the check.

## Task 2: sameAs, and address and hours for a staffed location (structured data)

- `src/settings/business.ts`: two optional keys. `listings`: a list of up to 6 `https://` links to the business's
  listings (Google Business Profile, Yelp, Bing Places and the like), label "Listing links" / "Listing link"; refuse
  anything not `https://`. `staffedLocation`: `true` or `false`, label "Staffed location"; `true` only when customers can
  visit the address during the opening hours with someone there (launch checklist D9). With `true`, at least one
  address line without a `[[placeholder]]` is required. Add both to `KEYS` and `BUSINESS_LABELS`; add
  `"listings": []` and `"staffedLocation": false` to `src/content/business.json`. Tests in
  `src/settings/business.test.ts`. Check the editor's change list (`worker/editor/change-list-documents.ts`) names the
  new keys in plain words, and that its tests pass.
- `src/lib/organization-jsonld.ts` (stays import-free): input gains `sameAs?: string[]`, `address?: string[] | null`,
  `hours?: Record<weekday, "closed" | { opens; closes }> | null`. Output: `sameAs` (https links only, no placeholder,
  de-duplicated, in order: social first, then listings) when any is left. When `address` has usable lines, `@type`
  becomes `LocalBusiness` (a kind of Organization), `address` is `{ "@type": "PostalAddress", streetAddress: lines
  joined with ", " }` and, when hours are set, `openingHoursSpecification` groups days with equal times:
  `{ "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", ...], opens: "09:00", closes: "17:00" }` (closed days
  left out). Without a staffed location the output is exactly what it is today. Tests in
  `src/lib/organization-jsonld.test.ts`.
- `src/lib/site-organization.ts`: pass `sameAs` from `business.social[].url` then `business.listings`; pass
  `address` and `hours` only when `business.staffedLocation === true`.
- Docs: AGENTS.md (the Organization JSON-LD line: sameAs from social and listing links; address and opening hours only
  for a staffed location, then the type is LocalBusiness; still no areaServed, geo, priceRange, rating or review),
  `docs/LAUNCH-CHECKLIST.md` D4, `docs/EDITING.md` "Business details" (the two new fields).

## Task 3: `npm run check:search <domain>` (launch checklist D1 to D4)

New `scripts/check-search.mjs`, modelled on `scripts/check-redirects.mjs` (exported pure helpers, an injectable
`fetchImpl`, a `main(argv, io)` returning the exit code, timeouts, no dependency). Takes one argument: a domain
(`example.com`) or an origin (`https://example.com`; `http:` allowed for local tests). Prints one `PASS`/`FAIL` line per
item with the reason, then `N passed, M failed`. Exit 0 all pass, 1 a failure, 2 bad arguments.

- D1: `/robots.txt` is 200; the `User-agent: *` group does not disallow `/`; a `Sitemap:` line points to
  `<origin>/sitemap.xml`; the homepage response has no `X-Robots-Tag` containing `noindex` and no
  `<meta name="robots" content="...noindex...">`.
- D2: `/sitemap.xml` is 200 and lists at least one `<loc>`; every `<loc>` is on the origin; when run in a repo with
  `src/lib/routes.ts`, the listed paths equal `indexableRoutes` (missing and extra paths named). Expected routes are
  injectable for tests (`options.expectedRoutes`); outside a repo say "not compared".
- D3: every sitemap URL returns 200 and has exactly one `<link rel="canonical">` whose href is that URL (trailing
  slash ignored except on `/`). At most 4 requests at a time.
- D4: the homepage has exactly one `application/ld+json` script; it parses; `@type` is `Organization` or
  `LocalBusiness`; `name` is set; `url` is the origin. No other sitemap page has an Organization or LocalBusiness
  script, and no script anywhere has `aggregateRating` or `review`.
- Tests: `scripts/check-search.test.mjs` starts a `node:http` server on `127.0.0.1`, port 0, serving fixture responses
  (a passing site, then one broken case per item), and never touches the network.
- `package.json`: `"check:search"` (same `node --disable-warning=...` prefix as the others). Run as
  `npm run check:search -- example.com`.
- Docs: `docs/LAUNCH-CHECKLIST.md` D1 to D4 proof column names `npm run check:search -- <domain>`, and section 2 gets a
  short "D1 to D4 check" entry; AGENTS.md `scripts/` list and the Checks block; README command list if it has one.

## Task 4: the main search phrase in the copy deck (done by Opus after merging `main`)

`docs/website-plan.md`: each B page gets a `Main search phrase: [[...]]` line, and the header note says each page's
SEO title and description are written from it. CLAUDE.md Site build bullet: one line saying the same.

## End

One review (review-code, review-security), fixes, `npm run check`, merge `main`, PR with "Needs your eyes", auto-merge.
STATUS.md is PR 2's last commit, after merging `main`.
