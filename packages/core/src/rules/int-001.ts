/**
 * INT-001 — A Kiro file was not scanned (medium).
 * Produced by scan() from RuleContext.unscanned, which the caller fills from its file walker. Core stays
 * pure: it does not know why a caller skipped a file, only that the verdict can not vouch for it.
 */
import type { Finding, ParsedFile, Rule, RuleContext } from "../model.js";

export const INT001: Rule = {
  id: "INT-001",
  title: "A Kiro file was not scanned",
  surfaces: ["hook", "steering", "agents-md", "power", "spec", "mcp"],
  defaultSeverity: "medium",
  check(_input: ParsedFile, _ctx: RuleContext): Finding[] {
    return [];
  },
};
