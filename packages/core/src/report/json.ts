/**
 * JSON report output: a plain, stable structure for machines and the web UI.
 */
import type { Finding, Rule, Verdict } from "../model.js";

/** What the scan did and did not read. Lets a consumer tell "nothing found" from "not everything checked". */
export interface Coverage {
  filesScanned: number;
  /** Kiro files or paths that exist but were not read (too large, unreadable). */
  filesNotScanned: number;
  symlinksNotFollowed: number;
  foldersSkipped: string[];
  /** True when something that could hold findings was not read, or the file limit stopped the scan. */
  incomplete: boolean;
}

export interface JsonReport {
  tool: { name: string; version: string };
  verdict: Verdict;
  score: number;
  summary: Record<string, number>;
  findings: Finding[];
  coverage?: Coverage;
}

export function toJsonReport(
  findings: readonly Finding[],
  verdictValue: Verdict,
  scoreValue: number,
  _rules: readonly Rule[],
  coverage?: Coverage,
): JsonReport {
  const summary: Record<string, number> = {};
  for (const f of findings) {
    summary[f.severity] = (summary[f.severity] ?? 0) + 1;
    summary[f.ruleId] = (summary[f.ruleId] ?? 0) + 1;
  }
  return {
    tool: { name: "Hexorcist", version: "0.1.0" },
    verdict: verdictValue,
    score: scoreValue,
    summary,
    findings: [...findings],
    ...(coverage ? { coverage } : {}),
  };
}
