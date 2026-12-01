/**
 * `hexorcist bench:judge`: measure the LLM judge against corpus/judge and corpus/blessed.
 * Thin wrapper. The metrics live in @hexorcist/judge. Prompts, file text and keys are never printed.
 * Only inert corpus fixtures are sent to the endpoint.
 */
import { join } from "node:path";
import {
  agreement,
  configFromEnv,
  createOpenAiCompatibleClient,
  gate,
  hostOf,
  metaFromConfig,
  runBenchFromCorpus,
  summarize,
  writeReport,
  type BenchMeta,
  type BenchReport,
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

  const runs: BenchReport[] = [];
  const runCount = o.offline ? 1 : Math.max(1, Math.min(5, Math.round(o.runs)));
  for (let i = 1; i <= runCount; i++) {
    const report = await runBenchFromCorpus(corpusRoot, client, meta);
    runs.push(report);
    if (!o.offline) notes.push(`Wrote ${writeReport(o.outDir, report, `run${i}`)}`);
  }

  const first = runs[0]!;
  const repro = runs[1] ? agreement(first.rows, runs[1].rows) : undefined;
  lines.push(summarize(first, repro));
  const g = gate(first, repro);
  lines.push("", `Gate: ${g.decision}`);
  if (g.decision === "NOT EVALUATED") lines.push(g.reason);
  else for (const c of g.checks) lines.push(`  ${c.name}: ${c.value === undefined ? "n/a" : c.value.toFixed(3)} (${c.limit}) ${c.ok ? "ok" : "FAILED"}`);
  return { code: 0, lines, notes };
}
