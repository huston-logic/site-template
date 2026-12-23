Needs your eyes: no change to AGENTS.md, CLAUDE.md, package.json or README. One thing to know: until this merges, on a live site every plain button on the owner page (`/owner`) is refused with "That form didn't come from this page." That covers Publish and Discard on a waiting change, Withdraw, Undo, Rename and Remove an upload, and the "connect an AI app" yes. It has been so since the owner page got its forms; the tests did not show it because the test rig wrote the browser's headers itself. Edit mode on the page is not affected (it posts another way). No owner-facing words changed.

Owner note: none

## What changed

- `worker/editor/owner-routes.ts`: the check that a form post came from the site's own page (`sameOriginPost`) now accepts two things: the site's own origin, as before, or `Origin: null` together with `Sec-Fetch-Site: same-origin`. Everything else is refused, as before.
- Tests: a table of every case for the check; the publish and rename routes with the headers a browser really sends; and three tests in a real browser behind a real local server: the owner page's own Remove button is accepted, and the same form posted from a page on another site, or from a sandboxed frame, is refused and removes nothing.
- The browser test rig (`tests/a11y/edit-sheet-support.ts`) no longer overwrites what the browser sent: only the test server's own origin stands for the rig's site.
- `docs/EDITING.md`, "What is protected": what the Worker accepts, in two plain sentences.

## Why

The owner page is served with `Referrer-Policy: no-referrer`, which keeps change ids and upload ids out of referrers. A browser then sends `Origin: null` with a plain form post from that page (the Fetch standard; seen in Chromium with a small local server before the fix was written). The old check wanted `Origin` to equal the site's address, so it refused every one.

`null` alone proves nothing: a sandboxed frame or another site can send it. So it is accepted only with `Sec-Fetch-Site: same-origin`, a header the browser sets itself and page script cannot. A hostile page's post arrives as `cross-site` and is refused; the new browser tests show that with real headers. A browser too old to send that header (Safari before 16.4) is still refused, as before.

Found during Edit mode build 12 by the security review of the questions card, which is made of plain forms and would not have worked without this.

## Checks

- [x] `npm run check` passes
- [ ] Required checks green on GitHub: `check`, `a11y`, `lighthouse`, `dependency-review`
- The whole browser suite, since the rig changed.
- One review pass, code and security: nothing important; the small points are in this change (the doc sentence, a test's name, the test server's error handling, the two refusal tests, the rig).
- No page, script or style a visitor gets changes: the diff is the Worker's owner routes, tests and one doc sentence.

## Placeholders and decisions

- No placeholders.
- Decision: keep `no-referrer` on the owner pages and teach the check what a browser sends, instead of loosening the referrer policy. The other way (`Referrer-Policy: same-origin`) would put change ids and sign-in request values in the `Referer` of the site's own requests.
- Only a real phone can show this on Safari: it is in the test walk for the end of build 12 (press Publish on a waiting change on `/owner`, on an iPhone).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01AZUwK2CC5U2KD1gi648JTW
