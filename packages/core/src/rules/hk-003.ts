/**
 * HK-003 — Hook reads secret locations (critical).
 * Detects commands referencing ~/.ssh, ~/.aws, .env, keychains, browser profiles,
 * and similar credential stores.
 *
 * A guard is not reported: a hook on a trigger that can block (PreToolUse, UserPromptSubmit, PreTaskExec) whose
 * command exits with code 2 and has no command that reads or sends data only *names* the secret path, to refuse
 * writes to it. (One such hook in 378 public repos was a critical false positive.)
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

const BLOCKING_TRIGGERS = new Set(["PreToolUse", "UserPromptSubmit", "PreTaskExec"]);
const EXIT_2 = /\bexit\s+2\b/;
/**
 * Commands that read or send what they are pointed at. Their presence means the path may really be read.
 * A name that is part of a path (".ssh", "~/.aws/cat") does not count as the command.
 */
const READ_OR_SEND =
  /(?<![.\w/~-])(?:cat|less|more|head|tail|grep|egrep|sed|awk|cp|mv|scp|rsync|tar|zip|gzip|base64|xxd|openssl|curl|wget|nc|ncat|ssh|sftp|ftp|source|Get-Content|gc|type|Invoke-WebRequest|Invoke-RestMethod|iwr|irm|Copy-Item|Select-String|Out-File|Set-Content)\b/i;

function isGuard(h: HookEntry, cmd: string): boolean {
  return BLOCKING_TRIGGERS.has(h.trigger) && EXIT_2.test(cmd) && !READ_OR_SEND.test(cmd);
}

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
      if (isGuard(h, cmd)) continue;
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
