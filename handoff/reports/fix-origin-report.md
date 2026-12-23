# Owner page Origin fix: review points applied

Worktree: `/home/user/site-template/.claude/worktrees/agent-ad324a3aeafca307e`
Branch: `worktree-agent-ad324a3aeafca307e` (the fix 4b07a3d merged by fast-forward, then one commit). Not pushed.
Commit: `5e89ff8` "test(editor): a real browser's hostile form is refused; the rig passes real origins through"

## Changes per item
1. `docs/EDITING.md`: the overstated sentence is replaced with plain sentences. One deliberate narrowing of the requested wording: "A **plain form post from** a browser too old to send `Sec-Fetch-Site` (Safari before 16.4) is refused". The Worker still accepts the site's own origin with no `Sec-Fetch-Site`, so "such a browser is refused" would be untrue for its `fetch` posts.
2. `worker/editor/owner-routes.test.ts`: test renamed to "a POST needs the site's own Origin, or null with the browser's same-origin mark, a form body and at most 8 KB".
3. `tests/a11y/owner-page.spec.ts`, `serveOwner`: try/catch answering 500 with the error message; each POST records `status` (500 on a throw); the upload setup asserts 200 (moved into a `rigWithUpload()` helper the three tests share); the expectation includes `status: 200`.
4. Two new tests: a no-referrer page on `127.0.0.1`, and a sandboxed `srcdoc` frame there. Both copy the real remove-confirm form's action and inputs (escaped with `attr()`), and check the confirm form is still offered afterwards. Both servers close in `finally`.
5. `tests/a11y/edit-sheet-support.ts`, `routeOwner`: as specified (`sec-fetch-site` deleted again for all requests; for non-GET/HEAD the test server's origin or none becomes `RIG_SITE`, `null` and foreign origins pass through, `sec-fetch-site` is the sent value or `same-origin`).

## What the browser really sent (Chrome for Testing 159, mobile and desktop projects)
| Test | Origin | Sec-Fetch-Site | Worker answer |
|---|---|---|---|
| Real owner form | `null` | `same-origin` | 200, "Removed" |
| No-referrer page on another site | `null` | `cross-site` | 403, "Not allowed" |
| Sandboxed frame | `null` | `cross-site` | 403 (from the server's record) |

No assertion was adjusted to fit.

## Commands
- `npm ci`: 705 packages added (npm reports 7 high severity audit findings; not looked into, no dependency changed).
- `npm run check:fast` (before the commit): passed; content and design checks passed, worker/script tests `fail 0`.
- `npm run build`: passed.
- `PW_PORT=4837 PW_CHROME=/usr/bin/google-chrome PW_NO_CAP=1 npx playwright test tests/a11y/owner-page.spec.ts --trace off --reporter=list`: `70 passed (40.5s)`.
- `npm run check` (after the commit): passed.
- Whole suite, same env, `--trace off --reporter=line`: exit 0, `126 skipped`, `844 passed (20.4m)`, no failed or flaky. Log: `/tmp/claude-0/s/141306131677/scratchpad/fix-origin-full-suite.log`.

## Concerns
- Real-browser evidence is Chromium only; Safari and Firefox were not run.
- The docs say "another site"; the Worker also refuses `same-site` (a sibling subdomain).
