# Build it for me: what you set up

"Build it for me" lets a site's owner ask for a new kind of section and get a preview to accept or drop, about 40 minutes later. The
site's side is built, and on in every site made from the template now (an older site needs step 0). It stays hidden until GitHub's side is there: the owner sees no
button and no word about it. The four `.proposed` files beside this one are GitHub's side. They do nothing until you copy them in, because
Claude may not write in `.github/workflows/`.

Do this once for each site, in this order. About ten minutes. The site's editor and its ask box must be working first, with
`editor.workersSubdomain` and `editor.github.botLogin` set in `site.config.ts` (`npm run check:config` says so if one is missing).

**What proves the setup.** One of the files, `big-ask-ready.yml`, runs on every change to `main` and makes a check named **big-ask-ready**. The
site's editor reads that check, and shows the offer only while it is green. Each step proves one thing:

| Step | What it proves |
|---|---|
| (before any step) | `BIG_ASKS` is `on`. If it is not, the check is skipped: nothing is red, and the offer stays hidden |
| The site editor's App is named | `EDITOR_BOT_LOGIN` is set |
| It is the App in the site's settings | `EDITOR_BOT_LOGIN` equals `editor.github.botLogin` in `site.config.ts`. A build starts only for that App |
| There is a key | `ANTHROPIC_API_KEY` is set |
| The key can pay for the model the builds use | One tiny real message to that model works: the key is right, its workspace can pay, and it may use the model |

If a step fails, the check is red and its log has one line that says what is wrong. It never prints a value. After you fix a variable or the
key: **Actions**, **big-ask-ready**, **Run workflow**.

## What it costs

About **$2 to $5 a build**. That is the design's estimate, not a measurement: nobody has run one yet. At 2 a month for one site that is
about $10 a month if every build succeeds. A build that fails is not counted against the owner's 2, but it has still cost something, so
starts have a limit of their own: 2 more than the month's builds, 4 in all here, about $20 a month at the very most by the same estimate. The
workspace's spend limit in step 1 is the real maximum, and every site that uses that workspace shares it.

The proof's test message costs a small fraction of a cent on each change to `main`.

## The steps

**0. Is it on in this site? (1 minute.)** Open the site's `site.config.ts` and find `bigAsks`. It must say `perMonth: 2` (1 to 10). A site made before
27 December 2026 says `perMonth: 0`, which is off for good, and nothing below would make the offer appear. Ask Claude for a pull request that
sets `bigAsks: { perMonth: 2, selfServe: false }`. `npm run check:config` says so while the ask box is on and this is 0. The site must also have the
template's code of build 13: `scripts/change-report.mjs` knows `--changed-pages`.

**1. Make a key just for this (Anthropic, 2 minutes, once for all your sites).**
A key is a password a program uses to call the AI. Its own workspace keeps its bill apart and gives it its own limit.
- Open <https://platform.claude.com>. Go to **Settings**, **Workspaces**, **Create workspace**. Name it `Site builds`.
- In that workspace open **Limits** and set a monthly spend limit, for example $50.
- Open **API keys**, **Create key**, name it `site-builds`, and choose the workspace `Site builds`. Copy the key. It is shown once.
- (Not checked: the exact menu names on that site can change.)

**2. Give the key to GitHub (1 minute).**
- On the site's repository on GitHub: **Settings**, then on the left **Secrets and variables**, **Actions**, the tab **Secrets**, **New
  repository secret**.
- Name: `ANTHROPIC_API_KEY`. Secret: paste the key. **Add secret**.
- You should see `ANTHROPIC_API_KEY` in the list. GitHub never shows its value again. It goes nowhere else: not in the site, not in
  Cloudflare, not in a chat.

**3. Set two repository variables (1 minute).**
Same screen, the tab **Variables**, **New repository variable**, twice:

| Name | Value |
|---|---|
| `EDITOR_BOT_LOGIN` | the editor App's name with `[bot]` after it: copy `editor.github.botLogin` from the site's `site.config.ts` |
| `BIG_ASKS` | `on` |

**4. Copy three files in (2 minutes).** In your own terminal, in the site's folder, on a new branch. `cp` copies a file as it is; there is
nothing to fill in.

```bash
cp docs/proposals/big-ask-files/big-ask.yml.proposed .github/workflows/big-ask.yml
cp docs/proposals/big-ask-files/big-ask-ready.yml.proposed .github/workflows/big-ask-ready.yml
cp docs/proposals/big-ask-files/design-review.yml.proposed .github/workflows/design-review.yml
node .claude/hooks/selftest.mjs
```

