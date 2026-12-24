// A fake KV for the count tests: get, put and a paged list with a cursor. Nothing leaves the process.
export class FakeCountKv {
  data = new Map<string, string>();
  puts: { key: string; ttl?: number }[] = [];
  failGet = false;
  failPut = false;
  pageSize = 1000;
  async get(key: string): Promise<string | null> {
    if (this.failGet) throw new Error("down");
    return this.data.get(key) ?? null;
  }
  async put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void> {
    if (this.failPut) throw new Error("down");
    this.data.set(key, value);
    this.puts.push({ key, ttl: options?.expirationTtl });
  }
  async list(options: { prefix?: string; cursor?: string } = {}): Promise<{ keys: { name: string }[]; list_complete: boolean; cursor?: string }> {
    if (this.failGet) throw new Error("down");
    const names = [...this.data.keys()].filter((key) => key.startsWith(options.prefix ?? "")).sort();
    const from = options.cursor ? Number(options.cursor) : 0;
    const page = names.slice(from, from + this.pageSize);
    const next = from + this.pageSize;
    return next < names.length ? { keys: page.map((name) => ({ name })), list_complete: false, cursor: String(next) } : { keys: page.map((name) => ({ name })), list_complete: true };
  }
  asKv(): KVNamespace {
    return this as unknown as KVNamespace;
  }
}

/** A request's context that keeps what the Worker hands to `waitUntil` (the monthly count), so a test waits for exactly that work. */
export function countCtx(): { ctx: ExecutionContext; settled: () => Promise<void> } {
  const work: Promise<unknown>[] = [];
  return {
    ctx: { waitUntil: (p: Promise<unknown>) => void work.push(p), passThroughOnException: () => undefined } as unknown as ExecutionContext,
    settled: async () => {
      while (work.length) await work.shift();
    },
  };
}
