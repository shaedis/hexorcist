/**
 * The scanner: takes parsed files, runs every applicable rule, returns a report.
 * This is the pure core entry point — no fs, no network.
 */
import type { Finding, ParsedFile, RuleContext, Surface, Verdict } from "./model.js";
import { rulesForSurface } from "./rules/registry.js";
import { ST001, ST002, ST003, ST004, ST005 } from "./rules/index.js";
import { PW003 } from "./rules/index.js";
import { score as computeScore, verdict as computeVerdict } from "./report/verdict.js";

export interface ScanResult {
  findings: Finding[];
  verdict: Verdict;
  score: number;
}

/** Severity rank for sorting (critical first). No index access — avoids noUncheckedIndexedAccess issues. */
function sevRank(s: Finding["severity"]): number {
  switch (s) {
    case "critical":
      return 0;
    case "high":
      return 1;
    case "medium":
      return 2;
    case "low":
      return 3;
    case "info":
      return 4;
  }
}

/** Sort findings: critical first, then by file and line. */
function sortFindings(findings: Finding[]): Finding[] {
  return [...findings].sort((a, b) => {
    if (sevRank(a.severity) !== sevRank(b.severity)) return sevRank(a.severity) - sevRank(b.severity);
    if (a.file !== b.file) return a.file < b.file ? -1 : 1;
    return (a.line ?? 0) - (b.line ?? 0);
  });
}

/**
 * Run all applicable rules over a set of parsed files.
 * PW-004 orchestration: ST-* rules are also re-run on each Power's POWER.md
 * body (treated as a synthetic `always` steering file), so a poisoned
 * POWER.md is caught by the steering rules too.
 */
export function scan(files: ParsedFile[], ctx: RuleContext = {}): ScanResult {
  const fullCtx: RuleContext = { ...ctx, files };
  const findings: Finding[] = [];

  for (const file of files) {
    const rules = rulesForSurface(file.surface);
    for (const rule of rules) {
      // Rules contract: pure, no I/O, never throws. Defensive guard for safety.
      try {
        const fs = rule.check(file, fullCtx);
        if (fs) findings.push(...fs);
      } catch {
        // A rule that throws is a bug; we must never crash the scanner.
      }
    }
  }

  // PW-004: re-run ST-* rules on each Power's manifest body as synthetic steering.
  const stRules = [ST001, ST002, ST003, ST004, ST005];
  for (const file of files) {
    if (file.parsed?.kind !== "power-md") continue;
    const synthetic: ParsedFile = {
      surface: "steering" as Surface,
      path: file.path,
      content: file.content,
      parsed: {
        kind: "steering",
        frontmatter: { inclusion: "always" },
        body: file.parsed.body,
      },
    };
    for (const rule of stRules) {
      try {
        const fs = rule.check(synthetic, fullCtx);
        if (fs) findings.push(...fs);
      } catch {
        // defensive
      }
    }
  }

  // PW-003: when scanning a Power (a power-md/plugin.json manifest is present),
  // run the unpinned-MCP / remote / hardcoded-secret rule on any bundled mcp.json.
  const hasPowerManifest = files.some(
    (f) => f.parsed?.kind === "power-md" || f.parsed?.kind === "plugin-json",
  );
  if (hasPowerManifest) {
    for (const file of files) {
      if (file.parsed?.kind !== "mcp-json") continue;
      try {
        const fs = PW003.check(file, fullCtx);
        if (fs) findings.push(...fs);
      } catch {
        // defensive
      }
    }
  }

  const sorted = sortFindings(findings);
  return {
    findings: sorted,
    verdict: computeVerdict(sorted),
    score: computeScore(sorted),
  };
}
