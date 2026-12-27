# Build it for me: what you set up (nothing here is active)

"Build it for me" lets a site's owner ask for a new kind of section and get a preview to accept or drop, about 40 minutes later. The
site's side is built and switched off (`editor.editMode.ai.bigAsks.perMonth` is `0`). The three files beside this one are the GitHub
side. They are proposals: they do nothing until you copy them in, because Claude may not write in `.github/workflows/`.

Do this once for each site you want it on, in this order. About ten minutes. The site's editor and its ask box must be working first.

## What it costs

About **$2 to $5 a build**. That is the design's estimate, not a measurement: nobody has run one yet. At 2 a month for one site, about $10
a month at most. A build that fails can still cost something, because the assistant worked before it failed.

## The steps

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

`BIG_ASKS` is the off switch on GitHub's side: change it to `off` and no build can start.

**4. Copy the three files in (3 minutes).** In your own terminal, in the site's folder, on a new branch.

Two of the tools they use are named by a placeholder, because Claude could not look up their exact versions. A commit SHA is the
fingerprint of one exact version, so nobody can swap the tool under you. These two commands print them (the first word of the line; if two
lines come back, use the one that ends in `^{}`):

```bash
git ls-remote https://github.com/anthropics/claude-code-action "refs/tags/v1*"
git ls-remote https://github.com/actions/download-artifact "refs/tags/v*"
```

Take the newest version that is at least 7 days old, then put the two fingerprints in where it says `PASTE`:

```bash
sed -e "s/\[\[CLAUDE_CODE_ACTION_SHA\]\]/PASTE/" -e "s/\[\[DOWNLOAD_ARTIFACT_SHA\]\]/PASTE/" docs/proposals/big-ask-files/big-ask.yml.proposed > .github/workflows/big-ask.yml
sed -e "s/\[\[CLAUDE_CODE_ACTION_SHA\]\]/PASTE/" -e "s/\[\[DOWNLOAD_ARTIFACT_SHA\]\]/PASTE/" docs/proposals/big-ask-files/design-review.yml.proposed > .github/workflows/design-review.yml
cp docs/proposals/big-ask-files/ci.yml.proposed .github/workflows/ci.yml
```

If `ci.yml` has changed since 27 December 2026, do not run the last command: copy only the job `big-ask-scope` from the end of the proposed
file to the end of yours. Then run `node .claude/hooks/selftest.mjs` (the last line must say `All N passed`), and tell Claude the files
are in place; Claude commits them and opens the pull request.

You should see two new checks on that pull request, **big-ask-scope** and **design-review**, both green within a minute or two. They have
nothing to do on an ordinary pull request.

**5. Turn it on for the site.** Ask Claude for a pull request that sets `bigAsks: { perMonth: 2, selfServe: false }` in `site.config.ts`.
Leave `selfServe` at `false`.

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

If it stops at "Queued" for more than a few minutes: `BIG_ASKS` is not `on`, `EDITOR_BOT_LOGIN` does not match, or `big-ask.yml` is not on
the main branch yet. If it says "Couldn't finish", the email says why.

**7. After five clean pull requests, make the two checks required.** Repository **Settings**, **Rules**, **Rulesets**, **Protect main**,
**Require status checks to pass**, **Add checks**: `big-ask-scope` and `design-review`. As with every new required check, first open one
pull request made to fail (CLAUDE.md, "Protect main").

**8. After the first ten builds, across all your sites.** If you would have merged them all as they were, set `selfServe: true` on a site:
**Accept** then puts the build live by itself. Do step 7 first. With `selfServe` on, the editor will not call a build ready until
`big-ask-scope` has passed too.

**You do not need the Claude GitHub App.** The earlier design did. Now the assistant gets the workflow's own token, which can only read,
and the site's editor App opens the pull request.

## To turn it off

Set the variable `BIG_ASKS` to `off` (no build can start), or `perMonth` to `0` (nothing about it is shown or answered).

## Who can do what

| Part | Has the key | Can push | Runs what the assistant wrote |
|---|---|---|---|
| `begin`, `failed` (labels only) | no | no | no |
| `write` (the assistant: reads and edits files, no commands) | yes | no | no |
| `generate` (the section list in `docs/`) | no | no | yes |
| `publish` (the fence, then the branch) | no | yes | no |
| The pull request's checks | no | no | yes |
| `design-review` (looks at pictures) | yes | no | no |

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
| Cloudflare builds a preview for a branch pushed with a workflow's own token | not checked |
| `acceptEdits` keeps file edits inside the checkout | not checked (the docs say it of commands only); only three folders leave the job either way |
| `Read(//proc/**)` as a deny rule keeps the assistant from its own environment | not checked; the key is also searched for in what it wrote |
| `gh issue view` and `gh label create` work with the permissions named | not checked |
| What a build costs and how long it takes | not measured |
