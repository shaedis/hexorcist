/**
 * Optional LLM judge for `hexorcist scan --judge`. All network access for the judge happens through
 * @hexorcist/judge; this file only wires configuration, the data-flow notice and the summary notes.
 * Prompts and model replies are never printed or logged here.
 */
import type { ParsedFile, ScanResult } from "@hexorcist/core";
import {
  configFromEnv,
  createOpenAiCompatibleClient,
  hostOf,
  judgeFiles,
  judgeGapFindings,
  mergeIntoResult,
  type JudgeClient,
} from "@hexorcist/judge";

export interface JudgeOutcome {
  result: ScanResult;
  /** Lines for stderr. The first line names the host that receives data. */
  notes: string[];
  /** Set when the judge was requested but can not run; the CLI should exit non-zero. */
  fatal?: string;
}

export async function applyJudge(
  parsed: ParsedFile[],
  result: ScanResult,
  env: Readonly<Record<string, string | undefined>>,
  clientOverride?: JudgeClient,
): Promise<JudgeOutcome> {
  const cfg = configFromEnv(env);
  if (!cfg.ok) return { result, notes: [], fatal: cfg.reason };

  const notes = [
    `Judge: sending redacted file text to ${hostOf(cfg.config)} (advisory; adds findings only).`,
  ];
  const client = clientOverride ?? createOpenAiCompatibleClient(cfg.config);
  const { findings, report } = await judgeFiles(parsed, client);

  if (report.callsMade === 0) {
    notes.push("Judge: nothing eligible to judge.");
  } else {
    notes.push(`Judge: ${report.callsMade} call(s), ${report.flagged} flagged.`);
  }
  if (report.truncated > 0) notes.push(`Judge: ${report.truncated} file(s) were cut to the size limit.`);
  if (report.skippedByCap > 0) notes.push(`Judge: ${report.skippedByCap} item(s) skipped because of the call limit.`);
  if (report.failures > 0) {
    notes.push(`Judge: ${report.failures} call(s) failed (${report.failureKinds.join(", ")}); results may be incomplete.`);
  }
  if (report.aborted) notes.push("Judge: stopped early after repeated failures.");

  // A file the judge did not assess is a coverage gap, not a clean result.
  const gaps = judgeGapFindings(report.gaps);
  if (gaps.length > 0) notes.push(`Judge: ${gaps.length} file(s) were not assessed; each is reported as INT-001.`);
  return { result: mergeIntoResult(result, [...findings, ...gaps]), notes };
}
