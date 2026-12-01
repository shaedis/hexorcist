/** Small TTL cache with a size cap. Clock injected. Used for successful Séance reports only. */
export class TtlCache<V> {
  private readonly map = new Map<string, { value: V; expires: number }>();

  constructor(
    private readonly ttlMs = 15 * 60_000,
    private readonly maxEntries = 200,
    private readonly now: () => number = Date.now,
  ) {}

  get size(): number {
    return this.map.size;
  }

  get(key: string): V | undefined {
    const e = this.map.get(key);
    if (!e) return undefined;
    if (e.expires <= this.now()) {
      this.map.delete(key);
      return undefined;
    }
    return e.value;
  }

  set(key: string, value: V): void {
    this.map.delete(key); // re-inserting moves the key to the newest position
    this.map.set(key, { value, expires: this.now() + this.ttlMs });
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }
}

/** owner/repo are case-insensitive on GitHub; the ref and subpath are not. */
export function cacheKey(t: { owner: string; repo: string; ref?: string; subpath: string }): string {
  return `${t.owner.toLowerCase()}/${t.repo.toLowerCase()}@${t.ref ?? "HEAD"}:${t.subpath}`;
}
