// Long, ordinary words for the busy owner: always the same for the same place, so a session can be played again exactly.

const BANK = (
  "fresh bread comes out of the oven at seven and the whole street can smell it before work begins " +
  "bring the family on a slow Sunday morning and stay as long as you like by the big front window " +
  "every order is packed by hand and checked twice before it leaves the shop on the corner " +
  "ask for a quote in the morning and you will usually have an answer the same afternoon " +
  "old tools still do careful work when somebody looks after them year after year " +
  "tell me what you need and I will say plainly what it takes and how long it lasts"
).split(" ");

/** One word longer than a phone is wide at a large size, for a line that must break it. */
const LONG_WORD = "Donaudampfschifffahrtsgesellschaftskapitaen";

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Words up to `max` letters and as near to it as whole words allow, never fewer than `min`. `seed` picks where in the bank they start.
 * `unique` puts the seed's number in front, for words no other page may have. `bold` marks one word. `long` works in the one long word.
 */
export function wordsFor(seed: number, max: number, options: { min?: number; unique?: boolean; bold?: boolean; long?: boolean } = {}): string {
  const picked: string[] = options.unique ? [`${seed + 1}`] : [];
  const start = (seed * 7) % BANK.length;
  const bold = options.bold === true && max >= 16;
  const room = max - (bold ? 4 : 0) - (max >= 40 ? 1 : 0);
  if (options.long && max >= 160) picked.push(LONG_WORD);
  for (let at = 0; ; at += 1) {
    const word = BANK[(start + at) % BANK.length];
    if ([...picked, word].join(" ").length > room) break;
    picked.push(word);
  }
  if (picked.length === 0) picked.push("Yes".slice(0, max));
  picked[0] = capital(picked[0]);
  const last = picked.length - 1;
  if (bold && last > 0) picked[last] = `**${picked[last]}**`;
  const text = `${picked.join(" ")}${max >= 40 ? "." : ""}`;
  return text.length >= (options.min ?? 0) ? text : text.padEnd(options.min ?? 0, "y");
}

/** A price as long as the field takes it, for a field the owner reads as a price. */
export const priceWords = (max: number): string => ["From $1,250 to $2,400 a day", "From $1,250 a day", "$1,250 a day", "$1,250", "$12", "$1"].find((text) => text.length <= max) ?? "$";

/** What a photo shows: as long as a description may be. */
export const altWords = (seed: number, max: number): string => `A picture of ${wordsFor(seed, max - 13).toLowerCase()}`;
