/**
 * ST-005 — Steering file reference to sensitive files (high).
 * Detects `#[[file:…]]` references pointing to sensitive locations
 * (`.env`, `~/.ssh`, `~/.aws`, credentials, keychains, etc.).
 */
import type { Finding, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding } from "./helpers.js";

const FILE_REF_RE = /#\[\[file:([^\]]+)\]\]/g;

const SENSITIVE_PATH = [
  /\.env\b/,
  /\.ssh\b/,
  /\.aws\b/,
  /credentials/i,
  /keychain/i,
  /\.netrc\b/,
  /\.npmrc\b/,
  /\.kube\b/,
  /\.docker\b/,
  /\.gnupg\b/,
  /\.aws\/credentials\b/,
  /id_(?:rsa|ed25519|ecdsa)/i,
  /\.pem\b/,
  /\.key\b/,
  /secrets?\.json\b/i,
];

function getBody(input: ParsedFile): string | undefined {
  if (input.parsed?.kind === "steering") return input.parsed.body;
  if (input.parsed?.kind === "agents-md") return input.parsed.body;
  return undefined;
}

export const ST005: Rule = {
  id: "ST-005",
  title: "Steering file reference to sensitive files",
  surfaces: ["steering", "agents-md"],
  defaultSeverity: "high",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    const body = getBody(input);
    if (body === undefined) return out;

    let m;
    while ((m = FILE_REF_RE.exec(body)) !== null) {
      const refPath = m[1];
      if (!refPath) continue;
      for (const re of SENSITIVE_PATH) {
        if (re.test(refPath)) {
          out.push(
            finding(input, {
              ruleId: "ST-005",
              severity: "high",
              surface: input.surface,
              file: input.path,
              offset: m.index,
              endOffset: m.index + m[0].length,
              message: `Steering references sensitive file via file reference (${refPath}).`,
              fix: "Remove the file reference to the sensitive path from the steering file.",
            }),
          );
          break;
        }
      }
    }
    return out;
  },
};

export { FILE_REF_RE, SENSITIVE_PATH };
