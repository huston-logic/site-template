# Build 13: two workflow files for Grant

Proposals, not in force. Both paths are owner-only, so they are copied by hand. Nothing in build 13 needs them: the proof that an
owner's change cannot fail a check already runs inside the required `check` and `lighthouse` jobs (`docs/PROCESS.md`, rule 21).

| File here | Goes to | What it adds |
| --- | --- | --- |
| `busy-owner.yml.proposed` | `.github/workflows/busy-owner.yml` (new) | Lighthouse on every page of the site as a busy owner leaves it, in a job of its own. The required `lighthouse` job audits the four heaviest, because it has 15 minutes. It reports and never blocks. |
| `ci.yml.proposed` | `.github/workflows/ci.yml` | An owner's own publish runs only the page scans in the `a11y` job. |

## Why the second one is safe, and what it saves

An owner's publish holds content only. The browser specs that test the editor run on the site's snapshot, which that content is not
part of, so on such a pull request they repeat what passed when the code merged. Leaving them out is the longest wait an owner has now:
each shard builds the site twice and runs the whole suite. Three things must be true before they are left out: the branch starts with
`change/`, the site editor's own GitHub App opened the pull request (its login is exactly the repository variable `SITE_EDITOR_BOT`; any
other App's pull request, and every one while the variable is not set, runs the whole suite), and the scope check (`scripts/check-change-scope.mjs --ci`) finds
nothing but content. If the scope check finds code, the job fails.

The job names stay, so the "Protect main" ruleset does not change. No threshold, axe rule or required check changes.

## Copying them

For `ci.yml`, first add the variable: on GitHub, Settings, Secrets and variables, Actions, Variables, New repository variable, name
`SITE_EDITOR_BOT`, value the `editor.github.botLogin` of `site.config.ts` (it ends in `[bot]`). It is a name, not a secret.

```bash
cp docs/proposals/build-13/busy-owner.yml.proposed .github/workflows/busy-owner.yml
```

Never copy the whole `ci.yml.proposed`: every site's `ci.yml` is its own (its number of `a11y` shards, a job added since), and its checks are
required. Open both files in an editor and change only the `a11y` job of the site's `.github/workflows/ci.yml`, in three places:

1. in its checkout step, under `with:`, add the line `fetch-depth: 0` and the comment above it;
2. copy the whole step "Content only (an owner's publish)", with its comment, to the same place: just before the step "Accessibility scan";
3. in the step "Accessibility scan", add the two lines `env:` and `A11Y_GROUP: ...`.

`ci.yml.proposed` was made from the template's `ci.yml` of 27 December 2026. The older proposal
`docs/proposals/content-fast-lane.md` (scan only the pages a change touches) still stands beside this one, but its copy of
`site.a11y.spec.ts` is from before the change that made that spec ask nothing of a particular page: take the idea, not the file.
