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
   * The change as read, with `told` set when it is one Huston Logic is to hear about. Sends the email the first time. `retry`
   * (the timer only) sends again after a send that failed. Never throws: telling must not break reading a change's state.
   */
  look(view: ChangeView, url: string, retry?: boolean): Promise<ChangeView>;
}

export function createStoppedWatch({ kv, notify, now }: { kv: KVNamespace; notify?: Notify; now: () => Date }): StoppedWatch {
  // Two looks at one change at once (a page read and the change list, say) would write the same key twice: they share one.
  const looking = new Map<number, Promise<ChangeView>>();

  async function tell(view: ChangeView, url: string, retry: boolean): Promise<ChangeView> {
    if (notify === undefined) return view;
    const { change } = view;
    const send = async (): Promise<boolean> => {
      try {
        return await notify({ change, title: view.title, reasons: view.reasons ?? [], url, ...(view.checkUrl ? { checkUrl: view.checkUrl } : {}) });
      } catch {
        return false;
      }
    };
    if ((await kv.get(toldKey(change), "text")) !== null) {
      if ((await kv.get(untoldKey(change), "text")) === null) return { ...view, told: true };
      // A change closed since the failed send still wants its email; a fixed or live one is not looked at here at all.
      if (!retry || !(await send())) return { ...view, told: false };
      await kv.delete(untoldKey(change));
      return { ...view, told: true };
    }
    // A closed pull request from before (or one already dealt with) is history, not news.
    if (view.state === "stopped") {
      const flight = await kv.get(FLIGHT_KEY, "text");
      if (flight !== String(change)) return view;
    }
    await kv.put(toldKey(change), now().toISOString(), { expirationTtl: WATCH_TTL });
    const sent = await send();
    if (!sent) await kv.put(untoldKey(change), "1", { expirationTtl: WATCH_TTL });
    log("editor_change_stopped", { change, told: sent });
    return { ...view, told: sent };
  }

  return {
    look(view, url, retry = false) {
      if (view.state !== "stuck" && !(view.state === "stopped" && view.closedByOther === true)) return Promise.resolve(view);
      let pending = looking.get(view.change);
      if (pending === undefined) {
        pending = tell(view, url, retry)
          .catch(() => {
            log("editor_watch_failed", { change: view.change });
            return view;
          })
          .finally(() => looking.delete(view.change));
        looking.set(view.change, pending);
      }
      return pending;
    },
  };
}
