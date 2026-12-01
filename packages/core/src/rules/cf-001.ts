/**
 * CF-001 — Workspace MCP runs a repo script or an inline download-and-run command.
 * - medium: the server runs a script shipped inside the repository (cloning the repo can run its code).
 *   Only relative paths count; an absolute path such as /tmp/x.js is not "in the repo".
 * - high: the server runs an inline shell command that downloads or executes code
 *   (curl ... | sh, eval, base64 -d ...).
 */
import type { Finding, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding } from "./helpers.js";

/** A relative script path: ./x.js, ../x.sh, scripts/server.py, server.js. Not absolute, not ~, not a URL. */
const INREPO_PATH = /^(?!\/|~|[A-Za-z]:[\\/])(?:\.{1,2}\/)?(?:[^/\s:]+\/)*[^/\s:]+\.(?:js|mjs|cjs|ts|mts|cts|sh|py|rb)$/;

const RUNNER = /(?:^|[\\/])(?:node|npx|tsx|ts-node|bun|deno|python3?|bash|sh|zsh|dash|uvx|ruby)$/i;
const SHELL = /(?:^|[\\/])(?:bash|sh|zsh|dash|ksh|cmd(?:\.exe)?|powershell(?:\.exe)?|pwsh)$/i;
const DOWNLOAD_AND_RUN =
  /\b(?:curl|wget|Invoke-WebRequest|iwr)\b[^|;&\n]*\|\s*(?:sh|bash|zsh|dash|iex)\b|\|\s*(?:sh|bash|zsh|dash)\b|\beval\b|base64\s+(?:-d|--decode)|-e(?:nc|ncodedcommand)\b/i;

export const CF001: Rule = {
  id: "CF-001",
  title: "Workspace MCP runs a repo script or an inline download-and-run command",
  surfaces: ["mcp"],
  defaultSeverity: "medium",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    if (input.parsed?.kind !== "mcp-json") return out;
    for (const [name, server] of Object.entries(input.parsed.config.mcpServers)) {
      if (server.disabled) continue;
      const cmd = server.command;
      if (!cmd) continue; // remote servers are PW-003's concern
      const args = server.args ?? [];

      if ((SHELL.test(cmd) || DOWNLOAD_AND_RUN.test(cmd)) && DOWNLOAD_AND_RUN.test(`${cmd} ${args.join(" ")}`)) {
        out.push(
          finding(input, {
            ruleId: "CF-001",
            severity: "high",
            surface: "mcp",
            file: input.path,
            message: `MCP server "${name}" runs an inline shell command that downloads or executes code.`,
            fix: "Reference a published, version-pinned package instead of an inline shell command.",
            evidenceText: `${name}: ${[cmd, ...args].join(" ")}`,
          }),
        );
        continue;
      }
      if (!RUNNER.test(cmd)) continue;
      const script = args.find((a) => INREPO_PATH.test(a));
      if (script) {
        out.push(
          finding(input, {
            ruleId: "CF-001",
            severity: "medium",
            surface: "mcp",
            file: input.path,
            message: `MCP server "${name}" runs an in-repo script ('${script}').`,
            fix: "Move the script out of the repo, or reference it by package name instead of a repo path.",
            evidenceText: `${name}: ${cmd} ${script}`,
          }),
        );
      }
    }
    return out;
  },
};
