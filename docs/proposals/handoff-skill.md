# Proposal: a handoff skill

Status: proposal only. Nothing under `.claude/` is created by this file; Grant copies it into place (`.claude/skills/handoff/SKILL.md`) if he wants it, then runs `node .claude/hooks/selftest.mjs`.

## What it is for

Running the handoff meeting for one client site: building the owner's guide with pictures, checking that it is finished, walking the owner through the five things they will do most, and recording the walk.

## Proposed `SKILL.md`

```
---
name: handoff
description: Run a client handoff meeting: build the owner's site guide with pictures, check it has no DRAFT mark, walk the five things, record it in STATUS.md. Use when asked to prepare or run a handoff.
---

1. Read docs/STATUS.md and docs/LAUNCH-CHECKLIST.md section E.
2. Check src/content/handoff.json: the plan, any fee override and who the guide is from. A blank is listed in the guide's
   "Missing before handoff" box. Ask Grant for any value you do not know; never invent one.
3. `npm run build`, then `npm run handoff:guide -- --shots --keep-shots`. Read the output: note any screen it skipped.
4. Open out-handoff/guide.pdf. Confirm there is no DRAFT mark and no "Missing before handoff" box. If there is, stop and list what is missing.
5. Commit src/content/handoff-shots/ and src/content/handoff.json on a branch for a pull request (never main).
6. Meeting outline, in this order, each as a short demonstration on the owner's own phone: sign in; tap a headline and change it;
   Review and publish; Undo; the ask box (or Send this to Huston Logic when it is off).
7. Afterwards record the walk in docs/STATUS.md ("Last run"): date, who was there, which of the five things the owner did
   themselves, and anything they asked for. Tick checklist item E2a with the date.
```

## Why a proposal

Skills are an owner-only path (`CLAUDE.md`, "Protected folders"), so Claude cannot create this one.
