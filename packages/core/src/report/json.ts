/**
 * JSON report output: a plain, stable structure for machines and the web UI.
 */
import type { Finding, Rule, Verdict } from "../model.js";

export interface JsonReport {
  tool: { name: string; version: string };
  verdict: Verdict;
  score: number;
  summary: Record<string, number>;
  findings: Finding[];
}

export function toJsonReport(
  findings: readonly Finding[],
  verdictValue: Verdict,
  scoreValue: number,
  _rules: readonly Rule[],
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
  };
}
