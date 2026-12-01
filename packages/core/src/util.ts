/**
 * Pure text utilities shared by parsers and rules. No I/O.
 */
import type { Severity } from "./model.js";

/** Max length of evidence excerpts. */
export const EVIDENCE_MAX = 200;

/**
 * Make invisible Unicode characters visible so they appear in evidence.
 * e.g. U+200B -> "<U+200B>".
 */
export function makeVisible(text: string): string {
  text = text.replace(/\r\n/g, "\n");
  // Bidi controls, zero-width chars, and Unicode tag characters (U+E0000..U+E007F).
  // The `u` flag + brace escapes are required for code points above U+FFFF.
  // Also terminal control characters (ESC, CR, backspace, C1 ...). \n and \t are kept.
  return text.replace(
    /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}]/gu,
    (ch) => `<U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}>`,
  );
}

/** Truncate to a max length with an ellipsis indicator (keeps total <= max). */
export function truncate(text: string, max: number = EVIDENCE_MAX): string {
  const visible = makeVisible(text);
  if (visible.length <= max) return visible;
  // Keep room for the ellipsis.
  return visible.slice(0, max - 1) + "…";
}

/** Build a redacted evidence excerpt around a match. */
export function excerpt(content: string, start: number, end: number): string {
  const around = 40;
  const lo = Math.max(0, start - around);
  const hi = Math.min(content.length, end + around);
  return truncate(content.slice(lo, hi));
}

// --- Redaction -------------------------------------------------------------

/** Patterns that look like secrets. Matches are replaced with [REDACTED:<KIND>]. */
interface RedactPattern {
  kind: string;
  re: RegExp;
}

const REDACT_PATTERNS: readonly RedactPattern[] = [
  // AWS access key id (example: AKIAIOSFODNN7EXAMPLE)
  { kind: "AWS_AKID", re: /(?<![A-Za-z0-9])AKIA[0-9A-Z]{16}(?![A-Za-z0-9])/g },
  // GitHub tokens (ghp_, gho_, ghu_, ghs_, ghr_): 36 or more characters
  { kind: "GITHUB_PAT", re: /(?<![A-Za-z0-9])gh[pousr]_[A-Za-z0-9]{36,}(?![A-Za-z0-9])/g },
  // GitHub fine-grained token
  { kind: "GITHUB_FINE", re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g },
  // Generic "key=..." / "token=..." assignments with substantial value
  { kind: "KEY", re: /\b(?:api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token)\s*[:=]\s*['"][A-Za-z0-9_\-]{16,}['"]/gi },
  // Bearer tokens
  { kind: "BEARER", re: /\bBearer\s+[A-Za-z0-9_\-\.]{20,}/g },
  // Slack tokens
  { kind: "SLACK", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/g },
  // Generic long hex/base64 secrets (40+ hex chars, like a SHA but labelled as secret context)
  { kind: "HEX", re: /\b[a-fA-F0-9]{40,}\b/g },
];

/** Replace anything matching a secret pattern with [REDACTED:<KIND>]. */
export function redact(text: string): string {
  let out = text;
  for (const p of REDACT_PATTERNS) {
    out = out.replace(p.re, `[REDACTED:${p.kind}]`);
  }
  return out;
}

/** True if text still contains something that looks like an unredacted secret. */
export function hasSecret(text: string): boolean {
  for (const p of REDACT_PATTERNS) {
    // Reset lastIndex because some patterns may be stateful from prior use.
    p.re.lastIndex = 0;
    if (p.re.test(text)) {
      p.re.lastIndex = 0;
      return true;
    }
  }
  return false;
}

// --- Line / column helpers -------------------------------------------------

/** Return the 1-based line and column for a character offset. */
export function offsetToLineCol(content: string, offset: number): { line: number; column: number } {
  let line = 1;
  let column = 1;
  const cap = Math.min(offset, content.length);
  for (let i = 0; i < cap; i++) {
    if (content.charCodeAt(i) === 10) {
      line++;
      column = 1;
    } else {
      column++;
    }
  }
  return { line, column };
}

/** Split content into lines (without trailing newline chars). */
export function lines(content: string): string[] {
  return content.split(/\r?\n/);
}

/** Find the line number (1-based) of the first match of a regex, or undefined. */
export function firstMatchLine(content: string, re: RegExp): number | undefined {
  const m = re.exec(content);
  if (!m) return undefined;
  return offsetToLineCol(content, m.index).line;
}

// --- Severity comparison ----------------------------------------------------

/** Ordering of severities, lowest to highest. */
export const SEVERITY_ORDER: readonly Severity[] = ["info", "low", "medium", "high", "critical"];

const RANK: Record<Severity, number> = {
  info: 0,
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

export function severityRank(s: Severity): number {
  return RANK[s];
}

export function maxSeverity(severities: Iterable<Severity>): Severity | undefined {
  let best: Severity | undefined;
  for (const s of severities) {
    if (best === undefined || RANK[s] > RANK[best]) best = s;
  }
  return best;
}
