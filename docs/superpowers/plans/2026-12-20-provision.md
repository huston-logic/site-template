# One-command site setup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `npm run provision` (dry run, `--apply`, `--check <site folder>`) as the spec describes.

**Architecture:** One entry script and small modules under `scripts/provision/`. Every outside effect goes through one
`io` object (`scripts/provision/io.mjs`); tests pass a fake. The same step code serves the dry run, `--apply` and `--check`.

**Tech Stack:** Node 22 `.mjs`, `node:test`, `gh api`, Cloudflare REST v4 (`https://api.cloudflare.com/client/v4`), Wrangler.

**Spec:** `docs/superpowers/specs/2026-12-20-provision-design.md` (read it first; section numbers below are its).

## Global Constraints

- No new dependency. No real network in tests. Tests are `scripts/provision-*.test.mjs` (the `test:scripts` glob).
- A secret value never reaches a log line, a file, an argv, a child env, a commit, a PR body or an error message.
- Wrangler is run only for `secret put` and `preview base-config secret put`; `wrangler.jsonc` is hashed around each call
  and restored (and the run stopped) if it changed.
- Never: zone, DNS record, custom domain, route, Workers Builds, R2/Images/Zero Trust enablement, merge.
- `--check` and the dry run make GET calls only; `readOnly(io)` throws on anything else.
- Command style in CLAUDE.md (one plain command per Bash call); `npm run check:fast` before every commit.

## Review Focus

- An answers file holding a secret-looking key (`secret`, `token`, `password`, `apiKey`, `pem`) is refused before any call.
- Cloudflare lists are paged (`per_page=100`, follow `result_info.total_pages`); a site past the first page is still found.
- An API answer with `success: false` or a non-JSON body becomes `unknown` with its code and message, never a crash or a guess.
- A repo with the site's name that was not made from this template (`template_repository` absent or another) stops the run.
- Ctrl-C during a hidden prompt restores the terminal (raw mode off) and exits without running Wrangler.

---

### Task 1: The outside world, `io` and `readOnly`

**Files:** Create `scripts/provision/io.mjs`; Test `scripts/provision-io.test.mjs`

**Interfaces — Produces:**
- `realIo({ env, cwd }) -> Io` where `Io` = `{ gh(method, path, body?) -> Promise<{status, json}>, cf(method, path, body?) -> Promise<{status, json}>, wrangler(args: string[], { cwd, stdin? }) -> Promise<{code}>, git(args, { cwd }) -> Promise<{code, stdout}>, run(cmd, args, { cwd }) -> Promise<{code, stdout, stderr}>, readFile(path) -> string|null, writeFile(path, text), exists(path) -> boolean, ask(question, fallback?) -> Promise<string>, askSecret(question) -> Promise<string>, readSecretFile(path) -> string|null, log(line), env }`.
- `gh` runs `gh api -X <method> <path> --input -` (body on stdin, never argv) and parses stdout JSON; `cf` uses `fetch` with `Authorization: Bearer ${env.CLOUDFLARE_API_TOKEN}`; `wrangler` runs `npx wrangler ...args` with `stdin` written and its output captured and discarded (never printed).
- `readOnly(io) -> Io`: `gh`/`cf` with a method other than GET throw `Error("read-only: <method> <path>")`; `wrangler`, `git` (except `rev-parse`, `remote`), `run`, `writeFile`, `askSecret` throw.
- `guardWrangler(io, wranglerPath) -> Io`: wraps `wrangler` to hash the file before and after; on change, write the old text back and throw `Error("Wrangler changed wrangler.jsonc; it was put back. Stopping.")`.

- [ ] Tests: `readOnly` lets GET through and throws on POST, PUT, PATCH, DELETE, `wrangler`, `writeFile`; `guardWrangler` restores a changed file and throws, passes when unchanged. Run `node --test scripts/provision-io.test.mjs`, see them fail, implement, pass. Commit.

### Task 2: Writing values into `site.config.ts`

**Files:** Create `scripts/provision/config-edit.mjs`; Test `scripts/provision-config-edit.test.mjs`

**Interfaces — Produces:** `setConfigValues(text: string, values: ConfigValues) -> string`, and `readConfigValues(text) -> ConfigValues` is not needed (the run imports the file instead). `ConfigValues` (every key optional): `businessName, url, workerName, siteEmail, schedulerUrl, turnstileSiteKey, destination ("sheet"|"pipeline"), sheetWriter ("apps-script"|"service-account"), pipelineUrl, rateLimitIds {production, preview}, editor { enabled, ownerEmails: string[], teamDomain, aud, github {owner, repo, appId, installationId, botLogin}, workersSubdomain, rateLimitId, signInLink, kv {oauth, editor}, editModeEnabled, aiEnabled, uploads {enabled, bucket} }`.
- Scoped edits: find a property by its path (for example `editor` > `uploads` > `enabled`) by scanning for `<key>: {` and matching braces, then replace the one property line inside that range at depth 1, keeping any `as ...` type suffix (`null as string | null` becomes `"value" as string | null`; `[] as string[]` becomes `["a@b.c"] as string[]`). Strings via `JSON.stringify`. Throw `Error("site.config.ts: <path> not found exactly once")` when a target does not match exactly once.

