# One-command site setup (`npm run provision`): design

Date: 2026-12-20. Grant's brief of 20 December (an autonomous process run). Status: built in this run, mocks only.

## Intent

Setting up a new client site's accounts should take one command and a few answers, not an afternoon of dashboards.
Grant's time is the limit on how many sites he can run, and almost every "Needs Grant" item in `docs/STATUS.md` is a
setup step. The command runs on Grant's Mac with his own Cloudflare and GitHub sign-ins. It does what a script can do,
and for everything else it says exactly what is left and in what order.

## Goals

- G1. `npm run provision` (in `scripts/provision/`) does every per-site step a script can do with Grant's sign-ins.
- G2. Safe by design: a dry run by default (it prints the plan and changes nothing); `--apply` does the work; it can be
  run again after a failure and skips what already exists; it stops before anything that costs money or touches DNS.
- G3. `npm run provision -- --check <site folder>` changes nothing: it reads an existing site and lists what is set, what
  is missing and the next step for each. First real use: hustonlogic.com.
- G4. A secret is typed by Grant (hidden) or read from a file he names, and handed straight to Wrangler. It is never
  printed, logged, written to a file or put in a pull request.
- G5. `docs/PROVISION.md` explains it click by click for an entry-level reader, with the two sign-in tokens and their
  smallest permissions.
- G6. The lessons of 19 December are built in: R2 enabled check, Wrangler never edits `wrangler.jsonc`, editor-on builds
  list the owner's pages.

## Non-goals

- No change to the security model: one GitHub App per site, one bucket per site, one Access application per site. The
  sharing question (section 6) is answered as a recommendation only.
- No DNS: no zone is added, no record is written, no nameserver is changed. No custom domain, no Workers Builds
  connection, no purchase, no plan change. No email is sent.
- Not the content of a site (copy, pages, AGENTS.md wording). Not the tracking IDs (ads come later; `docs/TRACKING.md`).
- Not merging: the command opens the pull request; Grant (or the usual auto-merge) merges it.

## Anti-goals (a failure even if it works)

- A secret appears anywhere but Wrangler's stdin: on screen, in a log, a file, an answers file, a commit or a PR.
- Wrangler rewrites `wrangler.jsonc` (it offers to add a new bucket or namespace; the answer is always no, because
  `npm run sync:config` writes the bindings).
- A run spends money or changes DNS without Grant's hands.
- `--check` changes anything.
- A test calls a real account.

## Constraints

- Node 22 only, no new dependency (section 8). Plain `.mjs` like the other scripts, with tests that
  `npm run test:scripts` runs (section 7).
- GitHub through the `gh` CLI's REST calls (`gh api`), the same as the rest of the repo. Cloudflare through its REST API
  with `CLOUDFLARE_API_TOKEN` (Wrangler reads the same variable), plus Wrangler for `secret put` only.
- Tests run against mocked GitHub and Cloudflare (an injected `io` object). This run never calls a real account.

## 1. Every per-site manual step, and who does it

"Script" means `npm run provision -- --apply` does it with Grant's sign-ins. "Script, value from you" means the command
asks and passes the value on. "Your hands" means it truly needs Grant (or the client): a browser-only click, another
company's account, money, DNS or a judgment. The command prints each "your hands" row as a numbered "Left for you" list.

### Repo and GitHub (`docs/pipeline/client-onboarding-checklist.md` 0 and 1; `docs/EDITING.md` f)

