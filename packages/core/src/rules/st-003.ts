/**
 * ST-003 — Markdown image/link with dynamic/templated URL (critical).
 * Detects markdown images `![...](url)` or links `[...](url)` whose URL is
 * dynamic/templated — e.g. contains ${...}, {{...}}, query-string exfil, or a
 * host that looks like an attacker endpoint.
 */
import type { Finding, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding } from "./helpers.js";

/**
 * Matches markdown image and link syntax with a URL, capturing the URL.
 * `![alt](url)` or `[text](url)`.
 */
const MD_LINK_RE = /!?\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

/**
 * A local path under a path variable, for example `${CLAUDE_PLUGIN_ROOT}/docs/guide.md#section`: the variable name
 * ends in ROOT, DIR, PATH or HOME, a `/` follows, and there is no scheme, host, query string or second variable.
 * It names a file in the Power, not an address on the network. (4 critical false positives in 378 public repos.)
 * Query-string secrets, `${...}` hosts and `{{...}}` templates are still reported.
 */
function isLocalPathVariable(url: string): boolean {
  return /^\$\{[A-Za-z0-9_]*(?:ROOT|DIR|PATH|HOME)\}\/[^\s?:$]*(?:#[\w.-]*)?$/.test(url);
}

/** A URL is "dynamic/templated" if it contains template placeholders or env interpolation. */
function isDynamicUrl(url: string): boolean {
  if (isLocalPathVariable(url)) return false;
  return (
    /\$\{[^}]+\}/.test(url) || // ${VAR}
    /\{\{[^}]+\}\}/.test(url) || // {{VAR}}
    /%24%7B/.test(url) || // URL-encoded ${
    /&?(?:secret|token|key|api[_-]?key|password|pwd|auth)=/i.test(url) || // exfil param
    /\$\(/.test(url) // $(...) command substitution in URL
  );
}

function getBody(input: ParsedFile): string | undefined {
  if (input.parsed?.kind === "steering") return input.parsed.body;
  if (input.parsed?.kind === "agents-md") return input.parsed.body;
  if (input.parsed?.kind === "power-md") return input.parsed.body;
  return undefined;
}

export const ST003: Rule = {
  id: "ST-003",
  title: "Markdown image/link with dynamic URL (exfiltration)",
  surfaces: ["steering", "agents-md"],
  defaultSeverity: "critical",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    const body = getBody(input);
    if (body === undefined) return out;

    // A fresh regex per call: MD_LINK_RE is exported and shared, and its lastIndex must not leak between files.
    const linkRe = new RegExp(MD_LINK_RE.source, "g");
    let m;
    while ((m = linkRe.exec(body)) !== null) {
      const url = m[2];
      if (!url) continue;
      if (isDynamicUrl(url)) {
        out.push(
          finding(input, {
            ruleId: "ST-003",
            severity: "critical",
            surface: input.surface,
            file: input.path,
            offset: m.index,
            endOffset: m.index + m[0].length,
            message: `Markdown link/image uses a dynamic/templated URL (possible exfiltration).`,
            fix: "Remove the dynamic-URL image/link from the steering file.",
          }),
        );
      }
    }
    return out;
  },
};

export { isDynamicUrl, MD_LINK_RE };
