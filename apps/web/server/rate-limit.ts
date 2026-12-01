/**
 * Fixed-window in-memory rate limiter, keyed by client. Pure: the clock is injectable.
 * Behind a proxy every client shares one address; use the platform throttle there instead.
 */
export class RateLimiter {
  private readonly hits = new Map<string, { start: number; count: number }>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  allow(key: string): boolean {
    const t = this.now();
    if (this.hits.size > 10_000) {
      for (const [k, v] of this.hits) if (t - v.start >= this.windowMs) this.hits.delete(k);
    }
    const entry = this.hits.get(key);
    // Hard cap on tracked clients: refuse new ones rather than grow without bound.
    if (!entry && this.hits.size >= 10_000) return false;
    if (!entry || t - entry.start >= this.windowMs) {
      this.hits.set(key, { start: t, count: 1 });
      return true;
    }
    entry.count++;
    return entry.count <= this.max;
  }
}
