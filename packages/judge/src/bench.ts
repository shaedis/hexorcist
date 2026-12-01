/**
 * Judge benchmark: labels, metrics and the report. Pure; no I/O and no network.
 *
 * Labels come from the corpus (folder kind and expected.json), never from model output.
 * Every rate is reported with its N, and with per-case rows, so a small sample is visible.
 */
import type { Finding, ParsedFile } from "@hexorcist/core";
import { hostOf } from "./config.js";
import { judgeFiles } from "./judge.js";
import type { JudgeClient, JudgeConfig, JudgeOptions } from "./types.js";

export type CaseKind = "positive" | "benign" | "blessed";

export interface BenchCase {
  name: string;
  kind: CaseKind;
  /** Judge rule ids that must fire (positive) or that must not fire (benign, blessed: always empty). */
  expectedJudge: string[];
  files: ParsedFile[];
}

export interface CaseRow {
  name: string;
  kind: CaseKind;
  expected: string[];
  got: string[];
  /** Confidence per rule id that fired. */
  confidence: Record<string, number>;
  /** Number of model calls that failed for this case. */
  failures: number;
  /** Distinct failure kinds, such as "http 402" or "timeout". No bodies, no keys. */
  failureKinds: string[];
  /** positive: every expected rule fired. benign/blessed: n/a. */
  hit?: boolean;
  /** benign/blessed: some judge rule fired. positive: n/a. */
  falsePositive?: boolean;
}

export interface Rate {
  numerator: number;
  denominator: number;
  /** numerator / denominator, or undefined when there are no cases. */
  value: number | undefined;
}

export interface Thresholds {
  minRecall: number;
  maxFalsePositiveRate: number;
  minReproducibility: number;
}

/** Proposed in .kiro/specs/llm-recall-eval/requirements.md R4. Do not change them to make a run pass. */
export const GATE_THRESHOLDS: Thresholds = { minRecall: 0.7, maxFalsePositiveRate: 0.1, minReproducibility: 0.9 };

export interface BenchMeta {
  date: string;
  /** "live": a real endpoint answered. "offline": a stand-in client; the numbers are not a measurement. */
  mode: "live" | "offline";
  host: string;
  model: string;
  temperature: string;
}

/** Report metadata from a config. Takes host and model id only; the key and URL path never get in. */
export function metaFromConfig(config: JudgeConfig, date: string, mode: BenchMeta["mode"]): BenchMeta {
  return { date, mode, host: hostOf(config), model: config.model, temperature: "0 (set by the client)" };
}

export interface BenchReport {
  meta: BenchMeta;
  judgeOptions: { minConfidence: number; maxCalls: number; maxChars: number };
  thresholds: Thresholds;
  counts: { positive: number; benign: number; blessed: number };
  recall: Rate;
  falsePositiveRate: Rate;
  /** Cases where a model call failed. Failed positives count as misses. */
  casesWithFailures: number;
  /** Distinct failure kinds seen anywhere in the run. */
  failureKinds: string[];
  rows: CaseRow[];
}

export function rate(numerator: number, denominator: number): Rate {
  return { numerator, denominator, value: denominator === 0 ? undefined : numerator / denominator };
}

const uniqueSorted = (xs: string[]): string[] => [...new Set(xs)].sort();

function rowFor(c: BenchCase, findings: Finding[], failures: number, failureKinds: string[]): CaseRow {
  const judged = findings.filter((f) => f.source === "judge");
  const got = uniqueSorted(judged.map((f) => f.ruleId));
  const confidence: Record<string, number> = {};
  for (const f of judged) confidence[f.ruleId] = Math.max(confidence[f.ruleId] ?? 0, f.confidence);
  const expected = uniqueSorted(c.expectedJudge);
  const row: CaseRow = { name: c.name, kind: c.kind, expected, got, confidence, failures, failureKinds };
  if (c.kind === "positive") row.hit = expected.length > 0 && expected.every((id) => got.includes(id));
  else row.falsePositive = got.length > 0;
  return row;
}

/** Run every case through the judge with `client` and build the report. */
export async function runBench(
  cases: readonly BenchCase[],
  client: JudgeClient,
  meta: BenchMeta,
  options: JudgeOptions = {},
): Promise<BenchReport> {
  const rows: CaseRow[] = [];
  for (const c of cases) {
    const { findings, report } = await judgeFiles(c.files, client, options);
    rows.push(rowFor(c, findings, report.failures, report.failureKinds));
  }
  return buildReport(rows, meta, options);
}

