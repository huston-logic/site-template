// What a job's numbers must say for its test to pass (tests/a11y/tap-budgets.spec.ts).
import type { Job } from "../../../src/edit-mode/jobs";
import type { Ceiling } from "./ceilings";
import { SAMPLE_PAGE, type TapResult } from "./driver";

/** Without the sample page there is nothing to measure: one line, never a skip. */
export function requireSamplePage(status: number): void {
  if (status !== 200) throw new Error(`${SAMPLE_PAGE} is not in this build (it answered ${status}): run npm run build (a production build leaves it out).`);
}

/** The sentence is tried where the budget rests on it, and for every tier 1 job when the numbers are being reported. */
export function wantsSentence(job: Job, entry: Ceiling, reporting: boolean): boolean {
  return job.tier === 1 && (entry.sentence === true || reporting);
}

/** True when the ceiling entry needs a reason written beside it. */
export function needsReason(job: Job, entry: Ceiling): boolean {
  return entry.ceiling === null || (entry.ceiling > job.budget && entry.sentence !== true);
}

/** Why the job fails, or null when it passes. `cannot` is the script's reason when it says the editor has no way. */
export function jobProblem(job: Job, entry: Ceiling, result: TapResult, cannot: string | null): string | null {
  if (entry.sentence && result.sentence !== true) return `${job.id} meets its budget by one sentence, and the sentence did not save the change.`;
  if (cannot !== null) return entry.ceiling === null ? null : `${job.id} could be done in ${entry.ceiling} taps before and now cannot: ${cannot}`;
  if (!result.done) return `${job.id}: the script finished but no change was saved.`;
  if (entry.ceiling === null) return `${job.id} can be done now, in ${result.taps} taps: lower the ceiling from null (tests/a11y/taps/ceilings.ts).`;
  return result.taps > entry.ceiling ? `${job.id} takes more taps than it did: ${result.taps}, and the ceiling is ${entry.ceiling}.` : null;
}
