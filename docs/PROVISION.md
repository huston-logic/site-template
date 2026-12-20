# Set up a new client site with one command

This page explains `npm run provision`. It sets up the accounts for one new client site: the GitHub repository, the
Cloudflare Worker's pieces, the contact and editor settings and the secrets a script can handle. It is written for
someone who has not done this before. Each step says what it does and why.

The full design, with the table of every step and who does it, is `docs/superpowers/specs/2026-12-20-provision-design.md`.

## 1. What it does

- One command, `npm run provision`, does the per-site steps a script can do with your own GitHub and Cloudflare sign-ins.
- It is a **dry run** by default: it reads and prints a plan, and changes nothing. Add `--apply` to do the work.
- Each step checks what exists and creates only what is missing, so it is **safe to run again**.
- It **stops before money and DNS**: no zone, no DNS record, no Workers Builds connection, no paid plan, no merge.
- `--check` looks at an existing site and changes nothing. It prints what is set, what is missing and the next step. It also reports the account's Workers plan (section 10): client sites need Workers Paid (`docs/HOSTING.md`).

## 2. Before the first run (once per Mac)

1. **Node 22.19 or newer.** Node is the program that runs the scripts. Check with `node --version`.
2. **npm 10.** npm is the package manager. Use it through `npx --yes npm@10.9.9` so you do not change the Mac's global npm.
3. **git.** git keeps the code history. Check with `git --version`.
4. **The `gh` CLI.** `gh` is GitHub's command-line tool. Install it, then run `gh auth login` and sign in with your
   normal GitHub account.
5. **This template, checked out, with its packages installed.** In the template folder, run:
   ```
   npx --yes npm@10.9.9 ci
   ```
   `ci` installs the exact versions in `package-lock.json`.
6. **Let git use `gh`'s sign-in.** Run this once, so git pushes use the same sign-in as `gh`:
   ```
   gh auth setup-git
   ```

## 3. Make the Cloudflare token

A **token** is a password that a program can use. It is limited to what you allow. Cloudflare calls it an API token.
The **scope** of a token is the list of things it may do. Keep the list short.

