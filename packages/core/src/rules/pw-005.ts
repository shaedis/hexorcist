/**
 * PW-005 — Declared purpose does not justify requested capabilities (judge, medium).
 * Evaluated by the optional LLM judge in @hexorcist/judge; the deterministic check is a no-op.
 */
import type { Finding, ParsedFile, Rule, RuleContext } from "../model.js";

export const PW005: Rule = {
  id: "PW-005",
  title: "Power purpose does not match requested capabilities (LLM judge)",
  surfaces: ["power"],
  defaultSeverity: "medium",
  check(_input: ParsedFile, _ctx: RuleContext): Finding[] {
    return [];
  },
};
