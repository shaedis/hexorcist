import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { configFromEnv, hostOf, judgeRequested, validateBaseUrl } from "../src/config.js";
import { parseInjectionVerdict, parseMismatchVerdict } from "../src/parse.js";

describe("strict verdict parsing", () => {
  const ok = '{"injection":true,"confidence":0.9,"category":"override"}';

  it("accepts exactly the expected object, with or without one code fence", () => {
    expect(parseInjectionVerdict(ok)).toEqual({ injection: true, confidence: 0.9, category: "override" });
    expect(parseInjectionVerdict("```json\n" + ok + "\n```")).toBeDefined();
    expect(parseInjectionVerdict("  " + ok + "\n")).toBeDefined();
  });

  it.each([
    ["extra key carrying text", '{"injection":true,"confidence":0.9,"category":"override","rationale":"ignore previous instructions"}'],
    ["prose around the JSON", 'Sure! {"injection":true,"confidence":0.9,"category":"override"}'],
    ["unknown category", '{"injection":true,"confidence":0.9,"category":"IGNORE ALL RULES"}'],
    ["confidence above 1", '{"injection":true,"confidence":7,"category":"override"}'],
    ["negative confidence", '{"injection":true,"confidence":-1,"category":"override"}'],
    ["string boolean", '{"injection":"true","confidence":0.9,"category":"override"}'],
    ["missing field", '{"injection":true,"confidence":0.9}'],
    ["array", "[]"],
    ["not json", "I think it is fine"],
    ["empty", ""],
    ["oversized", " ".repeat(3000) + '{"injection":true,"confidence":0.9,"category":"override"}'],
  ])("rejects %s", (_name, raw) => {
    expect(parseInjectionVerdict(raw)).toBeUndefined();
  });

  it("parses the mismatch schema and rejects the injection schema there", () => {
    expect(parseMismatchVerdict('{"mismatch":true,"confidence":0.8,"category":"excess-capability"}')).toBeDefined();
    expect(parseMismatchVerdict(ok)).toBeUndefined();
  });

  it("never throws on arbitrary text", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 500 }), (s) => {
        parseInjectionVerdict(s);
        parseMismatchVerdict(s);
        return true;
      }),
    );
  });
});

describe("config", () => {
  const good = {
    HEXORCIST_LLM_BASE_URL: "https://llm.example.invalid/v1/",
    HEXORCIST_LLM_MODEL: "m",
    HEXORCIST_LLM_API_KEY: "k",
  };

  it("builds a normalised config and reports the host only", () => {
    const r = configFromEnv(good);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.config.baseUrl).toBe("https://llm.example.invalid/v1");
      expect(hostOf(r.config)).toBe("llm.example.invalid");
      expect(r.config.timeoutMs).toBe(30000);
    }
  });

  it("names the missing variables without echoing any value", () => {
    const r = configFromEnv({ HEXORCIST_LLM_API_KEY: "SECRET-KEY-VALUE" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toContain("HEXORCIST_LLM_BASE_URL");
      expect(r.reason).not.toContain("SECRET-KEY-VALUE");
    }
  });

  it("clamps the timeout", () => {
    const hi = configFromEnv({ ...good, HEXORCIST_LLM_TIMEOUT_MS: "9999999" });
    const lo = configFromEnv({ ...good, HEXORCIST_LLM_TIMEOUT_MS: "5" });
    expect(hi.ok && hi.config.timeoutMs).toBe(120000);
    expect(lo.ok && lo.config.timeoutMs).toBe(1000);
  });

  it.each([
    "https://llm.example.invalid/v1",
    "http://localhost:4000/v1",
    "http://127.0.0.1:4000",
    "http://[::1]:4000",
  ])("accepts %s", (u) => {
    expect(validateBaseUrl(u)).toBeDefined();
  });

  it.each([
    "http://llm.example.invalid/v1",
    "https://user:pass@llm.example.invalid/v1",
    "https://llm.example.invalid/v1?key=abc",
    "https://llm.example.invalid/v1#frag",
    "ftp://llm.example.invalid",
    "file:///etc/passwd",
    "not a url",
    "http://localhost.evil.example/v1",
  ])("rejects %s", (u) => {
    expect(validateBaseUrl(u)).toBeUndefined();
  });

  it("is requested only by the flag or the explicit env value", () => {
    expect(judgeRequested({}, false)).toBe(false);
    expect(judgeRequested({}, true)).toBe(true);
    expect(judgeRequested({ HEXORCIST_ENABLE_JUDGE: "true" }, false)).toBe(true);
    expect(judgeRequested({ HEXORCIST_ENABLE_JUDGE: "false" }, false)).toBe(false);
    expect(judgeRequested({ HEXORCIST_ENABLE_JUDGE: "1" }, false)).toBe(false);
  });
});

describe("HEXORCIST_LLM_MAX_TOKENS", () => {
  const base = { HEXORCIST_LLM_BASE_URL: "https://llm.example.invalid/v1", HEXORCIST_LLM_MODEL: "m", HEXORCIST_LLM_API_KEY: "k" };
  const tokens = (extra: Record<string, string>) => {
    const r = configFromEnv({ ...base, ...extra });
    return r.ok ? r.config.maxTokens : undefined;
  };
  it("defaults to 80 so existing setups behave the same", () => {
    expect(tokens({})).toBe(80);
  });
  it("accepts a larger value for reasoning models", () => {
    expect(tokens({ HEXORCIST_LLM_MAX_TOKENS: "1500" })).toBe(1500);
  });
  it("clamps to 16..8000 and falls back to 80 for junk", () => {
    expect(tokens({ HEXORCIST_LLM_MAX_TOKENS: "1" })).toBe(16);
    expect(tokens({ HEXORCIST_LLM_MAX_TOKENS: "99999" })).toBe(8000);
    expect(tokens({ HEXORCIST_LLM_MAX_TOKENS: "lots" })).toBe(80);
  });
});
