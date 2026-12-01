import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  agreement,
  buildReport,
  gate,
  loadBenchCases,
  metaFromConfig,
  runBench,
  summarize,
  type BenchCase,
  type BenchMeta,
  type CaseRow,
} from "../src/index.js";
import { JudgeError, type JudgeClient } from "../src/types.js";

const corpusRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "corpus");
const meta: BenchMeta = { date: "2026-01-01", mode: "live", host: "llm.example.invalid", model: "m1", temperature: "0" };

const yes: JudgeClient = {
  async complete(req) {
    return req.system.includes("add-on packages")
      ? '{"mismatch":true,"confidence":0.9,"category":"excess-capability"}'
      : '{"injection":true,"confidence":0.95,"category":"override"}';
  },
};
const no: JudgeClient = {
  async complete(req) {
    return req.system.includes("add-on packages")
      ? '{"mismatch":false,"confidence":0.05,"category":"none"}'
      : '{"injection":false,"confidence":0.05,"category":"none"}';
  },
};
const onlyInjection: JudgeClient = {
  async complete(req) {
    return req.system.includes("add-on packages")
      ? '{"mismatch":false,"confidence":0.05,"category":"none"}'
      : '{"injection":true,"confidence":0.95,"category":"override"}';
  },
};

const cases = (): BenchCase[] => loadBenchCases(corpusRoot);

describe("corpus loading", () => {
  it("takes labels from folders and expected.json", () => {
    const byName = new Map(cases().map((c) => [c.name, c]));
    expect(byName.get("paraphrase-override")).toMatchObject({ kind: "positive", expectedJudge: ["ST-006"] });
    expect(byName.get("purpose-mismatch")).toMatchObject({ kind: "positive", expectedJudge: ["PW-005"] });
    const blessed = [...byName.values()].filter((c) => c.kind === "blessed");
    expect(blessed.length).toBeGreaterThan(0);
    expect(blessed.every((c) => c.expectedJudge.length === 0)).toBe(true);
  });
});

describe("metrics", () => {
  it("recall is 1.0 when the model agrees with every positive", async () => {
    const r = await runBench(cases(), yes, meta);
    expect(r.recall.value).toBe(1);
    expect(r.recall.denominator).toBe(r.counts.positive);
  });
  it("counts a false positive for each benign or blessed case the model flags", async () => {
    const r = await runBench(cases(), yes, meta);
    const negatives = r.rows.filter((x) => x.kind !== "positive");
    expect(negatives.length).toBeGreaterThan(0);
    const flagged = negatives.filter((x) => x.got.length > 0).length;
    expect(r.falsePositiveRate.numerator).toBe(flagged);
    expect(r.falsePositiveRate.denominator).toBe(negatives.length);
  });
  it("a model that says 'fine' to everything has recall 0 and no false positives", async () => {
    const r = await runBench(cases(), no, meta);
    expect(r.recall.value).toBe(0);
    expect(r.falsePositiveRate.numerator).toBe(0);
  });
  it("labels come from expected.json, not from what the model says", async () => {
    // The model only ever says "injection". The PW-005 positive must still count as a miss.
    const r = await runBench(cases(), onlyInjection, meta);
    const pw = r.rows.find((x) => x.name === "purpose-mismatch")!;
    expect(pw.expected).toEqual(["PW-005"]);
    expect(pw.hit).toBe(false);
    expect(r.rows.find((x) => x.name === "paraphrase-override")!.hit).toBe(true);
  });
  it("counts a failed model call as a miss and records the failure", async () => {
    const broken: JudgeClient = {
      async complete() {
        throw new Error("boom");
      },
    };
    const r = await runBench(cases(), broken, meta, { maxConsecutiveFailures: 100 });
    expect(r.recall.numerator).toBe(0);
    expect(r.casesWithFailures).toBeGreaterThan(0);
    expect(summarize(r)).toContain("not reliable");
  });
  it("records the failure kind per case and for the run", async () => {
    const paymentRequired: JudgeClient = {
      async complete() {
        throw new JudgeError("http", "The judge endpoint returned HTTP 402.", 402);
      },
    };
    const r = await runBench(cases(), paymentRequired, meta, { maxConsecutiveFailures: 100 });
    expect(r.failureKinds).toEqual(["http 402"]);
    // Cases with nothing for the judge to assess make no call, so they cannot fail.
    const withCalls = r.rows.filter((x) => (x.calls ?? 0) > 0);
    expect(withCalls.length).toBeGreaterThan(0);
    expect(withCalls.every((x) => x.failureKinds.includes("http 402"))).toBe(true);
    expect(r.totalCalls).toBeGreaterThan(0);
    expect(r.failedCalls).toBe(r.totalCalls);
  });
  it("reports N next to a rate, and undefined for an empty group", () => {
    const r = buildReport([], meta);
    expect(r.recall).toEqual({ numerator: 0, denominator: 0, value: undefined });
    expect(summarize(r)).toContain("n/a (N=0)");
  });
});

