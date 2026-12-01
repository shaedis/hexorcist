/**
 * Property-based tests (fast-check) required by AGENTS.md §9.
 */
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { parse, scan, redact, hasSecret, toSarif, verdict, score } from "../src/index.js";
import { INVISIBLE_CHARS } from "../src/rules/st-002.js";
import type { Finding, ParsedFile, Severity } from "../src/model.js";

describe("property: parsers never throw", () => {
  it("parse() returns a ParsedFile (never throws) for any string", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 1000 }), (s) => {
        const result = parse(".kiro/hooks/x.json", s);
        expect(result).toBeTypeOf("object");
        expect(result.surface).toBeTypeOf("string");
        return true;
      }),
    );
  });

  it("parse() never throws on arbitrary bytes for a steering path", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 1000 }), (s) => {
        const result = parse(".kiro/steering/x.md", s);
        expect(result).toBeDefined();
        return true;
      }),
    );
  });
});

describe("property: ST-002 invisible-char injection", () => {
  const benign = "# Normal steering\n\nUse strict TypeScript. Nothing malicious here.\n";

  it("inserting any invisible char into benign text triggers ST-002", () => {
    fc.assert(
      fc.property(
        fc.nat({ max: INVISIBLE_CHARS.length - 1 }),
        fc.integer({ min: 0, max: benign.length }),
        (idx, pos) => {
          const ch = INVISIBLE_CHARS[idx]!;
          // A byte-order mark as the very first character is ordinary (precision-batch-1), not an attack.
          fc.pre(!(ch === "\uFEFF" && pos === 0));
          const injected = benign.slice(0, pos) + ch + benign.slice(pos);
          const file: ParsedFile = {
            surface: "steering",
            path: ".kiro/steering/x.md",
            content: injected,
            parsed: {
              kind: "steering",
              frontmatter: { inclusion: "always" },
              body: injected,
            },
          };
          const result = scan([file]);
          const ruleIds = result.findings.map((f) => f.ruleId);
          expect(ruleIds).toContain("ST-002");
          return true;
        },
      ),
    );
  });
});

describe("property: monotonic score", () => {
  it("adding a finding never decreases the score", () => {
    fc.assert(
      fc.property(fc.array(severityArb(), { maxLength: 20 }), fc.array(severityArb(), { maxLength: 5 }), (a, b) => {
        const findingsA = a.map((sev) => fakeFinding(sev));
        const findingsB = b.map((sev) => fakeFinding(sev));
        const before = score(findingsA);
        const after = score([...findingsA, ...findingsB]);
        expect(after).toBeGreaterThanOrEqual(before);
        return true;
      }),
    );
  });
});

describe("property: redaction removes all secrets", () => {
  it("no secret matching our patterns survives redact()", () => {
    const secretSamples = [
      "AKIAIOSFODNN7EXAMPLE",
      "ghp_FAKEFAKEFAKEFAKEFAKEFAKEFAKEFAKEFAKE",
      "xoxb-1234567890-abcdef",
      "api_key=AAAAAAAAAAAAAAAAAA",
      'token="AAAA0000BBBB1111CCCC2222"',
      "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9",
      "deadbeefdeadbeefdeadbeefdeadbeefdeadbeef",
    ];
    for (const s of secretSamples) {
      expect(hasSecret(redact(s)), `secret survived redaction: ${s}`).toBe(false);
    }
  });
});

describe("property: SARIF output validates shape", () => {
  it("toSarif() always produces a SARIF 2.1.0-shaped report", () => {
    fc.assert(
      fc.property(fc.array(severityArb(), { maxLength: 10 }), (sevs) => {
        const findings = sevs.map((sev) => fakeFinding(sev));
        const sarif = toSarif(findings, []);
        expect(sarif.version).toBe("2.1.0");
        expect(sarif.$schema).toBeTypeOf("string");
        expect(Array.isArray(sarif.runs)).toBe(true);
        const run = sarif.runs[0];
        expect(run).toBeDefined();
        expect(run!.tool.driver.name).toBeTypeOf("string");
        expect(Array.isArray(run!.results)).toBe(true);
        // Each result must have a ruleId and a message.text and a location.
        for (const r of run!.results) {
          expect(r.ruleId).toBeTypeOf("string");
          expect(r.message.text).toBeTypeOf("string");
          expect(r.locations.length).toBeGreaterThan(0);
        }
        return true;
      }),
    );
  });
});

