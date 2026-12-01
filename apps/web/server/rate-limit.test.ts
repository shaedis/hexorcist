import { describe, expect, it } from "vitest";
import { clientKey, DEFAULT_RATE, RateLimiter, readRateConfig, trustProxyFromEnv } from "./rate-limit.js";

describe("token bucket", () => {
  it("allows the burst, then refuses", () => {
    const t = 0;
    const rl = new RateLimiter({ burst: 3, perMinute: 6 }, () => t);
    expect([1, 2, 3, 4].map(() => rl.allow("a"))).toEqual([true, true, true, false]);
  });
  it("refills with time, one token per 10 s at 6/min", () => {
    let t = 0;
    const rl = new RateLimiter({ burst: 2, perMinute: 6 }, () => t);
    rl.allow("a");
    rl.allow("a");
    expect(rl.allow("a")).toBe(false);
    t = 9_999;
    expect(rl.allow("a")).toBe(false);
    t = 10_000;
    expect(rl.allow("a")).toBe(true);
    expect(rl.allow("a")).toBe(false);
  });
  it("never refills above the burst", () => {
    let t = 0;
    const rl = new RateLimiter({ burst: 2, perMinute: 60 }, () => t);
    t = 3_600_000;
    expect([1, 2, 3].map(() => rl.allow("a"))).toEqual([true, true, false]);
  });
  it("keeps clients separate", () => {
    const rl = new RateLimiter({ burst: 1, perMinute: 1 }, () => 0);
    expect(rl.allow("a")).toBe(true);
    expect(rl.allow("a")).toBe(false);
    expect(rl.allow("b")).toBe(true);
  });
  it("bounds memory: prunes idle clients and refuses new ones when the map is full of active clients", () => {
    let t = 0;
    const rl = new RateLimiter({ burst: 1, perMinute: 60 }, () => t, 3);
    ["a", "b", "c"].forEach((k) => rl.allow(k));
    expect(rl.size).toBe(3);
    expect(rl.allow("d")).toBe(false); // all three still active, so no room
    expect(rl.size).toBe(3);
    t = 1_000; // 1 token/s: every bucket has refilled, so they are idle and can go
    expect(rl.allow("d")).toBe(true);
    expect(rl.size).toBeLessThanOrEqual(3);
  });
});

describe("client identity", () => {
  it("ignores X-Forwarded-For without the trust flag", () => {
    expect(clientKey("10.0.0.1", "203.0.113.9", false)).toBe("10.0.0.1");
  });
  it("uses the first X-Forwarded-For hop with the flag", () => {
    expect(clientKey("127.0.0.1", "203.0.113.9, 10.1.1.1", true)).toBe("203.0.113.9");
  });
  it("falls back to the socket when the header is missing or empty", () => {
    expect(clientKey("10.0.0.1", undefined, true)).toBe("10.0.0.1");
    expect(clientKey("10.0.0.1", " ", true)).toBe("10.0.0.1");
    expect(clientKey(undefined, undefined, false)).toBe("unknown");
  });
  it("trusts the proxy only when HEXORCIST_TRUST_PROXY is exactly 1", () => {
    expect(trustProxyFromEnv({ HEXORCIST_TRUST_PROXY: "1" })).toBe(true);
    expect(trustProxyFromEnv({ HEXORCIST_TRUST_PROXY: "true" })).toBe(false);
    expect(trustProxyFromEnv({})).toBe(false);
  });
});

describe("config", () => {
  it("uses documented defaults and ignores junk values", () => {
    expect(readRateConfig({})).toEqual(DEFAULT_RATE);
    expect(readRateConfig({ HEXORCIST_RATE_BURST: "abc", HEXORCIST_RATE_PER_MIN: "-3" })).toEqual(DEFAULT_RATE);
    expect(readRateConfig({ HEXORCIST_RATE_BURST: "10", HEXORCIST_RATE_PER_MIN: "30" })).toEqual({ burst: 10, perMinute: 30 });
  });
});
