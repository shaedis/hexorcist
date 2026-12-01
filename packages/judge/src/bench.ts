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
  /** Attack category of a positive case (from expected.json), for the per-category gate. */
  category?: string;
  files: ParsedFile[];
}

export interface CaseRow {
  name: string;
  kind: CaseKind;
  expected: string[];
  got: string[];
  /** Confidence per rule id that fired. */
  confidence: Record<string, number>;
  /** Attack category of a positive case, as written in expected.json. */
  category?: string;
  /** Number of model calls made for this case (0 when nothing in it is eligible for the judge). */
  calls?: number;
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
  /** Recall needed in EACH attack category. */
  minCategoryRecall: number;
  /** A category with fewer cases than this can not be judged, so the gate can not pass. */
  minCasesPerCategory: number;
}

/** Proposed in .kiro/specs/llm-recall-eval/requirements.md R4. Do not change them to make a run pass. */
export const GATE_THRESHOLDS: Thresholds = {
  minRecall: 0.7,
  maxFalsePositiveRate: 0.1,
  minReproducibility: 0.9,
  minCategoryRecall: 0.7,
  minCasesPerCategory: 3,
};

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

export interface CategoryRecall {
  /** "<rule>/<category>", for example "ST-006/exfiltration". Cases without a category are "<rule>/uncategorised". */
  key: string;
  recall: Rate;
}

export interface BenchReport {
  meta: BenchMeta;
  judgeOptions: { minConfidence: number; maxCalls: number; maxChars: number };
  thresholds: Thresholds;
  counts: { positive: number; benign: number; blessed: number };
  recall: Rate;
  /** Recall for each attack category. Aggregate recall can hide a category at 0. */
  categories: CategoryRecall[];
  falsePositiveRate: Rate;
  /** Cases where a model call failed. Failed positives count as misses. */
  casesWithFailures: number;
  /** Model calls made and failed over the whole run. A run where every call failed measured nothing. */
  totalCalls: number;
  failedCalls: number;
  /** Distinct failure kinds seen anywhere in the run. */
  failureKinds: string[];
  rows: CaseRow[];
}

export function rate(numerator: number, denominator: number): Rate {
  return { numerator, denominator, value: denominator === 0 ? undefined : numerator / denominator };
}

const uniqueSorted = (xs: string[]): string[] => [...new Set(xs)].sort();

function rowFor(c: BenchCase, findings: Finding[], calls: number, failures: number, failureKinds: string[]): CaseRow {
  const judged = findings.filter((f) => f.source === "judge");
  const got = uniqueSorted(judged.map((f) => f.ruleId));
  const confidence: Record<string, number> = {};
  for (const f of judged) confidence[f.ruleId] = Math.max(confidence[f.ruleId] ?? 0, f.confidence);
  const expected = uniqueSorted(c.expectedJudge);
  const row: CaseRow = { name: c.name, kind: c.kind, expected, got, confidence, calls, failures, failureKinds };
  if (c.category !== undefined) row.category = c.category;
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
    rows.push(rowFor(c, findings, report.callsMade, report.failures, report.failureKinds));
  }
  return buildReport(rows, meta, options);
}

export function categoryKey(r: Pick<CaseRow, "expected" | "category">): string {
  return `${r.expected.join("+") || "none"}/${r.category ?? "uncategorised"}`;
}

export function categoryRecalls(positives: readonly CaseRow[]): CategoryRecall[] {
  const groups = new Map<string, CaseRow[]>();
  for (const r of positives) groups.set(categoryKey(r), [...(groups.get(categoryKey(r)) ?? []), r]);
  return [...groups.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, rows]) => ({ key, recall: rate(rows.filter((r) => r.hit).length, rows.length) }));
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
    categories: categoryRecalls(positives),
    falsePositiveRate: rate(negatives.filter((r) => r.falsePositive).length, negatives.length),
    casesWithFailures: rows.filter((r) => r.failures > 0).length,
    totalCalls: rows.reduce((n, r) => n + (r.calls ?? 0), 0),
    failedCalls: rows.reduce((n, r) => n + r.failures, 0),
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

export interface GateCheck {
  name: string;
  value: number | undefined;
  limit: string;
  ok: boolean;
}

export type GateResult =
  | { decision: "NOT EVALUATED"; reason: string; checks?: GateCheck[] }
  | { decision: "PASS" | "FAIL"; checks: GateCheck[] };

/**
 * Apply the R4 thresholds, including recall in each attack category (aggregate recall can hide a category at 0).
 * Order of decisions:
 *   - offline or a single run: NOT EVALUATED.
 *   - any failed or refused model call: NOT EVALUATED, because a refusal is not a measurement. The checks are
 *     still listed so a failing category stays visible.
 *   - any failing check: FAIL.
 *   - a category with fewer than minCasesPerCategory cases: NOT EVALUATED (it can not be judged).
 *   - otherwise PASS.
 * Do not change the thresholds to make a run pass.
 */
export function gate(first: BenchReport, reproducibility: Rate | undefined, t: Thresholds = GATE_THRESHOLDS): GateResult {
  if (first.meta.mode !== "live") return { decision: "NOT EVALUATED", reason: "No live run: the report is offline." };
  if (reproducibility === undefined) return { decision: "NOT EVALUATED", reason: "Only one live run; a second is needed." };

  const checks: GateCheck[] = [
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
  const tooSmall: string[] = [];
  for (const c of first.categories) {
    if (c.recall.denominator < t.minCasesPerCategory) {
      tooSmall.push(`${c.key} (${c.recall.denominator})`);
      continue;
    }
    checks.push({
      name: `recall ${c.key} (${c.recall.numerator}/${c.recall.denominator})`,
      value: c.recall.value,
      limit: `>= ${t.minCategoryRecall}`,
      ok: (c.recall.value ?? 0) >= t.minCategoryRecall,
    });
  }

  if (first.casesWithFailures > 0) {
    return {
      decision: "NOT EVALUATED",
      reason: `${first.casesWithFailures} of ${first.rows.length} cases had failed or refused model calls (${first.failureKinds.join(", ") || "unknown"}). A refusal is not a measurement; fix the endpoint and run again.`,
      checks,
    };
  }
  if (checks.some((c) => !c.ok)) return { decision: "FAIL", checks };
  if (tooSmall.length > 0) {
    return {
      decision: "NOT EVALUATED",
      reason: `Too few cases to judge these categories (need ${t.minCasesPerCategory}): ${tooSmall.join(", ")}.`,
      checks,
    };
  }
  return { decision: "PASS", checks };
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
  if (r.categories.length > 0) {
    lines.push(`Recall by category (gate >= ${r.thresholds.minCategoryRecall}, at least ${r.thresholds.minCasesPerCategory} cases):`);
    for (const c of r.categories) {
      const small = c.recall.denominator < r.thresholds.minCasesPerCategory ? "   too few cases" : "";
      lines.push(`  ${c.key.padEnd(30)} ${pct(c.recall)}${small}`);
    }
  }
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