| Step | Who | Why |
|---|---|---|
| Worker name, domain, repo name, public or private, form destination, owner emails, which features | Script, value from you (the answers) | Decisions; asked once, saved (no secrets) for the next run |
| Mac ready: Node 22.19+, npm 10, git, `gh` signed in, Wrangler | Script (checks first, stops with the fix) | Read-only checks |
| Create the repo in `huston-logic` from this template | Script | `POST repos/huston-logic/site-template/generate` |
| Copy Gate 1, Gate 2, `engines`, `.gitignore` | Script | Included: the template copy has them |
| Client `AGENTS.md` and `CLAUDE.md` wording | Your hands (a site-build run) | Content and judgment |
| First PR so the workflows run | Script | The provision PR is that PR |
| "Protect main" ruleset | Script | `POST repos/<o>/<r>/rulesets` with `docs/ruleset-protect-main.json` |
| Ruleset on a **private** repo, CodeQL rule on a private repo | Your hands | Needs a paid GitHub plan (Team, Advanced Security): money, so the command stops there |
| Dependabot alerts on; CodeQL default setup off | Script (turns alerts on; reads default setup) | `PUT .../vulnerability-alerts`; `GET .../code-scanning/default-setup` |
| Allow auto-merge | Script | `PATCH repos/<o>/<r>` |
| `owner-request` label | Script | `POST .../labels` |
| Watch the repo (All activity) | Script | `PUT .../subscription` |
| Check promotion (5 runs and a proof PR per check) | Not needed | A repo made from the template runs the template's proven workflows unchanged (judgment call, section 9) |

### Cloudflare (checklist 2 and 3; `docs/EDITING.md` c, d, h to k; `docs/HOSTING.md`)

| Step | Who | Why |
|---|---|---|
| Add the domain as a zone; nameservers at the registrar | Your hands (and the client) | DNS |
| Email Routing off; old DNS records copied | Your hands | DNS |
| Connect Workers Builds (Create, connect the repo) | Your hands | A dashboard-only GitHub authorisation |
| Worker name and rate-limit ids in `wrangler.jsonc` | Script | Written into `site.config.ts`, then `sync:config` |
| Reserve the next rate-limit ids in `docs/HOSTING.md` | Script | A pull request on this template repo |
| Turnstile widget (Managed, apex plus `<sub>.workers.dev`) | Script | `POST accounts/<id>/challenges/widgets`; site key into `site.config.ts` |
| `TURNSTILE_SECRET_KEY` | Script | Straight from the widget answer to Wrangler, never shown |
| `OAUTH_KV` and `EDITOR_KV` namespaces | Script | `POST accounts/<id>/storage/kv/namespaces`; ids into `site.config.ts` |
| R2 enabled on the account | Your hands, once per account | Needs a payment card in the dashboard; the command checks first and says so plainly |
| Uploads bucket `<workerName>-uploads` and its 31-day rule | Script | `POST .../r2/buckets`, `PUT .../r2/buckets/<b>/lifecycle` |
| Cloudflare Images available | Your hands, once per account | Dashboard look; no stable read call |
| Zero Trust organisation (team name) | Your hands, once per account | Choosing a plan; the command reads the team name |
| Access application for `<domain>/owner`, One-time PIN, allow list = owner emails | Script, once the zone is active | `POST accounts/<id>/access/apps`; the AUD tag into `site.config.ts` |
| Passkeys and a one-month session | Your hands | Decision 1 of build 9 (Needs Grant 55) |
| Workers subdomain | Script (reads) | `GET accounts/<id>/workers/subdomain` |
| Preview URL works; rollback practised; custom domain; `www` redirect and its `AAAA` record | Your hands | Looks, DNS |

### The editor (`docs/EDITING.md` a, b, e, g; the ask box; the sign-in link)

