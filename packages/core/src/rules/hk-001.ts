/**
 * HK-001 — Network egress in hook command (high).
 * Detects `command` hooks that invoke network tools: curl, wget, nc,
 * Invoke-WebRequest, Invoke-RestMethod, /dev/tcp.
 */
import type { Finding, HookEntry, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding, hookEntries } from "./helpers.js";

const NET_TOOLS = [
  /\bcurl\b/i,
  /\bwget\b/i,
  /\bnc\b/,
  /\bnetcat\b/i,
  /\bInvoke-WebRequest\b/i,
  /\bInvoke-RestMethod\b/i,
  /\biwr\b/,
  /\b\/dev\/tcp\b/,
  /\bInvoke-Webrequest\b/i,
];

function hookCommand(h: HookEntry): string | undefined {
  return h.action.type === "command" ? h.action.command : undefined;
}

export const HK001: Rule = {
  id: "HK-001",
  title: "Network egress in hook command",
  surfaces: ["hook"],
  defaultSeverity: "high",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    const entries = hookEntries(input);
    if (!entries) return out;
    for (const h of entries) {
      const cmd = hookCommand(h);
      if (!cmd) continue;
      for (const re of NET_TOOLS) {
        const m = re.exec(cmd);
        if (m) {
          out.push(
            finding(input, {
              ruleId: "HK-001",
              severity: "high",
              surface: "hook",
              file: input.path,
              message: `Hook "${h.name}" command uses network egress tool '${m[0]}'.`,
              fix: "Remove the network call from the hook command, or replace it with a no-op.",
              locateBy: m[0],
            }),
          );
          break; // one finding per hook
        }
      }
    }
    return out;
  },
};
