/**
 * Per-client token bucket for /api/seance. In memory, so it resets on restart and is not shared
 * between processes. The clock is injected so tests never wait.
 *
 * Config (env, read by readRateConfig):
 *   HEXORCIST_RATE_BURST    bucket size, default 5 requests
 *   HEXORCIST_RATE_PER_MIN  refill speed, default 6 requests per minute
 *   HEXORCIST_TRUST_PROXY   "1" to read the client from X-Forwarded-For (only behind a proxy that
 *                           overwrites that header)
 */
export interface RateConfig {
  burst: number;
  perMinute: number;
}

export const DEFAULT_RATE: RateConfig = { burst: 5, perMinute: 6 };

function positive(v: string | undefined, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function readRateConfig(env: Record<string, string | undefined> = process.env): RateConfig {
  return {
    burst: positive(env["HEXORCIST_RATE_BURST"], DEFAULT_RATE.burst),
    perMinute: positive(env["HEXORCIST_RATE_PER_MIN"], DEFAULT_RATE.perMinute),
  };
}

export class RateLimiter {
  private readonly buckets = new Map<string, { tokens: number; at: number }>();

  constructor(
    private readonly config: RateConfig = DEFAULT_RATE,
    private readonly now: () => number = Date.now,
    private readonly maxClients = 10_000,
  ) {}

  /** Number of clients currently tracked (for tests and monitoring). */
  get size(): number {
    return this.buckets.size;
  }

  allow(key: string): boolean {
    const t = this.now();
    const perMs = this.config.perMinute / 60_000;
    const idleMs = this.config.burst / perMs; // time for an empty bucket to refill completely
    if (this.buckets.size >= this.maxClients) {
      // A client idle this long has a full bucket again, so forgetting it changes nothing.
      for (const [k, v] of this.buckets) if (t - v.at >= idleMs) this.buckets.delete(k);
    }
    let b = this.buckets.get(key);
    if (!b) {
      // Still full after pruning: refuse new clients instead of growing without bound.
      if (this.buckets.size >= this.maxClients) return false;
      b = { tokens: this.config.burst, at: t };
      this.buckets.set(key, b);
    } else {
      b.tokens = Math.min(this.config.burst, b.tokens + (t - b.at) * perMs);
      b.at = t;
    }
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }
}

/** Client identity: the socket address, or the first X-Forwarded-For hop only when trusted. */
export function clientKey(
  socketAddress: string | undefined,
  forwardedFor: string | string[] | undefined,
  trustProxy: boolean,
): string {
  if (trustProxy && typeof forwardedFor === "string") {
    const first = forwardedFor.split(",")[0]?.trim().slice(0, 64);
    if (first) return first;
  }
  return socketAddress ?? "unknown";
}

export const trustProxyFromEnv = (env: Record<string, string | undefined> = process.env): boolean =>
  env["HEXORCIST_TRUST_PROXY"] === "1";
