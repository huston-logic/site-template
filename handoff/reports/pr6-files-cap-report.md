# PR 6: new-files cap for one publish

Worktree: /home/user/site-template/.claude/worktrees/agent-a874cab920e72b9dc
Branch: worktree-agent-a874cab920e72b9dc (base f0a040b, fast-forward of worktree-agent-a47b7ccff42e1fd56)
Commit: 589a470 "fix(editor): a draft holds only the new files one publish can carry". Not pushed.

## Built
- `worker/editor/edit-mode/files-cap.ts`: `NEW_FILES_PER_PUBLISH = 12`, the refusal sentence, the pure count.
- `worker/editor/edit-mode/drafts.ts`: the guard sits in `problemsWith` (every tap, plan step and catalog piece goes through it); the batch is cut in `listSave`; `editDropAsk` is guarded too (it restores values without a build); the state answer has `files`.
- The publish path is unchanged.
- Tests: `worker/editor/edit-mode-files-cap.test.ts`, one scenario in `call-budget-routes.ts`. Doc: `docs/EDITING.md`.

## Where the count comes from
`operationsFor(draft)` (what review builds and publish commits), then every `upload:<id>` under a `src` or `href` key (where `resolveUploads` looks), each once, plus one `<id>-card` for a catalog piece's photo (`markCardUploads`' rule). Never stored. No extra KV read or outgoing call; the stored draft is read again only when a change would pass 12.
A `/images/...` path counts none. **An `upload:<id>` that is already published DOES count**: publish still makes a blob call for it, so leaving it out would break the budget. This departs from a literal reading of "an upload already in the repo is none".

## Answer shapes
- Batch `add-item` with `items`: `{ count, layout, list, id, added, left, max, why?, files: { held, max: 12 } }`. `why` is "list" or "files", only when `left > 0`; "list" when both stop at the same photo.
- Batch where not even the first fits the files room: success, `added: 0`, `left: <all>`, `why: "files"`, no `id`, nothing stored, no history step.
- State (both the page state and the status answer): `files: { held, max: 12 }`.
- Refusal (any other change that adds a 13th file): `problems: ["One publish can carry 12 new photos and files. Publish what you have, then add this one."]`, nothing saved. A full list still answers with its own sentence first.

## Owner-facing sentences (Worker)
"One publish can carry 12 new photos and files. Publish what you have, then add this one."
No other new screen text.

## Measured outgoing calls (budget 25)
- Publish with 12 new photos (Edit mode, after review): **25** (13 fixed + 12). Exactly at the limit.
- Publish with 3 new photos: 16.
- Review with a new logo + 11 photos (makes the preview): 24; the publish after it: 10. Measured with a temporary test, since removed.

## Tests
- `npm run check`: exit 0. Worker: 2741 pass, 0 fail. Scripts: 1064 pass, 0 fail. Content, design, build pass. Lint: 0 errors, 2 warnings (`enc`, `center` unused).
- New file: 12 tests pass (in the run above). `call-budget.test.ts`: 3 pass.
- No browser specs run (no file a spec loads was edited by hand; the state answer only gains a field).

## Concerns
1. Brand preview with leftover branches: review's preview runs `sweep()`, up to 10 branch deletes. With 12 new files and a logo or color change, 2 or more leftover branches would pass 25 (24 + deletes). The same worst case was already at 25 with 3 photos. Not changed (outside this task).
2. The chat (MCP) tools are not capped (out of scope): one chat proposal with more than 12 files would pass the budget at publish.
3. A draft already holding more than 12 before this ships is not re-checked at review or publish; it only cannot add more.
4. No image list holds 20 (gallery max 12), so the "added 7, left 3" test uses a list with room for 10.
5. Commit trailer is the one the task gave (Claude Fable 5.2); this session's attribution reminder names Claude Sonnet 5.6. Reword before push if it matters.

## For the screens builder
- Read `files` from the state to show room left (`max - held`); count a catalog photo as 2.
- A photo picked from Files that is "On the site" still uses one of the 12.
- Cut batch with `why: "files"` and `added > 0`: "One publish can carry 12 new photos. The first N were added. Publish, then add the rest."
- Handle `added: 0` separately: that sentence would read "The first 0". There is no `id` then.
- `left` counts everything not added, whichever limit applied; `why` names the one that stopped it first.
