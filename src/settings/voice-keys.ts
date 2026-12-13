// The five voice fields and their caps. No imports, so the AI's context builder (shared with the demo bundle) and the
// voice settings check read one list.
export const VOICE_KEYS = ["tone", "speaks", "use", "avoid", "example"] as const;
export type VoiceKey = (typeof VOICE_KEYS)[number];

/** The longest each voice field may be. */
export const VOICE_MAX: Record<VoiceKey, number> = { tone: 60, speaks: 300, use: 200, avoid: 200, example: 240 };
