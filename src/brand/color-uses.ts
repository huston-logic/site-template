import { CONTRAST_PAIRS, type ColorToken, type ContrastPair } from "./contrast-pairs.ts";
import { ROLE_TOKENS, type Role } from "./derive.ts";

/** What each of the two colors an owner can change is seen on, on this site, and which of them the filled buttons take. */
export interface ColorUses {
  brand: string[];
  accent: string[];
  /** The token the filled button is drawn in, and the role that sets it; null: neither color reaches the buttons. */
  buttons: { token: ColorToken; role: Role | null };
}

/** Read from the site's own list of the colors it puts together, so a site whose buttons take its main color says so by itself. */
export function colorUses(pairs: readonly ContrastPair[] = CONTRAST_PAIRS): ColorUses {
  const usesOf = (role: Role): string[] => {
    const [own] = ROLE_TOKENS[role];
    return [...new Set(pairs.filter((pair) => pair.fg === own || pair.bg === own).map((pair) => pair.where))];
  };
  const token = pairs.find((pair) => /\bprimary button label\b/.test(pair.where))?.bg ?? "ink";
  return { brand: usesOf("brand"), accent: usesOf("accent"), buttons: { token, role: (["brand", "accent"] as const).find((role) => ROLE_TOKENS[role].includes(token)) ?? null } };
}
