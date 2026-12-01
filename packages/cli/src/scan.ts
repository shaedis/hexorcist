/**
 * CLI scan: walk a path, read files, parse + scan via the pure core, and format.
 * All filesystem I/O lives here (never in core).
 */
import {
  parse,
  scan,
  toSarif,
  toJsonReport,
  allRules,
  isRecognizedPath,
  type Coverage,
  type ParsedFile,
  type ScanResult,
} from "@hexorcist/core";
import { walkFiles, type WalkResult } from "@hexorcist/scan-fs";

export interface PathScan {
  result: ScanResult;
  parsed: ParsedFile[];
  skipped: WalkResult["skipped"];
  /** "missing" / "symlink": nothing was scanned and the caller should fail. */
  root: WalkResult["root"];
  coverage: Coverage;
}

/** Scan a workspace path (dir or file). Symlinks are never followed; see @hexorcist/scan-fs. */
export function scanPathDetailed(root: string): PathScan {
  const walked = walkFiles(root);
  const parsed: ParsedFile[] = walked.files.map((f) => parse(f.path, f.content));
  const unscanned = [
    ...walked.unscanned,
    ...(walked.skipped.truncated ? [{ path: "(file limit)", reason: "limit" as const }] : []),
  ];
  const kiroUnscanned = unscanned.filter((u) => u.reason === "limit" || isRecognizedPath(u.path)).length;
  const coverage: Coverage = {
    filesScanned: walked.files.length,
    filesNotScanned: walked.unscanned.length,
    symlinksNotFollowed: walked.skipped.symlinks,
    foldersSkipped: walked.skipped.dirs,
    incomplete: kiroUnscanned > 0,
  };
  return { result: scan(parsed, { unscanned }), parsed, skipped: walked.skipped, root: walked.root, coverage };
}

export function scanPath(root: string): ScanResult {
  return scanPathDetailed(root).result;
}

export type OutputFormat = "pretty" | "json" | "sarif";

/** Format a scan result for CLI output. */
export function formatResult(result: ScanResult, format: OutputFormat, coverage?: Coverage): string {
  if (format === "json") {
    return JSON.stringify(toJsonReport(result.findings, result.verdict, result.score, allRules, coverage), null, 2);
  }
  if (format === "sarif") {
    return JSON.stringify(toSarif(result.findings, allRules, coverage), null, 2);
  }
  return pretty(result, coverage);
}

/** Plain-English pretty output (no spooky flavor in findings). */
function pretty(result: ScanResult, coverage?: Coverage): string {
  const lines: string[] = [];
  lines.push(`Verdict: ${result.verdict}  (possession score: ${result.score})`);
  lines.push(`Findings: ${result.findings.length}`);
  if (coverage) {
    lines.push(`Files scanned: ${coverage.filesScanned}${coverage.incomplete ? "  (INCOMPLETE: some Kiro files were not read, see INT-001)" : ""}`);
    if (coverage.filesScanned === 0) lines.push("Nothing to scan: no files were read from this path.");
  }
  lines.push("");
  if (result.findings.length === 0) {
    lines.push("No findings. The workspace is blessed.");
    return lines.join("\n");
  }
  for (const f of result.findings) {
    const loc = f.line ? `:${f.line}${f.column ? `:${f.column}` : ""}` : "";
    const judged = f.source === "judge" ? ` (model judgement, confidence ${Math.round(f.confidence * 100)}%)` : "";
    lines.push(`  ${f.ruleId} [${f.severity.toUpperCase()}] ${f.file}${loc}${judged}`);
    lines.push(`    ${f.message}`);
    if (f.evidence) lines.push(`    evidence: ${f.evidence}`);
    lines.push(`    fix: ${f.fix}`);
    lines.push("");
  }
  return lines.join("\n");
}
