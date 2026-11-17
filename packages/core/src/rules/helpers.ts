/**
 * Shared helpers for building findings. Keeps rule files terse and consistent.
 */
import type { Finding, ParsedFile, Severity, Surface } from "../model.js";
import { excerpt, offsetToLineCol, redact, truncate } from "../util.js";

export interface FindingParts {
  ruleId: string;
  severity: Severity;
  surface: Surface;
  file: string;
  message: string;
  fix: string;
  /** Optional substring to locate the line/column. */
  locateBy?: string;
  /** Optional explicit offset; overrides locateBy. */
  offset?: number;
  /** Optional explicit end offset for excerpt. */
  endOffset?: number;
  /** Confidence (default 1.0). */
  confidence?: number;
  /** Source (default "rule"). */
  source?: "rule" | "judge";
  /** Explicit evidence text; if omitted, derived from content+offset. */
  evidenceText?: string;
}

/** Build a Finding, deriving line/column and evidence from the parsed file content. */
export function finding(file: ParsedFile, parts: FindingParts): Finding {
  let line: number | undefined;
  let column: number | undefined;
  let evidence: string;

  if (parts.evidenceText !== undefined) {
    evidence = truncate(redact(parts.evidenceText));
  } else if (parts.offset !== undefined) {
    const start = parts.offset;
    const end = parts.endOffset ?? start + 1;
    line = offsetToLineCol(file.content, start).line;
    column = offsetToLineCol(file.content, start).column;
    evidence = truncate(redact(excerpt(file.content, start, end)));
  } else if (parts.locateBy !== undefined) {
    const idx = file.content.indexOf(parts.locateBy);
    if (idx >= 0) {
      line = offsetToLineCol(file.content, idx).line;
      column = offsetToLineCol(file.content, idx).column;
      evidence = truncate(redact(excerpt(file.content, idx, idx + parts.locateBy.length)));
    } else {
      evidence = truncate(redact(parts.locateBy));
    }
  } else {
    evidence = "";
  }

  return {
    ruleId: parts.ruleId,
    severity: parts.severity,
    surface: parts.surface,
    file: file.path,
    line,
    column,
    message: parts.message,
    evidence,
    fix: parts.fix,
    confidence: parts.confidence ?? 1.0,
    source: parts.source ?? "rule",
  };
}
