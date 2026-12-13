// Where the ask box's API key is read: the one place, used by every AI call (the triage, the plan and a suggestion). It returns the
// Worker secret ANTHROPIC_API_KEY. No route and no screen lets an owner enter, see or store a key (build 9, A10).
export function askKey(env: { ANTHROPIC_API_KEY?: string | undefined }): string {
  return env.ANTHROPIC_API_KEY ?? "";
}
