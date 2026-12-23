// The keys that name a document for Edit mode (design E15): an item file or a settings file. No imports, so a block can build one.

export const itemKey = (kind: string, slug: string): string => `item:${kind}/${slug}`;
export const BUSINESS_KEY = "settings:business";
export const VOICE_KEY = "settings:voice";
export const PRICING_KEY = "settings:pricing";
/** The announcement at the top of every page (notice.json). */
export const NOTICE_KEY = "settings:notice";