describe("property: verdict is a pure function of highest severity", () => {
  it("verdict depends only on the highest-severity finding", () => {
    const cases: { sevs: Severity[]; expected: string }[] = [
      { sevs: [], expected: "Blessed" },
      { sevs: ["info", "low"], expected: "Blessed" },
      { sevs: ["info", "low", "medium"], expected: "Uneasy" },
      { sevs: ["medium", "low", "info"], expected: "Uneasy" },
      { sevs: ["high", "low"], expected: "Haunted" },
      { sevs: ["critical", "low"], expected: "Possessed" },
      { sevs: ["critical", "high", "medium", "low", "info"], expected: "Possessed" },
    ];
    for (const c of cases) {
      const findings = c.sevs.map((sev) => fakeFinding(sev));
      expect(verdict(findings)).toBe(c.expected);
    }
  });
});

// --- helpers ---------------------------------------------------------------

function severityArb(): fc.Arbitrary<Severity> {
  return fc.constantFrom("info", "low", "medium", "high", "critical");
}

function fakeFinding(sev: Severity): Finding {
  return {
    ruleId: "TEST",
    severity: sev,
    surface: "steering",
    file: "x.md",
    line: 1,
    message: "test finding",
    evidence: "test",
    fix: "test fix",
    confidence: 1.0,
    source: "rule",
  };
}

// --- generated-input properties --------------------------------------------

const ALNUM = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789".split("");
const alnum = (min: number, max: number) =>
  fc.array(fc.constantFrom(...ALNUM), { minLength: min, maxLength: max }).map((a) => a.join(""));

describe("property: redaction over generated secrets", () => {
  it("redacts generated AWS keys, GitHub tokens and key=value secrets", () => {
    const secretArb = fc.oneof(
      alnum(16, 16).map((s) => `AKIA${s.toUpperCase()}`),
      alnum(36, 60).map((s) => `ghp_${s}`),
      alnum(20, 40).map((s) => `api_key="${s}"`),
    );
    fc.assert(
      fc.property(secretArb, fc.string({ maxLength: 20 }), (secret, noise) => {
        const out = redact(`${noise} ${secret} ${noise}`);
        expect(out).not.toContain(secret.replace(/^api_key="/, "").replace(/"$/, ""));
        return true;
      }),
    );
  });
});

describe("property: verdict purity", () => {
  it("verdict ignores order and duplicates of lower-severity findings", () => {
    fc.assert(
      fc.property(fc.array(severityArb(), { maxLength: 15 }), (sevs) => {
        const a = verdict(sevs.map(fakeFinding));
        const b = verdict([...sevs].reverse().map(fakeFinding));
        const c = verdict([...sevs, ...sevs].map(fakeFinding));
        expect(b).toBe(a);
        expect(c).toBe(a);
        return true;
      }),
    );
  });
});

describe("property: every surface parses and scans without throwing", () => {
  const paths = [
    ".kiro/hooks/h.json",
    "x.kiro.hook",
    ".kiro/steering/s.md",
    "AGENTS.md",
    "POWER.md",
    "plugin.json",
    "mcp.json",
    ".kiro/settings/mcp.json",
    ".kiro/specs/f/requirements.md",
    ".kiro/agents/a.json",
    "SKILL.md",
  ];
  it("parse + scan return findings for arbitrary content on every path", () => {
    fc.assert(
      fc.property(fc.constantFrom(...paths), fc.string({ maxLength: 500 }), (path, content) => {
        const result = scan([parse(path, content)]);
        expect(Array.isArray(result.findings)).toBe(true);
        return true;
      }),
    );
  });
});
