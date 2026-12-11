import { DurableObject } from "cloudflare:workers";
import { createMeterCore, type MeterCore, type MeterLimits, type MeterStatus, type Receipt, type TakeResult } from "./meter-core.ts";

const hex = (bytes: ArrayBuffer): string => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");

/**
 * The demo ask box's meter as a Durable Object: one per site, with its counts in the object's own storage. The caller passes the
 * site's time zone with each call. Only `worker/index.ts` imports this file, so the Node tests never load `cloudflare:workers`.
 */
export class TryItMeter extends DurableObject {
  private cores = new Map<string, MeterCore>();

  private core(timeZone: string): MeterCore {
    let core = this.cores.get(timeZone);
    if (!core) {
      const { storage } = this.ctx;
      core = createMeterCore({
        storage: { get: (key) => storage.get(key), put: (key, value) => storage.put(key, value) },
        now: Date.now,
        timeZone,
        randomSalt: () => hex(crypto.getRandomValues(new Uint8Array(16)).buffer),
        hash: async (text) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))),
      });
      this.cores.set(timeZone, core);
    }
    return core;
  }

  take(timeZone: string, ip: string, limits: MeterLimits): Promise<TakeResult> {
    return this.core(timeZone).take(ip, limits);
  }

  give(timeZone: string, receipt: Receipt): Promise<void> {
    return this.core(timeZone).give(receipt);
  }

  peek(timeZone: string, ip: string, limits: MeterLimits): Promise<MeterStatus> {
    return this.core(timeZone).peek(ip, limits);
  }
}
