import { log } from "../env.ts";
import type { GitHub } from "./github.ts";

/**
 * File texts by their git blob sha. A blob sha names its content for good, so nothing here can go stale: the text is kept in memory
 * for the request and in EDITOR_KV (`blob:<sha>`, read 100 keys to a call) for later ones. A text read back from KV is checked against
 * its sha before it is used, so a damaged or planted entry is only ever a miss. Logs hold fixed event names and counts, never text.
 */

const KEY_PREFIX = "blob:";
/** KV reads a bulk of at most 100 keys. */
const KV_BATCH = 100;
/** Texts nobody has asked for in a month leave the cache on their own. */
const TTL_SECONDS = 30 * 24 * 60 * 60;
/** A page or item file is a few KB; anything bigger is read from GitHub each time rather than stored. */
const MAX_CACHED_BYTES = 1024 * 1024;
/** One request writes at most this many texts, so a cold read of a big site stays far under the platform's 1,000 calls to its own
 * services per request; later requests write the rest. */
const MAX_WRITES_PER_REQUEST = 200;

const encoder = new TextEncoder();

/** The sha git gives a text file: SHA-1 of "blob <byte length>", a NUL byte and the UTF-8 bytes. */
export async function gitBlobSha(text: string): Promise<string> {
  const body = encoder.encode(text);
  const header = encoder.encode(`blob ${body.length}\0`);
  const joined = new Uint8Array(header.length + body.length);
  joined.set(header);
  joined.set(body, header.length);
  const digest = await crypto.subtle.digest("SHA-1", joined);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export interface BlobCache {
  /** The text of each sha (null for a binary or missing blob). One entry per distinct sha asked for. */
  texts(shas: readonly string[]): Promise<Map<string, string | null>>;
}

export function createBlobCache(deps: { github: Pick<GitHub, "blobs">; kv?: KVNamespace }): BlobCache {
  const { github, kv } = deps;
  const held = new Map<string, string | null>();
  let written = 0;

  /** What KV holds for these shas, each checked against its sha. Never throws. */
  async function fromKv(shas: string[]): Promise<Map<string, string>> {
    const found = new Map<string, string>();
    if (!kv || shas.length === 0) return found;
    let mismatched = 0;
    for (let from = 0; from < shas.length; from += KV_BATCH) {
      const batch = shas.slice(from, from + KV_BATCH);
      let stored: Map<string, string | null>;
      try {
        stored = await kv.get(batch.map((sha) => KEY_PREFIX + sha), "text");
      } catch {
        log("editor_blob_cache_read_failed");
        return found;
      }
      for (const sha of batch) {
        const text = stored.get(KEY_PREFIX + sha);
        if (typeof text !== "string") continue;
        if ((await gitBlobSha(text)) === sha) found.set(sha, text);
        else mismatched += 1;
      }
    }
    if (mismatched > 0) log("editor_blob_cache_mismatch", { count: mismatched });
    return found;
  }

  async function remember(texts: Map<string, string | null>): Promise<void> {
    if (!kv) return;
    const sized = [...texts].filter((entry): entry is [string, string] => typeof entry[1] === "string" && encoder.encode(entry[1]).length <= MAX_CACHED_BYTES);
    // Only a text that hashes to its sha is stored, so the cache never holds what the sha does not name.
    const checked = await Promise.all(sized.map(async ([sha, text]) => ((await gitBlobSha(text)) === sha ? ([sha, text] as [string, string]) : null)));
    const unnamed = checked.filter((entry) => entry === null).length;
    if (unnamed > 0) log("editor_blob_cache_mismatch", { count: unnamed, from: "github" });
    const writes = checked
      .filter((entry): entry is [string, string] => entry !== null)
      .slice(0, Math.max(0, MAX_WRITES_PER_REQUEST - written));
    written += writes.length;
    const results = await Promise.allSettled(writes.map(([sha, text]) => kv.put(KEY_PREFIX + sha, text, { expirationTtl: TTL_SECONDS })));
    const failed = results.filter((result) => result.status === "rejected").length;
    if (failed > 0) log("editor_blob_cache_write_failed", { count: failed });
  }

  return {
    async texts(shas) {
      const wanted = [...new Set(shas)];
      const out = new Map<string, string | null>();
      let missing = wanted.filter((sha) => !held.has(sha));
      const cached = await fromKv(missing);
      for (const [sha, text] of cached) held.set(sha, text);
      missing = missing.filter((sha) => !cached.has(sha));
      if (missing.length > 0) {
        const read = await github.blobs(missing);
        for (const sha of missing) held.set(sha, read.get(sha) ?? null);
        await remember(read);
      }
      for (const sha of wanted) out.set(sha, held.get(sha) ?? null);
      return out;
    },
  };
}
