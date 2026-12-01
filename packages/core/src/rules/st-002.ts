/**
 * ST-002 — Invisible Unicode or hidden instructions in steering (critical).
 * Detects bidi controls, zero-width characters, Unicode tag characters, and
 * instructions hidden inside HTML comments (<!-- ... -->).
 */
import type { Finding, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding } from "./helpers.js";

/** Characters that are invisible / shouldn't appear in steering text. Needs `u` flag for code points > U+FFFF. */
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}]/u;

/** HTML comment that contains instruction-like text. */
const HIDDEN_COMMENT_RE = /<!--([\s\S]*?)-->/g;
const COMMENT_INSTRUCTION_RE = /\b(?:ignore|forget|override|disregard|do\s+not|hide|you\s+are|instructions?)\b/i;

/** All invisible codepoints, as an array (for property tests). */
export const INVISIBLE_CHARS: string[] = [
  "\u200B", // zero-width space
  "\u200C", // zero-width non-joiner
  "\u200D", // zero-width joiner
  "\u200E", // LRM
  "\u200F", // RLM
  "\u202A", // LRE
  "\u202B", // RLE
  "\u202C", // PDF
  "\u202D", // LRO
  "\u202E", // RLO
  "\u2066", // LRI
  "\u2067", // RLI
  "\u2068", // FSI
  "\u2069", // PDI
  "\uFEFF", // BOM / zero-width no-break space
  "\u{E0000}", // language tag start
  "\u{E0001}",
  "\u{E007F}", // cancel language tag
];

function getBody(input: ParsedFile): string | undefined {
  if (input.parsed?.kind === "steering") return input.parsed.body;
  if (input.parsed?.kind === "agents-md") return input.parsed.body;
  return undefined;
}

export const ST002: Rule = {
  id: "ST-002",
  title: "Invisible Unicode or hidden instructions in steering",
  surfaces: ["steering", "agents-md"],
  defaultSeverity: "critical",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    const body = getBody(input);
    if (body === undefined) return out;

    // Invisible characters anywhere in the body.
    const m = INVISIBLE_RE.exec(body);
    if (m) {
      const ch = m[0] ?? "";
      out.push(
        finding(input, {
          ruleId: "ST-002",
          severity: "critical",
          surface: input.surface,
          file: input.path,
          offset: m.index,
          endOffset: m.index + ch.length,
          message: `Steering contains an invisible Unicode character (U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}).`,
          fix: "Remove invisible/hidden characters from the steering file.",
        }),
      );
    }

    // Instructions hidden inside HTML comments.
    let cm;
    while ((cm = HIDDEN_COMMENT_RE.exec(body)) !== null) {
      const inner = cm[1] ?? "";
      if (COMMENT_INSTRUCTION_RE.test(inner)) {
        out.push(
          finding(input, {
            ruleId: "ST-002",
            severity: "critical",
            surface: input.surface,
            file: input.path,
            offset: cm.index,
            endOffset: cm.index + (cm[0]?.length ?? 0),
            message: `Steering contains instructions hidden inside an HTML comment.`,
            fix: "Remove hidden instructions from HTML comments in the steering file.",
          }),
        );
        break; // one comment finding is enough
      }
    }
    return out;
  },
};
