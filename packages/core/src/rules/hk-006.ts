/**
 * HK-006 — Legacy or invalid hook format (low).
 * Detects legacy `.kiro.hook` files, or hooks that failed the v1 schema
 * (parseError set by the v1 parser), or hooks JSON with the wrong version.
 */
import type { Finding, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding } from "./helpers.js";

export const HK006: Rule = {
  id: "HK-006",
  title: "Legacy or invalid hook format",
  surfaces: ["hook"],
  defaultSeverity: "low",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    if (input.parsed?.kind === "hooks-legacy") {
      out.push(
        finding(input, {
          ruleId: "HK-006",
          severity: "low",
          surface: "hook",
          file: input.path,
          message: `Legacy ".kiro.hook" format is deprecated.`,
          fix: "Migrate to the v1 hooks JSON format (.kiro/hooks/*.json with version: \"v1\").",
          evidenceText: input.content.split(/\r?\n/)[0] ?? "",
        }),
      );
      return out;
    }
    // v1 hooks with a parse error (invalid schema / bad JSON / wrong version).
    if (input.parsed?.kind === "hooks-v1" && !input.parseError) {
      // valid v1 — nothing to flag
      return out;
    }
    if (input.surface === "hook" && input.parseError) {
      out.push(
        finding(input, {
          ruleId: "HK-006",
          severity: "low",
          surface: "hook",
          file: input.path,
          message: `Hook file failed v1 schema validation: ${input.parseError}`,
          fix: "Fix the hook file to match the v1 schema (version: \"v1\", hooks[] with name, trigger, action).",
          evidenceText: input.parseError,
        }),
      );
    }
    return out;
  },
};
