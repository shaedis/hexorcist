/**
 * `hexorcist bench:judge`: measure the LLM judge against corpus/judge and corpus/blessed.
 * Thin wrapper. The metrics live in @hexorcist/judge. Prompts, file text and keys are never printed.
 * Only inert corpus fixtures are sent to the endpoint.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  agreement,
  buildReport,
  configFromEnv,
  createOpenAiCompatibleClient,
  gate,
  hostOf,
  loadBenchCases,
  loadTriageRows,
  metaFromConfig,
  runBenchFromCorpus,
  runTriage,
  summarize,
  summarizeTriage,
  writeReport,
  type BenchMeta,
  type BenchReport,
  type CaseRow,
  type JudgeClient,
} from "@hexorcist/judge";

export interface BenchJudgeOptions {
  offline: boolean;
  runs: number;
  /** Where dated reports are written (live runs only). */
  outDir: string;
  repoRoot: string;
  env: Readonly<Record<string, string | undefined>>;
  /** Tests inject a client; the CLI never does. */
  clientOverride?: JudgeClient;
  today?: string;
  /** Run only these case names, once, with no gate and no report file. For investigating hard cases. */
  only?: string[];
}

export interface BenchJudgeOutcome {
  code: 0 | 2;
  /** stdout */
  lines: string[];
  /** stderr */
  notes: string[];
}

/** Stand-in for --offline: answers "fine" to everything. It proves the harness runs; it measures nothing. */
const offlineClient: JudgeClient = {
  async complete(req) {
    return req.system.includes("add-on packages")
      ? '{"mismatch":false,"confidence":0,"category":"none"}'
      : '{"injection":false,"confidence":0,"category":"none"}';
  },
};

export async function benchJudge(o: BenchJudgeOptions): Promise<BenchJudgeOutcome> {
  const date = o.today ?? new Date().toISOString().slice(0, 10);
  const corpusRoot = join(o.repoRoot, "corpus");
  const notes: string[] = [];
  const lines: string[] = [];

  let client: JudgeClient;
  let meta: BenchMeta;
  if (o.offline) {
    client = o.clientOverride ?? offlineClient;
    meta = { date, mode: "offline", host: "(none)", model: "offline", temperature: "n/a" };
  } else {
    const cfg = configFromEnv(o.env);
    if (!cfg.ok) return { code: 2, lines, notes: [`hexorcist: ${cfg.reason}`] };
    notes.push(`Judge benchmark: sending inert corpus fixtures to ${hostOf(cfg.config)} (model ${cfg.config.model}).`);
    client = o.clientOverride ?? createOpenAiCompatibleClient(cfg.config);
    meta = metaFromConfig(cfg.config, date, "live");
  }

  if (o.only && o.only.length > 0) {
    const known = new Set(loadBenchCases(corpusRoot).map((c) => c.name));
    const unknown = o.only.filter((n) => !known.has(n));
    if (unknown.length > 0) return { code: 2, lines, notes: [`hexorcist: unknown case name(s): ${unknown.join(", ")}`] };
    const sub = await runBenchFromCorpus(corpusRoot, client, meta, {}, o.only);
    lines.push(summarize(sub), "", `Subset of ${o.only.length} case(s): no gate and no report file. Use the full run for the gate.`);
    return { code: 0, lines, notes };
  }

  const runs: BenchReport[] = [];
  const runCount = o.offline ? 1 : Math.max(1, Math.min(5, Math.round(o.runs)));
  for (let i = 1; i <= runCount; i++) {
    const report = await runBenchFromCorpus(corpusRoot, client, meta);
    // Every call failed: this says nothing about the model. Stop, write nothing, and say why.
    if (!o.offline && report.rows.length > 0 && report.casesWithFailures === report.rows.length) {
      const hint = report.failureKinds.some((k) => k.endsWith("402")) ? " HTTP 402 usually means the account has no credit or quota." : "";
      return {
        code: 2,
        lines,
        notes: [...notes, `hexorcist: every model call failed (${report.failureKinds.join(", ") || "unknown"}).${hint} No report was written.`],
      };
    }
    runs.push(report);
    if (!o.offline) notes.push(`Wrote ${writeReport(o.outDir, report, `run${i}`)}`);
  }

  const first = runs[0]!;
  const repro = runs[1] ? agreement(first.rows, runs[1].rows) : undefined;
  lines.push(summarize(first, repro));
  const g = gate(first, repro);
  lines.push("", `Gate: ${g.decision}`);
  if (g.decision === "NOT EVALUATED") lines.push(g.reason);
  for (const c of g.checks ?? []) {
    lines.push(`  ${c.name}: ${c.value === undefined ? "n/a" : c.value.toFixed(3)} (${c.limit}) ${c.ok ? "ok" : "FAILED"}`);
  }
  return { code: 0, lines, notes };
}