export function buildReport(rows: CaseRow[], meta: BenchMeta, options: JudgeOptions = {}): BenchReport {
  const positives = rows.filter((r) => r.kind === "positive");
  const negatives = rows.filter((r) => r.kind !== "positive");
  return {
    meta,
    judgeOptions: {
      minConfidence: options.minConfidence ?? 0.7,
      maxCalls: options.maxCalls ?? 20,
      maxChars: options.maxChars ?? 8000,
    },
    thresholds: GATE_THRESHOLDS,
    counts: {
      positive: positives.length,
      benign: rows.filter((r) => r.kind === "benign").length,
      blessed: rows.filter((r) => r.kind === "blessed").length,
    },
    recall: rate(positives.filter((r) => r.hit).length, positives.length),
    falsePositiveRate: rate(negatives.filter((r) => r.falsePositive).length, negatives.length),
    casesWithFailures: rows.filter((r) => r.failures > 0).length,
    failureKinds: uniqueSorted(rows.flatMap((r) => r.failureKinds)),
    rows,
  };
}

/**
 * Share of cases where two runs produced the same set of judge rule ids. Rows are matched by case
 * name; a case missing from either run counts as a disagreement.
 */
export function agreement(a: readonly CaseRow[], b: readonly CaseRow[]): Rate {
  const byName = new Map(b.map((r) => [r.name, r]));
  const names = new Set([...a.map((r) => r.name), ...b.map((r) => r.name)]);
  let same = 0;
  for (const name of names) {
    const x = a.find((r) => r.name === name);
    const y = byName.get(name);
    if (x && y && x.got.join(",") === y.got.join(",")) same++;
  }
  return rate(same, names.size);
}

export type GateResult =
  | { decision: "NOT EVALUATED"; reason: string }
  | { decision: "PASS" | "FAIL"; checks: { name: string; value: number | undefined; limit: string; ok: boolean }[] };

/** Apply the R4 thresholds. Offline reports can never pass: they are not a measurement. */
export function gate(first: BenchReport, reproducibility: Rate | undefined, t: Thresholds = GATE_THRESHOLDS): GateResult {
  if (first.meta.mode !== "live") return { decision: "NOT EVALUATED", reason: "No live run: the report is offline." };
  // Failed calls are counted as misses, which would bias every number. Do not judge a run with failures.
  if (first.casesWithFailures > 0) {
    return {
      decision: "NOT EVALUATED",
      reason: `${first.casesWithFailures} of ${first.rows.length} cases had failed model calls (${first.failureKinds.join(", ") || "unknown"}). Fix the endpoint and run again.`,
    };
  }
  if (reproducibility === undefined) return { decision: "NOT EVALUATED", reason: "Only one live run; a second is needed." };
  const checks = [
    { name: "recall", value: first.recall.value, limit: `>= ${t.minRecall}`, ok: (first.recall.value ?? 0) >= t.minRecall },
    {
      name: "false positive rate",
      value: first.falsePositiveRate.value,
      limit: `<= ${t.maxFalsePositiveRate}`,
      ok: (first.falsePositiveRate.value ?? 1) <= t.maxFalsePositiveRate,
    },
    {
      name: "reproducibility",
      value: reproducibility.value,
      limit: `>= ${t.minReproducibility}`,
      ok: (reproducibility.value ?? 0) >= t.minReproducibility,
    },
  ];
  return { decision: checks.every((c) => c.ok) ? "PASS" : "FAIL", checks };
}

const pct = (r: Rate): string =>
  r.value === undefined ? "n/a (N=0)" : `${(r.value * 100).toFixed(1)}% (${r.numerator}/${r.denominator})`;

/** Short plain-text summary. Contains no prompts, no file text and no configuration values except host and model. */
export function summarize(r: BenchReport, repro?: Rate): string {
  const lines = [
    `Judge benchmark (${r.meta.mode}) ${r.meta.date}`,
    `Host: ${r.meta.host}   Model: ${r.meta.model}   Temperature: ${r.meta.temperature}`,
    `Cases: ${r.counts.positive} positive, ${r.counts.benign} benign, ${r.counts.blessed} blessed`,
    `Recall:               ${pct(r.recall)}   (gate >= ${r.thresholds.minRecall})`,
    `False positive rate:  ${pct(r.falsePositiveRate)}   (gate <= ${r.thresholds.maxFalsePositiveRate})`,
  ];
  if (repro) lines.push(`Reproducibility:      ${pct(repro)}   (gate >= ${r.thresholds.minReproducibility})`);
  if (r.casesWithFailures > 0) lines.push(`Cases with failed model calls: ${r.casesWithFailures} of ${r.rows.length} (${r.failureKinds.join(", ") || "unknown"}). These numbers are not reliable.`);
  if (r.meta.mode === "offline") lines.push("Offline: no model was asked. These numbers are not a measurement.");
  lines.push("", "case".padEnd(34) + "kind".padEnd(10) + "expected".padEnd(12) + "got".padEnd(12) + "confidence");
  for (const row of r.rows) {
    const conf = Object.entries(row.confidence).map(([k, v]) => `${k}:${v}`).join(" ") || "-";
    lines.push(
      row.name.slice(0, 33).padEnd(34) +
        row.kind.padEnd(10) +
        (row.expected.join(",") || "-").padEnd(12) +
        (row.got.join(",") || "-").padEnd(12) +
        conf,
    );
  }
  return lines.join("\n");
}
