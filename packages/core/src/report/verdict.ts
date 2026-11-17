/**
 * Verdict + score. Both are pure functions of the findings.
 * See AGENTS.md §6: verdict is driven by the highest severity; score is
 * monotonic (adding a finding never lowers it).
 */
import type { Finding, Severity, Verdict } from "../model.js";
import { severityRank } from "../util.js";

const VERDICT_BY_HIGHEST: Record<Severity, Verdict> = {
  info: "Blessed",
  low: "Blessed",
  medium: "Uneasy",
  high: "Haunted",
  critical: "Possessed",
};

/** The highest severity among findings, or undefined if there are none. */
export function highestSeverity(findings: readonly Finding[]): Severity | undefined {
  let best: Severity | undefined;
  for (const f of findings) {
    if (best === undefined || severityRank(f.severity) > severityRank(best)) {
      best = f.severity;
    }
  }
  return best;
}

/** Pure verdict from findings (AGENTS.md §6). */
export function verdict(findings: readonly Finding[]): Verdict {
  const top = highestSeverity(findings);
  if (top === undefined) return "Blessed";
  return VERDICT_BY_HIGHEST[top];
}

/**
 * Monotonic possession score in [0, 100].
 * Each finding adds a weight based on severity; the total is clamped to 100.
 * Adding a finding can only increase or maintain the score (monotonic).
 */
export function score(findings: readonly Finding[]): number {
  const WEIGHT: Record<Severity, number> = {
    info: 1,
    low: 3,
    medium: 10,
    high: 25,
    critical: 50,
  };
  let total = 0;
  for (const f of findings) {
    total += WEIGHT[f.severity] * Math.max(0.1, f.confidence);
  }
  return Math.min(100, Math.round(total));
}
