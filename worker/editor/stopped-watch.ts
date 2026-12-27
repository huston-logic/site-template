// A published change that is stopped is told to Huston Logic at once, once (build 13, 4.4). The editor looks at every change
// state it reads through `createStoppedWatch`; the 5-minute timer (watch.ts) looks with nobody watching.
import { log } from "../env.ts";
import type { ChangeView } from "./views.ts";

/** The change the editor last opened and has not seen merged or closed: the timer asks GitHub only while this is set. */
export const FLIGHT_KEY = "flight";
/** Written before the email is sent, so it is sent once. */
export const toldKey = (change: number): string => `told:${change}`;
/** Written when the send failed: the timer tries again, and the owner is not told that anyone was. */
export const untoldKey = (change: number): string => `untold:${change}`;
/** The changes that still owe Huston Logic an email, in the order the timer tries them, whatever is in flight by then. */
export const OWED_KEY = "owed";
export const OWED_MAX = 20;
/** The most the timer sends again in one look: a send that fails is tried twice, and no request makes more than 25 calls (call-budget.test.ts). */
export const OWED_A_LOOK = 9;
export const WATCH_TTL = 2_592_000;

export interface StoppedChange {
  change: number;
  title: string;
  reasons: string[];
  url: string;
  checkUrl?: string;
}

/** Sends the email; true when it was accepted. */
export type Notify = (stopped: StoppedChange) => Promise<boolean>;

export interface StoppedWatch {
  /**
   * The change as read, with `told` set when it is one Huston Logic is to hear about. Sends the email the first time; one that
   * fails is owed (OWED_KEY). `later` sends nothing now: the email is owed at once. Never throws: telling must not break reading a
   * change's state.
   */
  look(view: ChangeView, url: string, later?: boolean): Promise<ChangeView>;
  /** The timer's whole look: sends owed emails again (OWED_A_LOOK at a time; one that fails goes to the back), then runs `work`, and writes the owed list once. `forget` drops a change that went live. */
  sweep(work: (forget: (change: number) => void) => Promise<void>): Promise<void>;
}

const isOwed = (value: unknown): value is StoppedChange => {
  if (typeof value !== "object" || value === null) return false;
  const { change, title, reasons, url } = value as Record<string, unknown>;
  return typeof change === "number" && typeof title === "string" && typeof url === "string" && Array.isArray(reasons);
};

export function createStoppedWatch({ kv, notify, now }: { kv: KVNamespace; notify?: Notify; now: () => Date }): StoppedWatch {
  // Two looks at one change at once (a page read and the change list, say) would write the same key twice: they share one.
  const looking = new Map<number, Promise<ChangeView>>();
  // One at a time, because two changes that both come to owe an email share the one list.
  let last: Promise<unknown> = Promise.resolve();
  /** The timer's copy of the owed list, written at its end. */
  let sweeping: StoppedChange[] | null = null;
  /** The list was written in this request, so it cannot be again (one write per key per second). */
  let written = false;

  const readOwed = async (): Promise<StoppedChange[]> => {
    const list = await kv.get(OWED_KEY, "json");
    return Array.isArray(list) ? list.filter(isOwed) : [];
  };
  const writeOwed = async (list: StoppedChange[]): Promise<void> => {
    written = true;
    const oldest = [...list].sort((a, b) => a.change - b.change).slice(0, Math.max(0, list.length - OWED_MAX));
    for (const dropped of oldest) log("editor_stopped_email_dropped", { change: dropped.change });
    const kept = list.filter((entry) => !oldest.includes(entry));
    if (kept.length === 0) await kv.delete(OWED_KEY);
    else await kv.put(OWED_KEY, JSON.stringify(kept), { expirationTtl: WATCH_TTL });
  };
  const owe = async (stopped: StoppedChange): Promise<void> => {
    const list = sweeping ?? (await readOwed());
    if (list.some((entry) => entry.change === stopped.change)) return;
    list.push(stopped);
    if (sweeping === null) await writeOwed(list);
  };
  const send = async (stopped: StoppedChange): Promise<boolean> => {
    try {
      return notify !== undefined && (await notify(stopped));
    } catch {
      return false;
    }
  };

  async function tell(view: ChangeView, url: string, later: boolean): Promise<ChangeView> {
    if (notify === undefined) return view;
    const { change } = view;
    const stopped: StoppedChange = { change, title: view.title, reasons: view.reasons ?? [], url, ...(view.checkUrl ? { checkUrl: view.checkUrl } : {}) };
    if ((await kv.get(toldKey(change), "text")) !== null) {
      if ((await kv.get(untoldKey(change), "text")) === null) return { ...view, told: true };
      // The timer looks at the change in flight: if its place on the list was lost to another write at the same moment, it gets it back.
      if (sweeping !== null) await owe(stopped);
      return { ...view, told: false };
    }
    // A closed pull request from before (or one already dealt with) is history, not news.
    if (view.state === "stopped") {
      const flight = await kv.get(FLIGHT_KEY, "text");
      if (flight !== String(change)) return view;
    }
    // This one could not be put on the list if its email failed: the next look at it tells.
    if (written) return view;
    await kv.put(toldKey(change), now().toISOString(), { expirationTtl: WATCH_TTL });
    const sent = !later && (await send(stopped));
    if (!sent) {
      await kv.put(untoldKey(change), "1", { expirationTtl: WATCH_TTL });
      await owe(stopped);
    }
    log("editor_change_stopped", { change, told: sent });
    return { ...view, told: sent };
  }

  return {
    look(view, url, later = false) {
      if (view.state !== "stuck" && !(view.state === "stopped" && view.closedByOther === true)) return Promise.resolve(view);
      let pending = looking.get(view.change);
      if (pending === undefined) {
        pending = last
          .then(() => tell(view, url, later))
          .catch(() => {
            log("editor_watch_failed", { change: view.change });
            return view;
          })
          .finally(() => looking.delete(view.change));
        last = pending;
        looking.set(view.change, pending);
      }
      return pending;
    },

    async sweep(work) {
      const before = await readOwed();
      sweeping = before.slice(OWED_A_LOOK);
      for (const stopped of before.slice(0, OWED_A_LOOK)) {
        if (await send(stopped)) await kv.delete(untoldKey(stopped.change));
        else sweeping.push(stopped);
      }
      try {
        await work((change) => {
          sweeping = (sweeping ?? []).filter((entry) => entry.change !== change);
        });
      } finally {
        const list = sweeping;
        sweeping = null;
        if (JSON.stringify(list) !== JSON.stringify(before)) await writeOwed(list);
      }
    },
  };
}
