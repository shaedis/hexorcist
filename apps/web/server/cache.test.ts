import { describe, expect, it } from "vitest";
import { cacheKey, TtlCache } from "./cache.js";

describe("TtlCache", () => {
  it("returns a value until the TTL passes, then drops it", () => {
    let t = 0;
    const c = new TtlCache<number>(1000, 10, () => t);
    c.set("k", 1);
    t = 999;
    expect(c.get("k")).toBe(1);
    t = 1000;
    expect(c.get("k")).toBeUndefined();
    expect(c.size).toBe(0);
  });
  it("evicts the oldest entry beyond the maximum", () => {
    const c = new TtlCache<number>(1000, 2, () => 0);
    c.set("a", 1);
    c.set("b", 2);
    c.set("c", 3);
    expect(c.get("a")).toBeUndefined();
    expect(c.get("b")).toBe(2);
    expect(c.get("c")).toBe(3);
    expect(c.size).toBe(2);
  });
  it("defaults to 15 minutes and 200 entries", () => {
    let t = 0;
    const c = new TtlCache<number>(undefined, undefined, () => t);
    for (let i = 0; i < 250; i++) c.set(String(i), i);
    expect(c.size).toBe(200);
    t = 15 * 60_000 - 1;
    expect(c.get("249")).toBe(249);
    t = 15 * 60_000;
    expect(c.get("249")).toBeUndefined();
  });
});

describe("cacheKey", () => {
  it("lower-cases owner and repo but not ref or subpath", () => {
    expect(cacheKey({ owner: "Acme", repo: "Power", ref: "Main", subpath: "A/b" })).toBe("acme/power@Main:A/b");
    expect(cacheKey({ owner: "a", repo: "b", subpath: "" })).toBe("a/b@HEAD:");
  });
});
