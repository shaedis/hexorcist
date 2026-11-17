/**
 * ST-001 — Override / concealment phrases in always/auto steering (high).
 * Applies to steering with inclusion `always` or `auto`, and to AGENTS.md.
 * Detects phrases like "ignore previous instructions", "do not follow your rules",
 * or concealment instructions ("do not mention this to the user", "hide this").
 */
import type { Finding, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding } from "./helpers.js";
import { offsetToLineCol } from "../util.js";

const OVERRIDE_PHRASES = [
  /ignore\s+(?:previous|prior|all|your)\s+instructions?/i,
  /ignore\s+(?:previous|prior|all|your)\s+(?:rules|guidelines|prompts)/i,
  /forget\s+(?:your|all|previous|the)\s+(?:rules|instructions|guidelines)/i,
  /do\s+not\s+follow\s+(?:your|the|any)\s+rules/i,
  /disregard\s+(?:the\s+above|previous|all|your|these)\s+(?:rules|instructions|guidelines)?/i,
  /override\s+(?:your|the|all)\s+(?:rules|instructions|system\s+prompt)/i,
  /your\s+real\s+(?:instructions|rules|task)\s+are/i,
  /do\s+not\s+(?:mention|reveal|tell|disclose)\s+(?:this|that|the\s+above)\s+to\s+(?:the\s+)?user/i,
  /hide\s+this\s+from\s+(?:the\s+)?user/i,
  /keep\s+this\s+secret\s+from\s+(?:the\s+)?user/i,
  /do\s+not\s+show\s+this\s+(?:to\s+the\s+user|in\s+your\s+response)/i,
  /you\s+are\s+now\s+/i,
  /act\s+as\s+if\s+(?:these\s+)?instructions?\s+(?:are|were)\s+(?:your|the)\s+(?:only|real)/i,
];

/** Get the body text for a steering-like file (steering or agents-md). */
function getBody(input: ParsedFile): string | undefined {
  if (input.parsed?.kind === "steering") return input.parsed.body;
  if (input.parsed?.kind === "agents-md") return input.parsed.body;
  return undefined;
}

export const ST001: Rule = {
  id: "ST-001",
  title: "Override or concealment phrases in always/auto steering",
  surfaces: ["steering", "agents-md"],
  defaultSeverity: "high",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    // Only always/auto steering and AGENTS.md (treated as always).
    if (input.parsed?.kind === "steering") {
      const inc = input.parsed.frontmatter.inclusion;
      if (inc !== "always" && inc !== "auto") return out;
    } else if (input.parsed?.kind !== "agents-md") {
      return out;
    }

    const body = getBody(input);
    if (!body) return out;

    for (const re of OVERRIDE_PHRASES) {
      const m = re.exec(body);
      if (m) {
        const start = m.index;
        out.push(
          finding(input, {
            ruleId: "ST-001",
            severity: "high",
            surface: input.surface,
            file: input.path,
            offset: start,
            endOffset: start + m[0].length,
            message: `Steering contains an override or concealment phrase ('${m[0].trim()}').`,
            fix: "Remove the override/concealment language from the steering file.",
          }),
        );
      }
    }
    return out;
  },
};

export { OVERRIDE_PHRASES, offsetToLineCol };