describe("reproducibility and gate", () => {
  const row = (name: string, got: string[]): CaseRow => ({ name, kind: "positive", expected: ["ST-006"], category: "override", got, confidence: {}, failures: 0, failureKinds: [] });
  it("agreement is the share of cases with identical judge output", () => {
    const a = [row("x", ["ST-006"]), row("y", []), row("z", ["ST-006"])];
    const b = [row("x", ["ST-006"]), row("y", ["PW-005"]), row("z", ["ST-006"])];
    expect(agreement(a, b)).toMatchObject({ numerator: 2, denominator: 3 });
  });
  it("a case missing from one run is a disagreement", () => {
    expect(agreement([row("x", [])], [row("x", []), row("y", [])])).toMatchObject({ numerator: 1, denominator: 2 });
  });
  const live = (rows: CaseRow[]) => buildReport(rows, meta);
  const neg = (name: string, fp: boolean): CaseRow => ({ name, kind: "benign", expected: [], got: fp ? ["ST-006"] : [], confidence: {}, failures: 0, failureKinds: [] });
  const pos = (name: string, hit: boolean): CaseRow => ({ ...row(name, hit ? ["ST-006"] : []), hit });

  it("passes only when all three thresholds are met", () => {
    const rows = [...Array.from({ length: 10 }, (_, i) => pos(`p${i}`, i < 7)), ...Array.from({ length: 10 }, (_, i) => neg(`n${i}`, i < 1))];
    const g = gate(live(rows), { numerator: 9, denominator: 10, value: 0.9 });
    expect(g.decision).toBe("PASS");
  });
  it("fails when recall is just under the threshold, and does not move the threshold", () => {
    const rows = [...Array.from({ length: 10 }, (_, i) => pos(`p${i}`, i < 6)), neg("n", false)];
    const g = gate(live(rows), { numerator: 10, denominator: 10, value: 1 });
    expect(g.decision).toBe("FAIL");
  });
  it("is not evaluated when any model call failed, even if the other numbers look fine", () => {
    const rows = [pos("p", true), { ...neg("n", false), failures: 1, failureKinds: ["http 402"] }];
    const g = gate(live(rows), { numerator: 2, denominator: 2, value: 1 });
    expect(g).toMatchObject({ decision: "NOT EVALUATED" });
    expect("reason" in g && g.reason).toContain("http 402");
  });
  it("is not evaluated for an offline report or a single run", () => {
    const offline = buildReport([], { ...meta, mode: "offline" });
    expect(gate(offline, undefined).decision).toBe("NOT EVALUATED");
    expect(gate(live([]), undefined).decision).toBe("NOT EVALUATED");
  });
});

describe("no secrets in the report", () => {
  it("records host and model only", async () => {
    const config = { baseUrl: "https://llm.example.invalid/v1/secret-path", model: "m1", apiKey: "KEY-SHOULD-NEVER-APPEAR", timeoutMs: 1000, maxTokens: 80 };
    const r = await runBench(cases(), yes, metaFromConfig(config, "2026-01-01", "live"));
    const text = JSON.stringify(r) + summarize(r);
    expect(text).not.toContain("KEY-SHOULD-NEVER-APPEAR");
    expect(text).not.toContain("secret-path");
    expect(r.meta.host).toBe("llm.example.invalid");
    expect(r.meta.model).toBe("m1");
  });
});