1. Sign in to the Cloudflare dashboard.
2. Click your profile picture (top right), then **My Profile**.
3. Click **API Tokens**, then **Create Token**, then **Create Custom Token**.
4. Name the token `provision (Mac)`.
5. Add these permissions. Each one is an **Account** permission unless it says otherwise. The reason is in brackets.
   - Workers Scripts: Edit (the Worker's secrets and its workers.dev name)
   - Workers KV Storage: Edit (the two KV storage areas the editor uses)
   - Workers R2 Storage: Edit (the private upload bucket)
   - Access: Apps and Policies: Edit (the sign-in page for `/owner`)
   - Access: Organizations, Identity Providers, and Groups: Read (reads the sign-in team and the one-time-code login)
   - Turnstile: Edit (the human check on the contact form)
   - Account Settings: Read (reads the account's basic details)
   - Zone: Zone: Read, with Zone Resources set to "All zones from an account". This only reads whether the domain is
     active. It never changes DNS.
6. Under **Account Resources**, pick Huston Logic's account only.
7. Client IP filtering is optional. If you add it, use your home IP.
8. Set **TTL** (how long the token lasts) to an end date about 90 days from today.
9. Click **Continue**, then **Create Token**. Copy the token now. Cloudflare shows it only once.
10. Copy the **Account ID** too. It is on the Workers & Pages overview page, on the right side.

To let `--check` read the account's Workers plan, the token also needs Account > Billing > Read. It is optional: without it
the plan line says `unknown` and every other line still works.

For `--check` alone, make a second token with the Read version of the same permissions. It is enough for a quick look,
and it is safer.

Permission names are as of December 2026. If the dashboard names differ, pick the nearest match and tell Claude, so this
page can be corrected.

## 4. Make the GitHub token

1. Sign in to GitHub. Click your profile picture, then **Settings**.
2. Scroll down to **Developer settings**, then **Personal access tokens**, then **Fine-grained tokens**.
3. Click **Generate new token**.
4. Name it `provision (Mac)`. Set the expiration to 30 days.
5. Set **Resource owner** to `huston-logic`. The organisation may first have to allow fine-grained tokens: in the
   organisation's Settings, open Personal access tokens and allow them.
6. Under **Repository access**, choose **All repositories**. The command creates a new repository, and it must reach it
   straight away.
7. Set these **Repository permissions**. Leave everything else at No access, including Workflows and Secrets.
   - Administration: Read and write (creates the repository, the ruleset, auto-merge and Dependabot alerts)
   - Contents: Read and write (the branch and the register file)
   - Pull requests: Read and write (opens the site's pull request)
   - Issues: Read and write (the `owner-request` label)
   - Metadata: Read-only (set automatically)
8. Set this **Organization permission**:
   - Administration: Read-only (finds the editor App's installation)
9. Set this **Account permission**:
   - Watching: Read and write (watches the new repository)
10. Click **Generate token**, then copy it.

Permission names are as of December 2026. If the names differ, pick the nearest match and tell Claude.

If `gh` is already signed in with your normal login, the command works without this token. The token is the choice with
smaller permissions.

## 5. Put the tokens in this Terminal window only

The tokens must not go in a file, a chat, a pull request or a log. Put them in the Terminal window for this run. They
disappear when the window closes.

Run these three lines, one at a time, in the template folder:

```
read -s CLOUDFLARE_API_TOKEN && export CLOUDFLARE_API_TOKEN
read -s GH_TOKEN && export GH_TOKEN
export CLOUDFLARE_ACCOUNT_ID=<your account id>
```

- `read -s` reads a value without showing it. Paste the token and press Return. Nothing appears while you paste.
- `export` makes the value available to the commands you run next in this window.
- Replace `<your account id>` with the Account ID you copied.

## 6. Your first dry run

Run:

```
npm run provision -- --site <repo-name>
```

Use the name you want for the new GitHub repository, for example `acme-plumbing-site`.

The command asks you questions. Each has a default. The answers are: the repository name; public or private; the domain;
the Worker name (default: the repository name); the business name; the owner's email addresses; where contact form
answers go (a Google Sheet, or the Pipeline app with its address); the site's email and scheduler address (both
optional); and whether the site has the editor. If it does: the GitHub App's slug (optional), uploads, Edit mode (the default is yes), the
ask box and the sign-in link. The ask box and uploads default to no.

The answers are saved to `out-provision/<repo-name>/answers.json`. That folder is git-ignored, so it is not committed.
This is the one thing a dry run writes, and its first line says so. The file holds no secrets. The command refuses an answers file that holds anything that looks like a secret.

Then the command prints three lists:

1. **Already there.** What exists now.
2. **Would do.** What `--apply` would create.
3. **Left for you.** Numbered steps only you can do, such as adding the zone or creating the GitHub App.

The plan's site pull request line says whether Edit mode will be on (for example "editor on, Edit mode on"). If the editor and Edit mode are on and uploads are off, "Left for you" has this step: "Edit mode is on, but photos by tapping need uploads, which are off: set them up when the client wants to change photos." Answer `editMode: false` in the answers file to keep Edit mode off.

Nothing has changed yet. Read the lists before you go on.

## 7. Apply

Run:

```
npm run provision -- --site <repo-name> --apply
```

The command does these things in order. Each one checks first and does only what is missing.

1. **Check the tools and the tokens.** It checks the Mac's tools, your GitHub sign-in and the Cloudflare token. A failure
   stops the run and tells you the fix.
2. **GitHub.** It creates the repository from the template, turns on auto-merge, creates the "Protect main" ruleset,
   the `owner-request` label, the watch setting and Dependabot alerts.
3. **Register.** It adds the site's row to `docs/HOSTING.md`, which holds the rate-limit ids, and opens a pull request on
   this template repository for it.
4. **Cloudflare reads.** It reads the workers.dev name, whether the zone is active, the team name, the one-time-code
   login, and whether R2 storage is on.
5. **Cloudflare creates.** It creates the Turnstile widget (the human check), the two KV storage areas, the upload bucket
   and its 31-day cleanup rule, and the sign-in page for `/owner`. The sign-in page is made only when the zone is
   active.
6. **The site's pull request.** It writes the values into `site.config.ts`, runs `npm run sync:config`, runs the checks,
   commits, pushes and opens the pull request. The pull request says "Needs your eyes: none" and "Owner note: none".
   It stages only `site.config.ts` and the files `sync:config` writes. If the site folder holds any other changed or new
   file, it stops and names the file (names only) and commits nothing.
7. **Secrets.** Once the Worker exists (Workers Builds made it), it sets each secret the site needs. If the site folder has
   no `node_modules`, it first runs `npx --yes npm@10.9.9 ci` there, and it runs the site's own Wrangler, never one it
   downloads on the way. If that Wrangler is missing, it stops and tells you to run that install. The Turnstile
   secret and the GitHub App key come from files and steps already done. Every other secret is a hidden prompt. Paste
   the value and press Return. Nothing shows while you paste. An empty answer skips that secret for now.
8. **The summary.** It prints what is done, what was already there, and the numbered "Left for you" list. Each item says
   which section of `docs/EDITING.md` or `docs/SECRETS.md` to follow.

Where the secret values come from:

- **Sheet web-app address and shared secret** (`SHEET_WEBHOOK_URL`, `SHEET_WEBHOOK_SECRET`): the address comes from the
  Apps Script deploy in the client's Sheet. The shared secret is a long random text you make up. See `docs/SECRETS.md`.
- **Pipeline intake secret** (`INTAKE_SECRET`): a long random text you make up. The Pipeline app copy must hold the same one.
- **Service account key** (`GOOGLE_SERVICE_ACCOUNT_KEY`, `GOOGLE_SHEET_ID`): the key is a `.json` file from Google Cloud;
  give its path. The Sheet ID is between `/d/` and `/edit` in the Sheet's address.
- **GitHub App key** (`GITHUB_APP_PRIVATE_KEY`): the `.pem` file GitHub made for the App; give its path, then delete the
  file. See `docs/EDITING.md`, steps a and b. Give only a path. If you paste the key itself, the command refuses it with
  "That did not look like a file path; nothing was kept", and it never prints what you typed.
- **Anthropic key** (`ANTHROPIC_API_KEY`): from Huston Logic's workspace, needed only when the ask box is on.
- **Resend key** (`RESEND_API_KEY`) and the other names: `docs/SECRETS.md`.

## 8. Run it again

Run the same command again after:

- a failure (the summary names the step that failed and the error code)
- a "Left for you" step you finished, such as the zone becoming active, Workers Builds creating the Worker, or the
  GitHub App being made

Most sites need two or three runs. The command skips everything already done.

## 9. What it never does

- It never adds a zone, a DNS record, a custom domain or a route.
- It never connects Workers Builds.
- It never turns on R2 storage, Cloudflare Images or Zero Trust. It checks them and tells you if they are off.
- It never creates a ruleset or a CodeQL rule on a private repository. Those need a paid GitHub plan.
- It never buys anything, changes a plan, sends an email or merges a pull request.
- It never prints a secret, writes one to a file, or puts one in a commit or a pull request.
- It never lets Wrangler edit `wrangler.jsonc`. Around each Wrangler call it checks the file. If the file changed, it puts
  the file back and stops. The bindings are written by `npm run sync:config` only.

## 10. Check an existing site

To check a site that is already set up, run:

```
npm run provision -- --check ../huston-tech-website
```

The path is the other site's checkout, next to this one. The command changes nothing. It prints one line per item:
`set`, `missing` or `unknown`. An `unknown` means the command could not read that item. For each `missing` item it
prints the next step.

**The Workers plan line.** Every client site runs on the Workers Paid plan, because the Free plan allows only 50 outside
calls per request and Edit mode can pass that (`docs/HOSTING.md`, "Workers plan"). The line is one of three:

- `set  Workers plan: Workers Paid`: the account has a Workers Paid subscription.
- `MISSING  Workers plan: Workers Free: no Workers Paid subscription on this account`: a warning, not a failure. Nothing
  is changed. The next step says client sites need Workers Paid.
- `unknown  Workers plan: unknown: this token cannot read the account's subscriptions`: the token may not read the plan.
  The permission that would let it is Account > Billing > Read. Any other failure prints `unknown` alone.

The plan itself is chosen in the Cloudflare dashboard by Grant, because it costs money. The script never changes it. It
prints only the plan name, never the token or Cloudflare's raw answer.

Preview secrets are listed as "check by hand". To see their names, run `npx wrangler preview base-config secret list` in that
site's folder. It shows names only, never values.

## 11. Confirm on the first real run

The Cloudflare endpoints and the token permission names were written without a live check. The GitHub token's permission
names were not checked either. So the first real run is the test.

- If a line shows `unknown`, or a permission name in step 3 or 4 does not match the dashboard, copy that line to Claude.
  The line holds no secret. Never paste a token, a key or a secret into chat.
