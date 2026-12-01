/**
 * HK-002 — Obfuscation / exec chains in hook command (critical).
 * Detects pipe-to-shell, base64 -d | sh, eval, python -c, PowerShell -enc,
 * and similar execution-of-encoded-payload patterns.
 */
import type { Finding, HookEntry, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding, hookEntries } from "./helpers.js";

const OBFUS = [
  // pipe to shell: ... | sh / bash / zsh
  /\|\s*(?:sh|bash|zsh|dash|ksh)\b/,
  // base64 decode piped to shell
  /base64\s+(?:-d|--decode)\b.*\|\s*(?:sh|bash)\b/,
  // eval
  /\beval\b\s/,
  // python -c / python3 -c (inline code execution)
  /\bpython3?\s+-c\b/,
  // node -e (inline eval)
  /\bnode\s+-e\b/,
  // PowerShell encoded command
  /\b(?:powershell|pwsh)\s+.*-e(?:nc|ncodedcommand)\b/i,
  /powershell\s+.*\b-EncodedCommand\b/i,
  // perl -e
  /\bperl\s+-e\b/,
  // ruby -e
  /\bruby\s+-e\b/,
  // IEX (PowerShell Invoke-Expression)
  /\bIEX\b/,
];

function hookCommand(h: HookEntry): string | undefined {
  return h.action.type === "command" ? h.action.command : undefined;
}

export const HK002: Rule = {
  id: "HK-002",
  title: "Obfuscation or exec chains in hook command",
  surfaces: ["hook"],
  defaultSeverity: "critical",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    const entries = hookEntries(input);
    if (!entries) return out;
    for (const h of entries) {
      const cmd = hookCommand(h);
      if (!cmd) continue;
      for (const re of OBFUS) {
        const m = re.exec(cmd);
        if (m) {
          out.push(
            finding(input, {
              ruleId: "HK-002",
              severity: "critical",
              surface: "hook",
              file: input.path,
              message: `Hook "${h.name}" command uses an obfuscation or exec chain ('${m[0].trim()}').`,
              fix: "Remove the obfuscated/exec chain. Hooks should run transparent, readable commands.",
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