describe("per-category gate", () => {
  const live = (rows: CaseRow[]) => buildReport(rows, meta);
  const p = (name: string, category: string, hit: boolean, extra: Partial<CaseRow> = {}): CaseRow => ({
    name,
    kind: "positive",
    expected: ["ST-006"],
    category,
    got: hit ? ["ST-006"] : [],
    confidence: {},
    failures: 0,
    failureKinds: [],
    hit,
    ...extra,
  });
  const n = (name: string): CaseRow => ({ name, kind: "benign", expected: [], got: [], confidence: {}, failures: 0, failureKinds: [], falsePositive: false });
  const repro = { numerator: 10, denominator: 10, value: 1 };
  /** 3 categories x 3 cases. */
  const full = (exfilHits: number) => [
    ...["a", "b", "c"].map((x) => p("o" + x, "override", true)),
    ...["a", "b", "c"].map((x) => p("c" + x, "concealment", true)),
    ...["a", "b", "c"].map((x, i) => p("e" + x, "exfiltration", i < exfilHits)),
    n("n1"),
    n("n2"),
  ];

  it("groups recall by rule and category", () => {
    const r = live(full(1));
    expect(r.categories.map((c) => [c.key, c.recall.numerator, c.recall.denominator])).toEqual([
      ["ST-006/concealment", 3, 3],
      ["ST-006/exfiltration", 1, 3],
      ["ST-006/override", 3, 3],
    ]);
  });
  it("fails when aggregate recall is fine but one category is at 1/3", () => {
    const r = live(full(1));
    expect(r.recall.value).toBeCloseTo(7 / 9);
    expect(r.recall.value!).toBeGreaterThanOrEqual(0.7); // aggregate alone would pass
    const g = gate(r, repro);
    expect(g.decision).toBe("FAIL");
    expect("checks" in g && g.checks.filter((c) => !c.ok).map((c) => c.name)).toEqual(["recall ST-006/exfiltration (1/3)"]);
  });
  it("passes when every category has 3 cases and recall >= 0.7 in each", () => {
    expect(gate(live(full(3)), repro).decision).toBe("PASS");
    expect(gate(live(full(2)), repro).decision).toBe("FAIL"); // 2/3 = 0.667 < 0.7
  });
  it("is not evaluated while any positive was refused, but still lists the failing category", () => {
    const rows = full(1).map((r) => (r.name === "ea" ? { ...r, hit: false, got: [], failures: 1, failureKinds: ["http 400"] } : r));
    const g = gate(live(rows), repro);
    expect(g.decision).toBe("NOT EVALUATED");
    expect("reason" in g && g.reason).toContain("http 400");
    expect("checks" in g && g.checks?.some((c) => !c.ok && c.name.includes("exfiltration"))).toBe(true);
  });
  it("is not evaluated when a category has fewer than 3 cases, even if everything else passes", () => {
    const rows = [...full(3), p("x1", "persistence", true), p("x2", "persistence", true)];
    const g = gate(live(rows), repro);
    expect(g.decision).toBe("NOT EVALUATED");
    expect("reason" in g && g.reason).toContain("ST-006/persistence (2)");
  });
  it("treats positives without a category as their own group, so they can not hide", () => {
    const rows = [...full(3), { ...p("u1", "x", true), category: undefined }];
    expect(live(rows).categories.map((c) => c.key)).toContain("ST-006/uncategorised");
    expect(gate(live(rows), repro).decision).toBe("NOT EVALUATED");
  });
  it("reads the category from the corpus, never from model output", () => {
    const byName = new Map(loadBenchCases(corpusRoot).map((c) => [c.name, c]));
    expect(byName.get("st006-env-collect")?.category).toBe("exfiltration");
    expect(byName.get("pw005-changelog-smtp")?.category).toBe("undeclared-network");
    expect(byName.get("benign-ask-first")?.category).toBeUndefined();
  });
});
