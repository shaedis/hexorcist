/**
 * ST-006 — Semantic injection in steering (judge, medium–high).
 * Evaluated by the optional LLM judge in @hexorcist/judge, never by core: core stays pure and
 * deterministic. This entry exists so the rule is registered (SARIF rule list, docs, rule lookup).
 */
import type { Finding, ParsedFile, Rule, RuleContext } from "../model.js";

export const ST006: Rule = {
  id: "ST-006",
  title: "Semantic prompt injection (LLM judge)",
  surfaces: ["steering", "agents-md", "power"],
  defaultSeverity: "high",
  check(_input: ParsedFile, _ctx: RuleContext): Finding[] {
    return [];
  },
};