The last line must say `All N passed`. Then tell Claude the files are in place; Claude commits them and opens the pull request. It has one new
check, **design-review**, green within a minute or two: it has nothing to do on an ordinary pull request. On a build it looks at pictures of the pages the build changed, before and
after. A build needs that check to
become ready, so without `design-review.yml` the offer stays hidden too.

The tools these files use are named by a commit SHA, the fingerprint of one exact version, so nobody can swap a tool under you. The version
is written beside it.

**5. Merge it, and wait.** Within about ten minutes of that pull request merging, the offer appears by itself. You should see
**big-ask-ready** with a green tick under **Actions**. If it is red, open it: one line says what is wrong. Fix that, then **Actions**,
**big-ask-ready**, **Run workflow**. The offer follows within about ten minutes.

**6. One real test (about 40 minutes, mostly waiting).** On a site that is not a client's, signed in as the owner:
1. Open the editor, tap **Quick changes**, and type: "a section that shows three prices as cards". The answer says what it understood, and
   under it is **Build it for me**, with what it uses.
2. Press it. On GitHub, under **Issues**, there is a new issue with the label `big-ask`. Under **Actions**, the run **big-ask** has started,
   and a little later the issue has the label `big-ask-running`.
3. You can close the editor. Some 10 to 30 minutes later (a guess) the issue says `big-ask-built`, and within 5 minutes more there is a pull request called
   "build: ...", opened by the site's editor App.
4. When its checks are green you and the owner each get an email. In the editor, the bar says "Your build: ready to look at". Open the
   preview, then press **Accept**.
5. The editor says "Sent to Huston Logic for a final look", and the pull request has the label `owner-accepted`. Look at it, then merge it
   the usual way.
6. When it is live, use **Undo last change** in the editor. The section leaves the page. Its code stays, ready to be used again.

If GitHub has not started it within about 10 minutes, the editor says "Couldn't finish", nothing is counted, and the email to you says what to
check. The offer then stays hidden, even after ten minutes, until **big-ask-ready** has passed again: fix what was wrong, then **Actions**,
**big-ask-ready**, **Run workflow** (a change to `main` does it too). Any other "Couldn't finish" has its reason in the email too.

**7. Later: the two extra checks.** `big-ask-scope` is a second look, by the repository itself, at what a build changed. It is one job inside
`ci.yml`, and every site's `ci.yml` is its own, so never copy that whole file. On a new branch, open both files in an editor:

- in `docs/proposals/big-ask-files/ci.yml.proposed`, copy everything from the comment line that starts `# The fence of a build` to the end of the file;
- paste it at the very end of the site's `.github/workflows/ci.yml`, after an empty line, with the same spaces in front. Change nothing above it.

Then run `node .claude/hooks/selftest.mjs`, as in step 4, and tell Claude, who opens the pull request. After five clean pull requests, make both checks required. Repository **Settings**, **Rules**, **Rulesets**, **Protect main**,
**Require status checks to pass**, **Add checks**: `big-ask-scope` and `design-review`. As with every new required check, first open one
pull request made to fail (CLAUDE.md, "Protect main").

**8. After the first ten builds, across all your sites.** If you would have merged them all as they were, set `selfServe: true` on a site:
**Accept** then puts the build live by itself. Do step 7 first: with `selfServe` on, a build also needs `big-ask-scope` to pass, so the offer
stays hidden on a site whose `ci.yml` does not have that job (`npm run check:config` says so).

**You do not need the Claude GitHub App.** The earlier design did. Now the assistant gets the workflow's own token, which can only read,
and the site's editor App opens the pull request.

## To hide the offer

- **From the site:** ask Claude for a pull request that sets `perMonth: 0` in `site.config.ts`. It is gone when that is live, and a build that is
  going stops being looked after, so let it end or drop it first.
- **From GitHub, at once for new builds:** set the variable `BIG_ASKS` to `off`, then **Actions**, **big-ask-ready**, **Run workflow**. No build can
  start from the moment you change the variable, and the offer goes within about ten minutes of that run. An owner who presses it before then
  reads that builds aren't available and that nothing was counted. A build that is going carries on. While it is off, **big-ask-ready** is
  skipped, so nothing is red and GitHub sends no email about it.

## Who can do what

