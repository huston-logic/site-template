// The optional motion layer (AGENTS.md "Motion rules"; docs/TEMPLATE.md, "H. Motion options"). Three switches in
// site.config.ts `motion`, all off by default. A build with one off carries none of its markup, attributes or script.
// Import-free: read by next.config.ts and by `npm run check:config`. Server only.
export type MotionConfig = { heroEntrance: boolean; arrive: boolean; press: boolean };

export const MOTION_OPTIONS = ["heroEntrance", "arrive", "press"] as const;

/** The three switches with a missing `motion` (or a missing key) read as off. */
export function motionFor(config: { motion?: Partial<MotionConfig> }): MotionConfig {
  const m = config.motion ?? {};
  return { heroEntrance: m.heroEntrance === true, arrive: m.arrive === true, press: m.press === true };
}

/** Problems with the `motion` setting, for `npm run check:config`. Missing is off; each key must be true or false. */
export function motionProblems(motion: unknown): string[] {
  if (motion === undefined) return [];
  if (typeof motion !== "object" || motion === null || Array.isArray(motion)) {
    return [`site.config.ts  motion must be an object like { heroEntrance: false, arrive: false, press: false }, not ${JSON.stringify(motion)}`];
  }
  const problems: string[] = [];
  const given = motion as Record<string, unknown>;
  for (const key of Object.keys(given)) {
    if (!(MOTION_OPTIONS as readonly string[]).includes(key)) problems.push(`site.config.ts  motion.${key} is not a motion option (${MOTION_OPTIONS.join(", ")})`);
  }
  for (const key of MOTION_OPTIONS) {
    const value = given[key];
    if (value !== undefined && value !== true && value !== false) problems.push(`site.config.ts  motion.${key} must be true or false, not ${JSON.stringify(value)}`);
  }
  return problems;
}
