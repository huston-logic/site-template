import type { Fields } from "../blocks/schema.ts";
import type { Context } from "../blocks/validate.ts";
import { checkFields, isRecord } from "./check.ts";
import { VOICE_KEYS, VOICE_MAX, type VoiceKey } from "./voice-keys.ts";

const WHERE = "voice.json";

export { VOICE_KEYS, VOICE_MAX };
export type { VoiceKey };
export type VoiceData = Record<VoiceKey, string>;

export const VOICE_LABELS: Record<VoiceKey, string> = {
  tone: "How it sounds, in three words",
  speaks: "How it speaks to customers",
  use: "Words it uses",
  avoid: "Words it never uses",
  example: "One example sentence",
};

/** How the owner wants the site to sound. Read by the AI's suggestions and asks; shown on no page. */
export const VOICE_FIELDS: Fields = {
  tone: { kind: "text", label: VOICE_LABELS.tone, max: VOICE_MAX.tone, min: 0, required: false },
  speaks: { kind: "text", label: VOICE_LABELS.speaks, max: VOICE_MAX.speaks, min: 0, required: false },
  use: { kind: "text", label: VOICE_LABELS.use, max: VOICE_MAX.use, min: 0, required: false },
  avoid: { kind: "text", label: VOICE_LABELS.avoid, max: VOICE_MAX.avoid, min: 0, required: false },
  example: { kind: "text", label: VOICE_LABELS.example, max: VOICE_MAX.example, min: 0, required: false },
};

export const VOICE_HINTS: Record<VoiceKey, string> = {
  tone: "calm, direct, warm",
  speaks: "Short sentences. Plain words. Say what the thing is, then what the visitor gets.",
  use: "three to six words you use about your work",
  avoid: "words you never use",
  example: "One sentence you would be happy to see on your site",
};

/** Why `voice.json` is not acceptable, in plain words; empty when it is. */
export function validateVoice(data: unknown, ctx: Context): string[] {
  if (!isRecord(data)) return [`${WHERE}: the file must be an object.`];
  const out: string[] = [];
  for (const key of Object.keys(data)) {
    if (!(VOICE_KEYS as readonly string[]).includes(key)) out.push(`${WHERE}: "${key}" is not a voice field. It accepts: ${VOICE_KEYS.join(", ")}.`);
  }
  out.push(...checkFields(VOICE_FIELDS, Object.fromEntries(Object.entries(data).filter(([key]) => (VOICE_KEYS as readonly string[]).includes(key))), WHERE, ctx));
  for (const key of VOICE_KEYS) {
    const value = data[key];
    if (typeof value !== "string") continue;
    if (/[<>]/.test(value)) out.push(`${WHERE}: ${VOICE_LABELS[key]} has a < or > in it. Use plain words only.`);
    if (/[\r\n]/.test(value)) out.push(`${WHERE}: ${VOICE_LABELS[key]} must be one line.`);
    if (value.includes("[[")) out.push(`${WHERE}: ${VOICE_LABELS[key]} has a [[placeholder]] in it. Write the real words, or leave it empty.`);
  }
  return out;
}