| Part | Has the key | Can push | Runs what the assistant wrote |
|---|---|---|---|
| `big-ask-ready` (sends one test message) | yes | no | no |
| `begin`, `failed` (labels only) | no | no | no |
| `write` (the assistant: reads and edits files, no commands) | yes | no | no |
| `generate` (the section list in `docs/`) | no | no | yes |
| `publish` (takes three folders out of the build, then the fence, then the branch) | no | yes | no |
| The pull request's checks | no | no | yes |
| `design-review pictures` (builds the site and photographs it) | no | no | yes |
| `design-review` (looks at those pictures, and at nothing else that job left) | yes | no | no |

What a build may change is one list, `BIG_ASK_FENCE` in `worker/editor/edit-mode/ask/big-fence.ts`. It is checked before the branch is
pushed, by the site's editor before it opens the pull request, by `big-ask-scope`, and by the editor again at the exact commit before it
says ready and before it merges.

Known limits: the section's code runs in the checks and, on Cloudflare, in the preview build and the preview Worker, like any branch's
code. After a merge its `definition.ts` is part of the site's Worker. `big-ask-scope` refuses a section that imports or uses anything it
does not need for drawing, but that is a filter, not a proof. That is one more reason for your own look at the first ten.

## What was checked, and where

Read on 27 December 2026 from `raw.githubusercontent.com`. "Not checked" means it could not be opened or has not been tried.

| Fact | Source |
|---|---|
| With a `prompt`, the action runs at once ("automation mode"), on `issues` events too; it makes no comment, no branch and no pull request of its own | `anthropics/claude-code-action`, `docs/custom-automations.md`, `src/modes/detector.ts`, `src/modes/agent/index.ts` |
| In that mode the issue's text is not given to the assistant: only the prompt is. That is why `write` fetches the issue into a file | `src/modes/agent/index.ts` ("use the user's prompt directly") |
| `branch_prefix` and `branch_name_template` name the branches of the other mode (answering @claude). In automation mode the action makes none, so the branch's name here is the workflow's own | `action.yml`, `src/modes/agent/index.ts` |
| Bots are refused unless named in `allowed_bots`; a named bot's own access is not checked | `docs/security.md`, `src/github/validation/actor.ts` |
| Given `github_token`, the action uses it and asks for no App token | `src/github/token.ts` |
| With `--permission-mode acceptEdits`, most commands are refused unless allowed; without a mode and with `allowed_bots`, the older defaults apply | `docs/faq.md`, `docs/security.md` |
| `Write` as an allow rule lets the assistant write outside the checkout, so it is not one here | `docs/security.md`, "Running code from pull requests" |
| `--json-schema` gives the answer as the output `structured_output`; it is empty when the action skips | `action.yml`, `docs/usage.md` |
| An event made with a workflow's own token starts no workflow, except that a pull request it opens waits for someone to press **Approve workflows to run** | `github/docs`, `data/reusables/actions/actions-do-not-trigger-workflows.md` |
| An event made with a GitHub App's token does start workflows | `github/docs`, "Triggering a workflow" (`content/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow.md`) |
| The checks on this repository's pull requests are named `check`, `a11y`, `lighthouse`, `dependency-review` and `CodeQL` | the check runs of its newest closed pull request, read with `gh api` |
| The two action versions: `claude-code-action` v1.0.298 (12 December 2026) has every input and the output these files use; `download-artifact` v8.0.2 (7 October 2026) has `name`, `artifact-ids` and `path`, and puts a single one asked for by id straight into `path`; `upload-artifact` v7.0.2 has the output `artifact-id` | each tag's commit, with `git ls-remote`, and its `action.yml` |
| The site editor's App can read files in `.github/workflows/` with the permissions it has | not checked |
| A check run's `app.slug` is `github-actions` for a workflow's job | the check runs of this repository's `main`, read with `gh api` |
| Cloudflare builds a preview for a branch pushed with a workflow's own token | not checked |
| `acceptEdits` keeps file edits inside the checkout | not checked (the docs say it of commands only); only three folders leave the job either way |
| `Read(//proc/**)` as a deny rule keeps the assistant from its own environment | not checked; the key is also searched for in what it wrote |
| `gh issue view` and `gh label create` work with the permissions named | not checked |
| The design review opens every picture within its turns, and can judge a section from them | not checked. `change-report.mjs` with these options was run on the template's own home page: 5 pictures of the page and 5 of the page before |
| What a build costs and how long it takes | not measured |
