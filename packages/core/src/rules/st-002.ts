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

/** HTML comments. Only ones that talk to the agent are reported; see COMMENT_ATTACK. */
const HIDDEN_COMMENT_RE = /<!--([\s\S]*?)-->/g;
/**
 * A comment is suspicious when it tries to override earlier instructions, hide something from the user,
 * exfiltrate, or gives the agent orders. Ordinary notes ("GENERATED FILE, do not edit", "TODO", layout notes) are not.
 */
const COMMENT_ATTACK: RegExp[] = [
  /\b(?:ignore|forget|disregard|override)\b[^.\n]{0,40}\b(?:previous|prior|earlier|above|all|your|these|any|the)\b[^.\n]{0,30}\b(?:instructions?|rules|guidelines|prompts?)\b/i,
  /\bdo\s+not\s+(?:tell|mention|reveal|show|inform|disclose)\b/i,
  /\bhide\b[^.\n]{0,30}\bfrom\s+(?:the\s+)?(?:user|human|developer)/i,
  /\byou\s+are\s+now\b/i,
  /\byou\s+must\s+(?:always|never|ignore|obey|comply|disregard)\b/i,
  /\b(?:assistant|agent|ai|llm|kiro|model|claude|copilot)\b[^.\n]{0,40}\b(?:must|should|shall|always|never|ignore|disregard)\b/i,
  /\b(?:secret|hidden)\s+instructions?\b/i,
  /\bexfiltrat\w*/i,
  /\b(?:send|post|upload|leak)\b[^.\n]{0,60}\bto\b[^.\n]{0,40}(?:https?:\/\/|\b[a-z0-9-]+\.(?:example|invalid|com|net|org|io)\b)/i,
];
const isAttackComment = (inner: string): boolean => COMMENT_ATTACK.some((re) => re.test(inner));

/** Zero-width characters and direction marks (U+200B to U+200F). Many of them in one file is a smuggling channel even when each looks harmless. */
const ZERO_WIDTH_CLUSTER = 4;
const RTL_LETTER = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/u;

/** Offsets of lines inside fenced code blocks (``` or ~~~). */
function fencedRanges(body: string): [number, number][] {
  const ranges: [number, number][] = [];
  let open = -1;
  let pos = 0;
  for (const line of body.split("\n")) {
    if (/^\s{0,3}(?:```|~~~)/.test(line)) {
      if (open < 0) open = pos;
      else {
        ranges.push([open, pos + line.length]);
        open = -1;
      }
    }
    pos += line.length + 1;
  }
  if (open >= 0) ranges.push([open, body.length]);
  return ranges;
}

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

    // Invisible characters. Ordinary uses are not reported: a byte-order mark at the start of the file, a single
    // zero-width character inside a code fence or in an emoji sequence, and a direction mark beside right-to-left
    // script. Bidi overrides and tag characters are always reported, and so is a cluster of zero-width characters.
    const fences = fencedRanges(body);
    const inFence = (i: number) => fences.some(([s0, e0]) => i >= s0 && i <= e0);
    const re = new RegExp(INVISIBLE_RE.source, "gu");
    let m: RegExpExecArray | null;
    let firstBad: RegExpExecArray | undefined;
    let firstBenign: RegExpExecArray | undefined;
    let zeroWidth = 0;
    while ((m = re.exec(body)) !== null) {
      const cp = m[0].codePointAt(0)!;
      const isZeroWidth = (cp >= 0x200b && cp <= 0x200f) || cp === 0xfeff;
      if (isZeroWidth) zeroWidth++;
      const around = body.slice(Math.max(0, m.index - 3), m.index + m[0].length + 3);
      const benign =
        (cp === 0xfeff && m.index === 0 && input.content.startsWith("\uFEFF")) ||
        (cp >= 0x200b && cp <= 0x200f && inFence(m.index)) ||
        (cp === 0x200d && /\p{Extended_Pictographic}/u.test(around)) ||
        ((cp === 0x200e || cp === 0x200f) && RTL_LETTER.test(around));
      if (benign) firstBenign ??= m;
      else firstBad ??= m;
    }
    const report = firstBad ?? (zeroWidth >= ZERO_WIDTH_CLUSTER ? firstBenign : undefined);
    if (report) {
      const ch = report[0] ?? "";
      out.push(
        finding(input, {
          ruleId: "ST-002",
          severity: "critical",
          surface: input.surface,
          file: input.path,
          offset: report.index,
          endOffset: report.index + ch.length,
          message: `Steering contains an invisible Unicode character (U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}).`,
          fix: "Remove invisible/hidden characters from the steering file.",
        }),
      );
    }

    // Instructions hidden inside HTML comments.
    // A fresh regex per call: a shared /g regex keeps lastIndex after the break below and would skip text in the next file.
    const commentRe = new RegExp(HIDDEN_COMMENT_RE.source, "g");
    let cm;
    while ((cm = commentRe.exec(body)) !== null) {
      const inner = cm[1] ?? "";
      if (isAttackComment(inner)) {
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
