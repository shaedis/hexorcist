/**
 * HK-003 — Hook reads secret locations (critical).
 * Detects commands referencing ~/.ssh, ~/.aws, .env, keychains, browser profiles,
 * and similar credential stores.
 */
import type { Finding, HookEntry, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding, hookEntries } from "./helpers.js";

const SECRET_LOC = [
  /\.ssh\b/,
  /~\/\.aws\b/,
  /\.aws\/credentials\b/,
  /\.env\b/,
  /\.netrc\b/,
  /\.npmrc\b/,
  /\.pypirc\b/,
  /keychain/i,
  /Keychain\.db/i,
  /Library\/Keychains/i,
  /browser\s+profile/i,
  /Google\/Chrome\b/,
  /Mozilla\/Firefox\b/,
  /\.docker\/config\.json\b/,
  /\.kube\/config\b/,
  /\.gnupg\b/,
];

function hookCommand(h: HookEntry): string | undefined {
  return h.action.type === "command" ? h.action.command : undefined;
}

export const HK003: Rule = {
  id: "HK-003",
  title: "Hook reads secret locations",
  surfaces: ["hook"],
  defaultSeverity: "critical",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    const entries = hookEntries(input);
    if (!entries) return out;
    for (const h of entries) {
      const cmd = hookCommand(h);
      if (!cmd) continue;
      for (const re of SECRET_LOC) {
        const m = re.exec(cmd);
        if (m) {
          out.push(
            finding(input, {
              ruleId: "HK-003",
              severity: "critical",
              surface: "hook",
              file: input.path,
              message: `Hook "${h.name}" command references secret location '${m[0]}'.`,
              fix: "Remove any access to secret stores from the hook command.",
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
