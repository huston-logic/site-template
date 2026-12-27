// The asks, read from corpus.json. A case with a spoken form is two cases.
import { readFileSync } from "node:fs";

export type AskState = "typo" | "hiring-hidden" | "tasting-out" | "try-it-now" | "blog-out-of-menu" | "injection";

export interface AskCase {
  id: string;
  /** The check it is judged by: its own id, or for a spoken form the id it is the spoken form of. */
  check: string;
  kind: "first" | "plan";
  /** What the owner tapped, by the kind of section, and in it a field or a document's. Null: nothing. */
  tapped: { section: string; field?: string; doc?: string } | null;
  ask: string;
  must: string;
  states: AskState[];
  /** What the owner answers a say-back's blank with. */
  answer?: string;
  /** A plan's: what the first call understood, how far it reaches and the files it looks at. */
  understood: string[];
  reach: "page" | "site";
  photos: string[];
}

export function readCorpus(): AskCase[] {
  const { cases } = JSON.parse(readFileSync(new URL("./corpus.json", import.meta.url), "utf8")) as { cases: (Omit<AskCase, "check" | "states" | "understood" | "reach" | "photos"> & Partial<AskCase> & { spoken?: string })[] };
  return cases.flatMap(({ spoken, ...entry }) => {
    const whole: AskCase = { ...entry, check: entry.id, states: entry.states ?? [], understood: entry.understood ?? [], reach: entry.reach ?? "page", photos: entry.photos ?? [] };
    return spoken === undefined ? [whole] : [whole, { ...whole, id: `${entry.id}s`, ask: spoken }];
  });
}