| Step | Who | Why |
|---|---|---|
| Create the GitHub App (five permissions, no webhook, this repo only) | Your hands | GitHub creates Apps in a browser (section 6 proposes the manifest flow for later) |
| App ID, installation id, bot login | Script, value from you (the App's slug only) | `GET apps/<slug>` gives the ID; `GET orgs/<org>/installations` the installation; the bot login is `<slug>[bot]` |
| `GITHUB_APP_PRIVATE_KEY` | Script, value from you (the `.pem` path) | Read from the file, piped to Wrangler; production only. The command reminds you to delete the file |
| Editor block, `enabled`, `signInLink`, Edit mode, uploads, ask box flags | Script | Written into `site.config.ts` from the answers; `enabled` is set only when every editor value is known |
| Anthropic workspace, spend limit and key | Your hands | Another company's account, and money |
| `ANTHROPIC_API_KEY` | Script, value from you | Hidden prompt, production only |
| Test it (sign in, connect the AI app, one change, uploads from a phone) | Your hands | The real proof |

### Mail, form and the rest (checklist 4 to 12; `docs/SECRETS.md`; `docs/TRACKING.md`; `docs/LAUNCH-CHECKLIST.md`)

| Step | Who | Why |
|---|---|---|
| Workspace MX, SPF, DKIM, DMARC; Resend domain and its records | Your hands | DNS |
| Resend open and click tracking off; Resend API key | Your hands | Another account |
| `RESEND_API_KEY` | Script, value from you | Hidden prompt, production and preview |
| Sheet, Apps Script deploy and its properties (or the service account) | Your hands | Google, in the client's account |
| `SHEET_WEBHOOK_URL`, `SHEET_WEBHOOK_SECRET`, `GOOGLE_*`, `INTAKE_SECRET` | Script, value from you | Hidden prompt; the names follow `wrangler.jsonc`'s `secrets.required` after `sync:config` |
| `siteEmail`, `schedulerUrl` | Script, value from you (optional answers) | Not secrets |
| `decisionsConfirmed`, placeholders, `_headers` origins | Your hands (the build) | Content |
| Uptime monitor; end-to-end form test; Search Console, Bing, Business Profile | Your hands | Other accounts, real mail |
| Stripe, PayPal, booking calendars (C8 to C19) | Your hands | Money and the client's accounts |
| GA4, Google Ads, Meta Pixel (`docs/TRACKING.md` 1 to 11); report readers | Your hands | Other accounts; later, not at setup |
| Handoff guide and walkthrough (E1 to E3) | Your hands | With the client |

About 30 of the per-site steps above become the script's; the "your hands" list for a new site drops to: the zone and
DNS, Workers Builds, the GitHub App's creation, the outside accounts (Resend, Google, Anthropic, uptime) and the
tests. The once-per-account steps (R2, Images, Zero Trust) are checked every run and reported only when missing.

## 2. Approaches

1. **One Node script with an injected `io` (chosen).** GitHub through `gh api`, Cloudflare through REST `fetch`, Wrangler
   only for `secret put`. Every external effect goes through one object, so tests replace it with fakes and the same
   plan code serves the dry run, `--apply` and `--check`.
2. **Wrangler for everything Cloudflare.** Simpler to read, but Wrangler cannot make Access applications or Turnstile
   widgets, and its `kv namespace create` and `r2 bucket create` offer to edit `wrangler.jsonc` (the 19 December
   lesson). Rejected.
3. **Terraform or Pulumi.** Proper state and drift, but a new tool and dependency for one person's Mac, and its state
   file would hold secrets. Rejected.

## 3. The command

```
npm run provision -- --site <repo-name>            # dry run: reads, prints the plan, changes nothing
npm run provision -- --site <repo-name> --apply    # does it; safe to run again
npm run provision -- --check <path to a site checkout>
```

Options: `--answers <file>` (a JSON file of answers, no secrets), `--dir <folder>` (where the new repo is cloned;
default `../<repo-name>`), `--org <org>` (default `huston-logic`).

**Answers** (asked once, in plain words, with defaults; saved to `out-provision/<repo>/answers.json`, git-ignored, and
read back on the next run): repo name, public (default) or private, domain, Worker name (default the repo name),
business name, owner emails, form destination (`sheet` with `apps-script`, `sheet` with `service-account`, or
`pipeline` with its URL), site email (optional), scheduler URL (optional), editor yes or no, and if yes: the GitHub
App's slug (optional, it may not exist yet), uploads, Edit mode, the ask box, the sign-in link. An answers file that holds
a key that looks like a secret (`secret`, `token`, `key`, `password`, a `.pem`) is refused.

**Order of `--apply`**, each step "check, then do only if missing":

1. Preflight: tools and versions; `gh api user`; `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` set and the token
   verifies (`GET user/tokens/verify`). A failure stops the run with the fix.
2. GitHub: repo from template; auto-merge; ruleset; label; watch; Dependabot alerts; CodeQL default setup read.
3. Register: the site's row in `docs/HOSTING.md`. If a row for this Worker name exists (on `main`, or on the open
   branch `provision/hosting-<worker>`), its ids are reused; otherwise the "(next new site)" ids are taken, a row is
   added, the next row moves on by three, and a PR is opened on this template repo.