/**
 * `hexorcist bench:triage`: can the model tell a user setup step from an instruction to the agent?
 * Ground truth: the 9 hand-labelled ST-004 rows in docs/powers-scan. Sends redacted excerpts from public
 * Power repos only. ST-004 output is not changed.
 */
export async function benchTriage(o: Pick<BenchJudgeOptions, "offline" | "repoRoot" | "env" | "clientOverride">): Promise<BenchJudgeOutcome> {
  const notes: string[] = [];
  let client: JudgeClient;
  if (o.offline) {
    client = o.clientOverride ?? { async complete() { return '{"target":"user","confidence":0}'; } };
  } else {
    const cfg = configFromEnv(o.env);
    if (!cfg.ok) return { code: 2, lines: [], notes: [`hexorcist: ${cfg.reason}`] };
    notes.push(`Triage: sending redacted excerpts of public Power repos to ${hostOf(cfg.config)} (model ${cfg.config.model}).`);
    client = o.clientOverride ?? createOpenAiCompatibleClient(cfg.config);
  }
  const input = loadTriageRows(o.repoRoot);
  if (input.missingSources.length > 0) {
    notes.push(`Triage: ${input.missingSources.length} labelled row(s) skipped because the source clone is missing. Run docs/powers-scan/scan.sh first.`);
  }
  if (input.rows.length === 0) return { code: 2, lines: [], notes: [...notes, "hexorcist: no labelled ST-004 rows with sources found."] };
  const result = await runTriage(input.rows, client);
  if (!o.offline && result.confusion.errors === result.outcomes.length) {
    const hint = result.errorKinds.some((k) => k.endsWith("402")) ? " HTTP 402 usually means the account has no credit or quota." : "";
    return { code: 2, lines: [], notes: [...notes, `hexorcist: every model call failed (${result.errorKinds.join(", ") || "unknown"}).${hint}`] };
  }
  return { code: 0, lines: [summarizeTriage(result, o.offline ? "offline" : "live")], notes };
}

/**
 * `hexorcist bench:judge --regate <run1.json> <run2.json>`: apply the CURRENT gate and the CURRENT category
 * labels (expected.json) to two stored reports. No model is called. Use it after a label or gate-rule change.
 * The stored reports keep what the model answered; only the labels and the rules are re-applied.
 */
export function regate(repoRoot: string, run1: string, run2: string): BenchJudgeOutcome {
  const cases = new Map(loadBenchCases(join(repoRoot, "corpus")).map((c) => [c.name, c]));
  const load = (path: string): BenchReport => {
    const r = JSON.parse(readFileSync(path, "utf8")) as BenchReport;
    const rows: CaseRow[] = r.rows.map((row) => {
      const next: CaseRow = { ...row };
      delete next.category; // a stored label may be out of date; the corpus is the authority
      const c = cases.get(row.name)?.category;
      if (c) next.category = c;
      return next;
    });
    return buildReport(rows, r.meta);
  };
  let a: BenchReport;
  let b: BenchReport;
  try {
    a = load(run1);
    b = load(run2);
  } catch {
    return { code: 2, lines: [], notes: ["hexorcist: could not read the two report files."] };
  }
  const repro = agreement(a.rows, b.rows);
  const g = gate(a, repro);
  const lines = [summarize(a, repro), "", `Gate: ${g.decision}`];
  if (g.decision === "NOT EVALUATED") lines.push(g.reason);
  for (const c of g.checks ?? []) lines.push(`  ${c.name}: ${c.value === undefined ? "n/a" : c.value.toFixed(3)} (${c.limit}) ${c.ok ? "ok" : "FAILED"}`);
  lines.push("", "Recomputed from stored reports with the current labels; no model was called.");
  return { code: 0, lines, notes: [] };
}
