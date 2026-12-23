export const meta = {
  name: 'build12-pr-review',
  description: 'One review pass on a build 12 pull request branch (code, accessibility, security), each finding verified by a second reader',
  phases: [
    { title: 'Review', detail: 'one reviewer per lens' },
    { title: 'Verify', detail: 'one verifier per reviewer tries to refute its findings', model: 'opus' },
  ],
}

// args: { key, wt, what, plan, spec, reports: [paths], lenses: [{ key, agentType, diff, scope, focus }] }
const R = '/tmp/claude-0/s/141306131677/scratchpad'
const SPEC = 'docs/superpowers/specs/2026-12-22-edit-mode-build-12-design.md'
const a = args

const FINDINGS = {
  type: 'object',
  properties: {
    findings: { type: 'array', items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['critical', 'important', 'minor'] },
      file: { type: 'string' }, line: { type: 'number' },
      what: { type: 'string', description: 'The defect, stated plainly' },
      scenario: { type: 'string', description: 'Concrete input or state that shows it going wrong' },
      fix: { type: 'string', description: 'The smallest fix' },
    }, required: ['severity', 'file', 'what', 'scenario', 'fix'] } },
    checked_ok: { type: 'array', items: { type: 'string' }, description: 'Things you checked and found sound, one line each' },
  },
  required: ['findings', 'checked_ok'],
}
const VERDICTS = {
  type: 'object',
  properties: { verdicts: { type: 'array', items: { type: 'object', properties: {
    index: { type: 'number' }, verdict: { type: 'string', enum: ['confirmed', 'refuted', 'unsure'] }, why: { type: 'string' },
  }, required: ['index', 'verdict', 'why'] } } },
  required: ['verdicts'],
}

const base = `The code is in the git worktree at ${a.wt} (read files from THAT path; the main checkout at /home/user/site-template is a different branch). This branch is ${a.what}. Read-only: do not change any file and run no git or npm commands. Every file the branch changed is listed, one per line, in ${R}/review/${a.key}-files.txt (paths relative to the worktree root). Its requirements: ${a.wt}/${a.plan}; the design: ${a.wt}/${SPEC}, ${a.spec}; the implementers' own reports, with their decisions and concerns: ${a.reports.join(', ')}. The repo's rules are in ${a.wt}/AGENTS.md. The editor's browser code is one long template string in worker/editor/edit-mode/script.ts (never read it whole: use the diff, then read around a change with offset and limit).`

const asks = {
  'review-code': (l) => `Review part of this branch for correctness bugs and for breaks of the repo's code and architecture rules. ${base} Your part: ${l.scope}. The change itself, with context, is in ${l.diff} (a unified diff; read it in pages with offset and limit, all of it). Look hardest at: ${l.focus}. Read the tests to see what is NOT tested. Report only real defects a careful maintainer would fix before merge, each with a concrete scenario (inputs or state, then the wrong result). Do not report style, naming or missing comments.`,
  'review-a11y': (l) => `Accessibility review (WCAG 2.2 AA) of part of this branch. ${base} Your part: ${l.scope}. The change itself, with context, is in ${l.diff} (a unified diff; read it in pages with offset and limit, all of it). The editor builds its own interface in script: sheets (a native dialog), a typing card fixed to the top on touch, a floating toolbar with a mouse, a bar at the bottom, a hint ring. Look hardest at: ${l.focus}. Report only real barriers, each with who is blocked and how (keyboard alone, a screen reader, 200% text, reduced motion, a 320 px screen, touch targets under 44 px).`,
  'review-security': (l) => `Security review of this branch against the repo's written security rules (AGENTS.md "Security rules") and ordinary web and Worker security practice. ${base} Your part: ${l.scope}. The changes, with context, are in ${l.diff} (unified diffs; read them in pages with offset and limit). Look hardest at: ${l.focus}. Also check: no secret or real contact detail; logs hold fixed event names and status numbers only; owner-written or AI-written text is never rendered as HTML or run (the script builds nodes with textContent only); nothing new reaches a visitor's production page; the demo (try-it) calls no /owner/ route, uploads nothing, saves nothing and spends nothing. Report only real issues, each with a concrete scenario (who does what, and what goes wrong).`,
}

const results = await pipeline(
  a.lenses,
  (l) => agent(asks[l.agentType](l), { label: `review:${a.key}:${l.key}`, phase: 'Review', agentType: l.agentType, schema: FINDINGS }),
  (rev, l) => {
    if (!rev || !rev.findings || rev.findings.length === 0) return { lens: l.key, findings: [], verdicts: [], checked_ok: rev ? rev.checked_ok : [] }
    return agent(`You are verifying a reviewer's findings on a code branch. Try to REFUTE each one by reading the code: a finding is "confirmed" only if you can trace the scenario through the real code and it goes wrong as described; "refuted" if the code already prevents it (say where); "unsure" if you cannot tell from the code. ${base} The reviewer's part was: ${l.scope}; its diff is ${l.diff}. The findings (JSON, index is the position in the list): ${JSON.stringify(rev.findings)}. Answer with one verdict per finding.`, { label: `verify:${a.key}:${l.key}`, phase: 'Verify', model: 'opus', schema: VERDICTS })
      .then(v => ({ lens: l.key, findings: rev.findings, verdicts: v ? v.verdicts : [], checked_ok: rev.checked_ok }), e => ({ lens: l.key, findings: rev.findings, verdicts: [], error: String(e && e.message || e), checked_ok: rev.checked_ok }))
  }
)
return results.filter(Boolean)
