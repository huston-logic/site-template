// One ask request's KV writes, held and written once at the end. Workers KV takes one write per key per second, and a second write
// to the same key can be refused, so a request that puts and then deletes (or deletes and then puts) a key writes only the last of them.
// Reads see what the request has already held.
export class RequestKv {
  private readonly held = new Map<string, { value: string | null; ttl: number | undefined }>();
  private readonly real: KVNamespace;

  constructor(real: KVNamespace) {
    this.real = real;
  }

  async get(key: string, type: "json" | "text"): Promise<unknown> {
    const held = this.held.get(key);
    if (held) return held.value === null ? null : type === "json" ? (JSON.parse(held.value) as unknown) : held.value;
    return type === "json" ? this.real.get(key, "json") : this.real.get(key, "text");
  }

  async put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void> {
    this.held.set(key, { value, ttl: options?.expirationTtl });
  }

  async delete(key: string): Promise<void> {
    this.held.set(key, { value: null, ttl: undefined });
  }

  async flush(): Promise<void> {
    const writes = [...this.held].map(([key, { value, ttl }]) => (value === null ? this.real.delete(key) : this.real.put(key, value, ttl === undefined ? undefined : { expirationTtl: ttl })));
    this.held.clear();
    await Promise.all(writes);
  }
}
