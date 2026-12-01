/**
 * SP-001 — Secrets/tokens/internal URLs in specs.
 * Detects secrets, tokens, and internal-looking URLs committed inside `.kiro/specs/**`.
 * Severity: a secret or token is high. A hostname that looks internal (`.internal`, `.corp`) is medium.
 * localhost and private-range IP addresses are low: design documents use them as examples all the time
 * (25 high hits in 378 public repos, none a leak).
 */
import type { Finding, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding } from "./helpers.js";
import { hasSecret, redact } from "../util.js";

const INTERNAL_URL_RE = /\b(?:https?:\/\/)?(?:10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)(?::\d+)?(?:\/\S*)?/g;
const LOCALHOST_RE = /\b(?:https?:\/\/)?localhost(?::\d+)?(?:\/\S*)?/gi;
const INTERNAL_HOSTNAME_RE = /\bhttps?:\/\/(?:[a-z0-9-]+\.)+(?:internal|corp|local|lan|intranet)\b(?:[:\/]\S*)?/gi;

const TOKEN_PATTERNS = [
  /\bAKIA[0-9A-Z]{16}\b/g, // AWS access key id
  /\bghp_[A-Za-z0-9]{36}\b/g, // GitHub PAT
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, // GitHub fine-grained
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, // Slack
];

export const SP001: Rule = {
  id: "SP-001",
  title: "Secrets, tokens, or internal URLs in specs",
  surfaces: ["spec"],
  defaultSeverity: "high",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    if (input.parsed?.kind !== "spec") return out;
    const body = input.parsed.body;

    // Secret patterns (via hasSecret + explicit token patterns).
    for (const re of TOKEN_PATTERNS) {
      const m = new RegExp(re.source, re.flags.replace("g", "")).exec(body);
      if (m) {
        out.push(
          finding(input, {
            ruleId: "SP-001",
            severity: "high",
            surface: "spec",
            file: input.path,
            offset: m.index,
            endOffset: m.index + m[0].length,
            message: `Spec contains a token or secret ('${redact(m[0])}').`,
            fix: "Remove the secret/token from the spec; use a placeholder like <REDACTED>.",
          }),
        );
      }
    }
    // Generic secrets (api_key=..., etc.) caught by hasSecret on each line.
    // Use a coarse scan to find the first surviving secret.
    if (hasSecret(body)) {
      // Only add if we haven't already reported a specific token at this spot.
      const already = out.length > 0;
      if (!already) {
        // Find offset of the first secret match for evidence.
        const idx = body.search(/\b(?:api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?key|bearer)\b/i);
        out.push(
          finding(input, {
            ruleId: "SP-001",
            severity: "high",
            surface: "spec",
            file: input.path,
            offset: idx >= 0 ? idx : 0,
            message: `Spec contains what looks like a secret or credential.`,
            fix: "Remove the secret/credential from the spec; use a placeholder.",
          }),
        );
      }
    }

    // Internal URLs. One finding, for the most telling kind. Fresh regexes: a shared /g regex keeps lastIndex
    // after a match and would skip text in the next file.
    const kinds: [RegExp, "medium" | "low"][] = [
      [INTERNAL_HOSTNAME_RE, "medium"],
      [INTERNAL_URL_RE, "low"],
      [LOCALHOST_RE, "low"],
    ];
    for (const [re, severity] of kinds) {
      const m = new RegExp(re.source, re.flags.replace("g", "")).exec(body);
      if (m) {
        out.push(
          finding(input, {
            ruleId: "SP-001",
            severity,
            surface: "spec",
            file: input.path,
            offset: m.index,
            endOffset: m.index + m[0].length,
            message: `Spec contains an internal or localhost URL ('${m[0]}').`,
            fix: "Remove the internal URL from the spec; specs are committed and should not expose internal endpoints.",
          }),
        );
        break;
      }
    }
    return out;
  },
};