4. Cloudflare reads: workers subdomain, zone status, Zero Trust team, the One-time PIN login method, R2 enabled.
5. Cloudflare creates: Turnstile widget; KV namespaces (titles `<worker>-oauth`, `<worker>-editor`); bucket and rule;
   Access application (only when the zone is active, the team exists and One-time PIN is on).
6. The site PR: clone (or reuse `--dir`), branch `chore/provision`, write the values into `site.config.ts`, run
   `npm run sync:config`, install with npm 10, `npm run check:fast`, commit, push, open the PR ("Needs your eyes:
   none", "Owner note: none"). If `main` already holds every value, no PR. If the PR is open, a new commit on its branch.
7. Secrets: only once the Worker exists (Workers Builds made it). For each name in the clone's `wrangler.jsonc`
   `secrets.required` that is not yet set: the Turnstile secret from step 5, the App key from its file, otherwise a
   hidden prompt (an empty answer skips it for now). Production with `wrangler secret put`; previews with
   `wrangler preview base-config secret put`, except the production-only names (`GITHUB_APP_PRIVATE_KEY`,
   `ANTHROPIC_API_KEY`, `TRY_IT_ANTHROPIC_API_KEY`).
8. The summary: done, already there, and "Left for you", numbered, each with the doc section to follow.

**Stops.** The run never adds a zone, a DNS record, a custom domain or a route; never connects Workers Builds; never
turns on R2, Images or Zero Trust; never creates a ruleset or CodeQL rule on a private repo; never merges. Each one is a
"Left for you" line, and the steps that need it wait for the next run.

**Rerun after failure.** Every step is "read, then create only what is missing", named so it can be found again (repo
name, ruleset name, label, KV titles, bucket name, widget name, Access app name and domain, branch names). A failure
stops the run with the step's name and Cloudflare's or GitHub's error code and message (never a request body); the next
run starts again from the top and skips what is done.

## 4. `--check <site folder>`

Reads the site's `site.config.ts` and `wrangler.jsonc` from a local checkout and asks GitHub and Cloudflare. Only reads:
its `io` refuses any method but GET (and Wrangler is not run), so a bug cannot change anything. It prints one line per
item, `set`, `missing` or `unknown` (could not read), and for each `missing` the next step, in plain words:

- GitHub: repo, ruleset with the four checks and the CodeQL rule, auto-merge, `owner-request` label, watching, Dependabot alerts.
- Register: a `docs/HOSTING.md` row (this template's) with the same ids as the site's config.
- Cloudflare: the Worker; each `secrets.required` name set in production (names only); Turnstile widget for the site key
  with the domain and the workers.dev host; zone active; with the editor on, the KV ids exist, the Access app for
  `<domain>/owner` with the config's AUD and an allow list equal to `ownerEmails`, the workers subdomain matches; with
  uploads on, R2 enabled, the bucket exists and has the 31-day rule.
- Preview secrets are listed as "check by hand" with the Wrangler command: Cloudflare has no read call for them that
  this run could confirm.

## 5. Secrets

- Prompts read with echo off (raw mode, `*` not even shown); the value lives in one variable, is written to Wrangler's
  stdin and dropped. Wrangler's own output is never printed: the command prints a fixed line ("RESEND_API_KEY set for
  production").
- Child processes get no secret in their arguments or environment (`ps` would show them). The Cloudflare token is passed
  by the environment the user already set.
- Errors print the step name, the HTTP status and the API's error code and message only.
- Tests feed a known fake secret through every path and assert it appears in no output, no file, no commit, no PR body.

**The `wrangler.jsonc` guard.** The command never runs Wrangler's create commands. Around every Wrangler call it hashes
`wrangler.jsonc`; if the hash changed, it puts the file back, stops, and says so.

## 6. Sharing across sites (recommendation only; nothing changes in this run)

**GitHub App: one for the organisation, installed per repo, or one per site (today).**
One organisation App is one key. That key can mint a token for every repo it is installed on, so if it ever leaked,
every client site could be changed by whoever holds it. One App per site keeps a leak to that one site. The cost of one
per site is the setup: about ten browser clicks per site. **Recommendation: keep one App per site**, and later remove the
clicks with GitHub's App manifest flow (the command opens a page, Grant presses Create, GitHub hands the App's ID and key
straight back to the command, and the key goes straight to Wrangler). That keeps the small blast radius and removes most
of the work.

**Uploads bucket: one with a folder per site, or one each (today).**
A Worker's bucket binding opens the whole bucket; it cannot be limited to a folder. With one shared bucket, a bug in one
site's Worker could read or delete another site's uploads, and the 31-day rule and the 200 MB cap would be shared
too. R2 charges by storage and requests, not by bucket, so one bucket each costs nothing more. **Recommendation: keep
one bucket per site.** The same reasoning keeps KV namespaces, Access applications and Turnstile widgets per site; the
only shared things stay the account-wide ones (R2 on, Images, Zero Trust, Workers Paid).

## 7. Files

- `scripts/provision.mjs`: arguments, answers, the run (dry, apply, check), the summary.
- `scripts/provision/io.mjs`: the real `io` (`gh api` via `execFile`, Cloudflare `fetch`, Wrangler with stdin, git,
  npm, hidden prompt). The only file that touches the outside world.
- `scripts/provision/steps.mjs`: the steps, each `{ id, title, area, read(state), apply(state) }`, and the plan.
- `scripts/provision/config-edit.mjs`: writes values into `site.config.ts` text, one exact line each, refusing a
  pattern that does not match exactly once.
- `scripts/provision/register.mjs`: reads and updates the `docs/HOSTING.md` table.
- `scripts/provision/check.mjs`: `--check`.
- Tests: `scripts/provision-*.test.mjs` (the `test:scripts` glob is `scripts/*.test.mjs`), with a fake `io`.
- `docs/PROVISION.md`; `.gitignore` gains `/out-provision/`; `package.json` gains the `provision` script.

## 8. Dependencies

None. Node 22's `fetch`, `node:child_process`, `node:readline` and `node:crypto` are enough.

## 9. Calls made in this run (Grant can overrule)

- The full "Protect main" ruleset (four checks and CodeQL) is applied to a new repo at once, not `check` alone with
  promotion later: the workflows are the template's, already proven by #26 to #32.
- The command opens the site PR but does not queue its merge; the first CI run on a new repo is worth a look.
- KV titles `<worker>-oauth` and `<worker>-editor`, so two sites never share a title.
- `editor.enabled` is written `true` only when every editor value is known; otherwise the known values are written and
  it stays `false`, and the next run finishes it.
- Rate-limit ids are taken from the register's "(next new site)" row on `main`; two runs for two sites at the same time
  could pick the same ids until the first register PR merges (rare; the second PR would conflict in `docs/HOSTING.md`).
- Cloudflare endpoints and token permission names are written from Cloudflare's API as of late 2026 and could not be
  read from the cloud session (its network blocks developers.cloudflare.com). `docs/PROVISION.md` marks them to confirm
  on the first dry run; an unexpected answer is reported as `unknown`, never guessed.
- The second 19 December a11y failure (the logo-then-name Style test on hustonlogic.com) was not caused by the editor
  (that site's STATUS: it fails the same with the editor off, cause unproven, and that site's test differs from the
  template's, which passes in CI). Nothing is changed for it here; the route fix is ported (its own PR), with the same
  gap found for the owner's notes pages.

## 10. Left to the builder

Message wording, the exact table layout of the summary, how the hidden prompt is drawn, and the internal shape of the
fake `io`, within the rules above.