- [ ] Tests on the real `site.config.ts` (read from the repo root): every key lands (write the result to a temp dir as `site.config.ts`, `import()` it, compare values); `editor.uploads.enabled` changes without touching `editor.enabled` or `editMode.enabled`; an unknown path throws; a value with a quote is escaped. Fail, implement, pass, commit.

### Task 3: The rate-limit register

**Files:** Create `scripts/provision/register.mjs`; Test `scripts/provision-register.test.mjs`

**Interfaces — Produces:** `parseRegister(md) -> { rows: {site, production, preview, editor, notes}[], next: {production, preview, editor} }` (the "(next new site)" row; editor cell's first number); `reserveIds(md, { site, workerName }) -> { md, ids: {production, preview, editor}, reused: boolean }`: a row whose site cell contains the Worker name in backticks is reused; else the next ids go to a new row inserted above "(next new site)" (`| <site> (`<workerName>`) | p | v | e | Reserved by npm run provision on <YYYY-MM-DD>. |`) and the next row moves on by 3; throws if a new id is already in any row.

- [ ] Tests on the real `docs/HOSTING.md`: next is 2004/2005/2006; reserve gives those and the next row becomes 2007/2008/2009; reserving again on the result reuses (`reused: true`, same md); a collision throws. Fail, implement, pass, commit.

### Task 4: The steps and the run (dry run and `--apply`)

**Files:** Create `scripts/provision/steps.mjs`, `scripts/provision/answers.mjs`; Test `scripts/provision-run.test.mjs`, with `scripts/provision/fake-io.mjs` (test support: an in-memory GitHub and Cloudflare keyed by method and path, records every call, a fake Wrangler that records names and stdin)

**Interfaces — Produces:**
- `answers.mjs`: `validateAnswers(obj) -> { answers, problems: string[] }` (refuses secret-looking keys; checks repo name `^[a-z0-9-]+$`, domain, emails, destination); `askAnswers(io, saved?) -> answers`; `ANSWERS_PATH(repo) = out-provision/<repo>/answers.json`.
- `steps.mjs`: `runProvision({ answers, io, mode: "dry"|"apply", templateRoot, siteDir, today }) -> Promise<{ done: string[], already: string[], wouldDo: string[], leftForYou: {text, doc}[] }>`, running the spec's section 3 order. The site PR body starts `Needs your eyes: none` and has `Owner note: none`. Secrets come from the clone's `wrangler.jsonc` `secrets.required` (parse JSONC by stripping `//` comment lines).

- [ ] Tests (fake io), one each: dry run makes no non-GET call and lists every create as `wouldDo`; apply on an empty fake creates repo, auto-merge, ruleset (body = `docs/ruleset-protect-main.json` without `id`, `node_id`, `_links`, `created_at`, `updated_at`, `source`, `source_type`, `current_user_can_bypass`), label, watch, register PR, widget, two KV, bucket, lifecycle (`expire-inbox`, 31 days), Access app with OTP and the owner emails, site PR; a second apply on the result makes zero creates; R2 answering error code `10042` leaves the bucket as `leftForYou` with "R2 is not turned on for this Cloudflare account" and no bucket call; zone pending: no Access call, left for you; private repo: no ruleset call, left for you; Worker missing (secrets list 404): no Wrangler call, left for you; Worker present: each missing name is put once for production and once for preview base config (not for the three production-only names), the Turnstile secret comes from the widget answer without a prompt; a fake secret `SECRET-CANARY-123` passed through every prompt appears in no `log` line, no `writeFile`, no `git` argv, no `gh` body; a repo of that name not made from the template stops the run. Fail, implement, pass, commit.

### Task 5: `--check`

**Files:** Create `scripts/provision/check.mjs`; Test `scripts/provision-check.test.mjs`

**Interfaces — Consumes:** `readOnly`, the fake io. **Produces:** `runCheck({ siteDir, io, templateRoot }) -> Promise<{ items: { area, name, status: "set"|"missing"|"unknown", next?: string }[] }>` covering spec section 4; `formatCheck(items) -> string`.

- [ ] Tests: on a fake complete site every item is `set`; remove the label, a secret, the bucket rule and the Access email: each is `missing` with its next step; a `cf` 500 gives `unknown`, not a throw; `runCheck` is given `readOnly(fake)` and no write is attempted. Fail, implement, pass, commit.

### Task 6: The entry, wiring and docs

**Files:** Create `scripts/provision.mjs`, `docs/PROVISION.md`; Modify `package.json` (script `provision`, same node flags as `owner-note`), `.gitignore` (`/out-provision/`), `README.md` (one line under scripts), `AGENTS.md` (the `scripts/` paragraph gains `provision.mjs`); Test `scripts/provision.test.mjs` (`parseArgs`).

- [ ] `parseArgs(argv)`: `--site`, `--apply`, `--check <dir>`, `--answers <file>`, `--dir`, `--org`; `--check` with `--apply` is an error; no `--site` and no `--check` prints usage. Test, implement, `npm run check:fast`, commit.
- [ ] `docs/PROVISION.md` (Haiku): what it does, the two tokens and their smallest permissions, the first dry run, apply, rerun, check, the "Left for you" list, what to confirm on the first real run. Commit.
