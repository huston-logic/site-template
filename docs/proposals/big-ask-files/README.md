# Big builds: proposed workflow (not active)

`big-ask.yml.proposed` is the GitHub Actions workflow that would start a big build (design: `docs/superpowers/specs/2026-12-13-edit-mode-big-asks-design.md`, B2 to B4). Nothing here runs: it is a proposal, and `.github/workflows/` is an owner-only path, so Claude cannot copy it in.

The editor's side is switched off as well: `editor.editMode.ai.bigAsks.perMonth` is 0, and the Worker answers 404 on the big routes even above 0 until a real build runner is wired in. Only a mock runner exists today (`worker/editor/edit-mode/ask/big-build.ts`), used by the tests.

## To use it (owner only, after the real runner exists)

1. Replace both `@[[PIN_TO_COMMIT_SHA]]` placeholders with the actions' commit SHAs, as the other workflows do. The placeholder is not a valid reference, so the workflow cannot run until you do.
2. Copy the file in your own terminal: `cp docs/proposals/big-ask-files/big-ask.yml.proposed .github/workflows/big-ask.yml`
3. Run `node .claude/hooks/selftest.mjs` (the last line must say `All N passed`), then stage, commit and open the pull request.
4. In the repository settings set the variables `EDITOR_BOT_LOGIN` (the editor App's `<slug>[bot]`) and `BIG_ASKS` (`on`), and the Actions secret `ANTHROPIC_API_KEY`. Install the Claude GitHub App on the repo.
5. A `big-ask-scope` check (the change-scope lane for `build/` branches) must exist and become required, after 5 clean runs and a proof pull request, before any build is accepted. That is a ruleset change and a new check: both are yours.

Never give the action `GITHUB_TOKEN` as its token: pushes made with it start no checks.

## What the agent can and cannot do

The agent step has `ANTHROPIC_API_KEY` in its environment, so it is given no `npm run` tool: a script it ran could read that key. It can read, edit, write files, commit, push only to `build/*` (`git push origin HEAD:refs/heads/build/*`) and open the pull request. The checkout does not keep the token (`persist-credentials: false`). Nothing runs `npm run check:fast` before the pull request: the pull request's required checks (`check`, `a11y`, `lighthouse`, `dependency-review`, CodeQL and, once it exists, `big-ask-scope`) are the gate, and they run with no secrets.
