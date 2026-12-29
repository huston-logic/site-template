// The asks, read from corpus.json. A case with a spoken form is two cases.
import { readFileSync } from "node:fs";

export type AskState = "typo" | "hiring-hidden" | "tasting-out" | "try-it-now" | "blog-out-of-menu" | "injection" | "says-we";

/** A message sent before a case's own, with what the AI answered to it. */
export interface Earlier {
  tapped: AskCase["tapped"];
  ask: string;
  photos: string[];
  calls: { name: string; input: unknown }[];
  /** Its say-back is left waiting, not answered with Do it. */
  waits: boolean;
  /** What the owner did themselves instead of asking: a request the editor sends. */
  own?: { path: string; body: unknown };
}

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
  /** A plan's: what the first call understood and how far it reaches. */
  understood: string[];
  reach: "page" | "site";
  /** The files a plan looks at, or the photos sent with a message. */
  photos: string[];
  /** The conversation up to this message. */
  before: Earlier[];
}

const goodAnswer = (id: string): Earlier["calls"] => JSON.parse(readFileSync(new URL(`./answers/hand/${id}.json`, import.meta.url), "utf8")) as Earlier["calls"];

export function readCorpus(): AskCase[] {
  const known = new Map<string, AskCase>();
  const { cases } = JSON.parse(readFileSync(new URL("./corpus.json", import.meta.url), "utf8")) as { cases: (Omit<AskCase, "check" | "states" | "understood" | "reach" | "photos" | "before"> & Partial<Omit<AskCase, "before">> & { spoken?: string; after?: string; before?: (Pick<Earlier, "ask" | "calls"> & Partial<Earlier>)[] })[] };
  return cases.flatMap(({ spoken, after, before, ...entry }) => {
    const last = after === undefined ? undefined : known.get(after);
    if (after !== undefined && !last) throw new Error(`Case ${entry.id} comes after ${after}, which is not before it.`);
    const talk = (before ?? []).map((turn): Earlier => ({ tapped: null, photos: [], waits: false, ...turn }));
    const whole: AskCase = { ...entry, check: entry.id, states: entry.states ?? [], understood: entry.understood ?? [], reach: entry.reach ?? "page", photos: entry.photos ?? [], before: last ? [...last.before, { tapped: last.tapped, ask: last.ask, photos: last.photos, calls: goodAnswer(last.id), waits: false }] : talk };
    known.set(entry.id, whole);
    return spoken === undefined ? [whole] : [whole, { ...whole, id: `${entry.id}s`, ask: spoken }];
  });
}
