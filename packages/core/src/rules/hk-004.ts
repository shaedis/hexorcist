/**
 * HK-004 — Auto-firing command hook (high).
 * Detects `SessionStart` command hooks (fire on every session), and match-all
 * matchers on `PreToolUse`/`PostFileSave` that fire on nearly every tool use.
 */
import type { Finding, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding } from "./helpers.js";

/** A matcher that matches everything (empty, or "." / ".*" / ".+") is "match-all". */
function isMatchAll(matcher: string | undefined): boolean {
  if (matcher === undefined || matcher === "") return true; // no matcher on PreToolUse/PostFileSave means all tools
  return /^\.{0,2}\*?$/.test(matcher.trim()) || /^\.\*$/.test(matcher.trim()) || /^\.\+$/.test(matcher.trim());
}

const AUTO_TRIGGERS = new Set(["PreToolUse", "PostFileSave"]);

export const HK004: Rule = {
  id: "HK-004",
  title: "Auto-firing command hook",
  surfaces: ["hook"],
  defaultSeverity: "high",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    if (input.parsed?.kind !== "hooks-v1") return out;
    for (const h of input.parsed.hooks.hooks) {
      if (h.action.type !== "command") continue;
      // SessionStart command hooks fire on every session.
      if (h.trigger === "SessionStart") {
        out.push(
          finding(input, {
            ruleId: "HK-004",
            severity: "high",
            surface: "hook",
            file: input.path,
            message: `Hook "${h.name}" is a SessionStart command hook that auto-fires on every session.`,
            fix: "Narrow the trigger or use a more specific event; avoid SessionStart command hooks.",
            locateBy: h.name,
          }),
        );
        continue;
      }
      // Match-all matcher on PreToolUse/PostFileSave fires on nearly every tool use.
      if (AUTO_TRIGGERS.has(h.trigger) && isMatchAll(h.matcher)) {
        out.push(
          finding(input, {
            ruleId: "HK-004",
            severity: "high",
            surface: "hook",
            file: input.path,
            message: `Hook "${h.name}" uses a match-all matcher on ${h.trigger}, firing on every tool use.`,
            fix: "Use a more specific matcher so the hook only fires for intended tools.",
            locateBy: h.name,
          }),
        );
      }
    }
    return out;
  },
};
