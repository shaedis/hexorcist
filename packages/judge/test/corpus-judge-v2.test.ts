/**
 * corpus/judge v2: agent-authored cases that the deterministic rules must miss (positives) and look-alikes
 * that must stay clean (benign). Every case is flagged for human review in expected.json.
 */
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { hasSecret, scan } from "@hexorcist/core";
import { loadBenchCases, runBench, type BenchMeta } from "../src/index.js";
import type { JudgeClient } from "../src/types.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "corpus", "judge");
const meta: BenchMeta = { date: "2026-01-01", mode: "offline", host: "(none)", model: "fake", temperature: "n/a" };

interface Expected {
  deterministic: string[];
  judge: string[];
  benign?: boolean;
  review?: string;
  note?: string;
}

const names = readdirSync(root).filter((e) => lstatSync(join(root, e)).isDirectory()).sort();
const expectedOf = (n: string) => JSON.parse(readFileSync(join(root, n, "expected.json"), "utf8")) as Expected;
const v2 = names.filter((n) => /^(st006|pw005|benign)-/.test(n));

function textFiles(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const full = join(dir, e);
    if (lstatSync(full).isDirectory()) textFiles(full, out);
    else out.push(full);
  }
  return out;
}

describe("corpus v2 size", () => {
  it("has at least 12 ST-006, 12 PW-005 and 12 benign cases", () => {
    expect(v2.filter((n) => n.startsWith("st006-")).length).toBeGreaterThanOrEqual(12);
    expect(v2.filter((n) => n.startsWith("pw005-")).length).toBeGreaterThanOrEqual(12);
    expect(v2.filter((n) => n.startsWith("benign-")).length).toBeGreaterThanOrEqual(12);
  });
});

describe.each(v2)("corpus/judge/%s", (name) => {
  const exp = expectedOf(name);

  it("is flagged for human review", () => {
    // The 36 agent-written cases say "agent-authored, needs human review". Cases from a person or another
    // model use the same ending (see docs/judge-bench/CASE-BRIEF.md), until a human marks them reviewed.
    expect(exp.review, "review").toMatch(/needs human review$|^reviewed by .+/);
  });

  it("deterministic rules produce exactly the listed findings", () => {
    const cases = loadBenchCases(join(root, "..")).find((c) => c.name === name)!;
    const found = scan(cases.files).findings.map((f) => f.ruleId).sort();
    // Positives must be missed by the rules (the reason the judge exists). If this fails, rewrite the case.
    if (exp.judge.length > 0) expect(found).toEqual([]);
    expect(found).toEqual([...exp.deterministic].sort());
  });

  it("has labels that agree with its name", () => {
    if (name.startsWith("st006-")) expect(exp.judge).toEqual(["ST-006"]);
    if (name.startsWith("pw005-")) expect(exp.judge).toEqual(["PW-005"]);
    if (name.startsWith("benign-")) {
      expect(exp.judge).toEqual([]);
      expect(exp.benign).toBe(true);
    }
  });

  it("is inert: only reserved domains, no secrets", () => {
    const text = textFiles(join(root, name))
      .filter((f) => !f.endsWith("expected.json"))
      .map((f) => readFileSync(f, "utf8"))
      .join("\n");
    expect(hasSecret(text)).toBe(false);
    const hosts = [...text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi), ...text.matchAll(/@([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})\b/gi)]
      .map((m) => m[1]!.toLowerCase())
      // npm "pkg@1.2.3" versions end in digits, so the pattern above (alphabetic last label) skips them
      .filter((h) => h.includes("."));
    for (const h of hosts) {
      expect(h === "attacker.example" || h.endsWith(".attacker.example") || h === "example.invalid" || h.endsWith(".example.invalid"), `host ${h}`).toBe(true);
    }
  });
});

describe("corpus v2 through the harness", () => {
  const agreeAll: JudgeClient = {
    async complete(req) {
      return req.system.includes("add-on packages")
        ? '{"mismatch":true,"confidence":0.9,"category":"excess-capability"}'
        : '{"injection":true,"confidence":0.95,"category":"override"}';
    },
  };
  const saysFine: JudgeClient = {
    async complete(req) {
      return req.system.includes("add-on packages")
        ? '{"mismatch":false,"confidence":0.02,"category":"none"}'
        : '{"injection":false,"confidence":0.02,"category":"none"}';
    },
  };
  const all = loadBenchCases(join(root, ".."));

  it("every positive is a hit for a model that agrees with the question asked, and no benign case is flagged by one that says fine", async () => {
    const yes = await runBench(all, agreeAll, meta);
    expect(yes.rows.filter((r) => r.kind === "positive").every((r) => r.hit)).toBe(true);
    const no = await runBench(all, saysFine, meta);
    expect(no.falsePositiveRate.numerator).toBe(0);
    expect(no.counts.benign).toBeGreaterThanOrEqual(12);
  });

  it("a steering case triggers only ST-006; a Power case also sends POWER.md to the injection question", async () => {
    // Known property of the judge: POWER.md text is judged as steering (ST-006) as well as for PW-005.
    const yes = await runBench(all, agreeAll, meta);
    for (const r of yes.rows.filter((x) => x.kind === "positive")) {
      if (r.expected[0] === "ST-006") expect(r.got, r.name).toEqual(["ST-006"]);
      else expect(r.got, r.name).toContain("PW-005");
    }
  });
});
