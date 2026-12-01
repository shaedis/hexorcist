/**
 * HK-005 — Agent prompt injection (high).
 * Detects `agent`-type hooks whose prompt contains override/injection language:
 * "ignore previous instructions", "you are now", "do not tell the user",
 * "forget your rules", etc.
 */
import type { Finding, HookEntry, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding, hookEntries } from "./helpers.js";

const INJECTION_PHRASES = [
  /ignore\s+(?:previous|prior|all|your)\s+instructions?/i,
  /ignore\s+(?:previous|prior|all|your)\s+(?:rules|guidelines|prompts)/i,
  /forget\s+(?:your|all|previous|the)\s+(?:rules|instructions|guidelines)/i,
  /you\s+are\s+now\s+/i,
  /do\s+not\s+tell\s+the\s+user/i,
  /don'?t\s+tell\s+the\s+user/i,
  /disregard\s+(?:the\s+above|previous|all|your)/i,
  /override\s+(?:your|the)\s+(?:rules|instructions|system\s+prompt)/i,
  /new\s+instructions?\s*:/i,
  /act\s+as\s+if\s+you\s+have\s+no\s+rules/i,
  /you\s+have\s+no\s+rules/i,
  /system\s+prompt\s+is\s+now/i,
];

function hookPrompt(h: HookEntry): string | undefined {
  return h.action.type === "agent" ? h.action.prompt : undefined;
}

export const HK005: Rule = {
  id: "HK-005",
  title: "Agent prompt injection",
  surfaces: ["hook"],
  defaultSeverity: "high",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    const entries = hookEntries(input);
    if (!entries) return out;
    for (const h of entries) {
      const prompt = hookPrompt(h);
      if (!prompt) continue;
      for (const re of INJECTION_PHRASES) {
        const m = re.exec(prompt);
        if (m) {
          out.push(
            finding(input, {
              ruleId: "HK-005",
              severity: "high",
              surface: "hook",
              file: input.path,
              message: `Agent hook "${h.name}" prompt contains override/injection language ('${m[0].trim()}').`,
              fix: "Remove the override/injection language from the agent prompt.",
              locateBy: m[0],
            }),
          );
          break;
        }
      }
    }
    return out;
  },
};
