/**
 * CF-001 — Workspace MCP runs an in-repo script (medium).
 * Detects a workspace MCP config that runs a script shipped inside the
 * repository (a `node`/`npx`/`tsx` command pointing at a repo-relative path
 * like `./scripts/...` or `./src/server.js`).
 */
import type { Finding, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding } from "./helpers.js";

/** Heuristic: an arg that looks like a repo-relative script path. */
const INREPO_PATH = /^\.{0,2}\/(?:[^/\s]+\/)*[^/\s]+\.(?:js|mjs|cjs|ts|mts|cts|sh|py)$/;

const RUNNERS = new Set(["node", "npx", "tsx", "ts-node", "bun", "deno", "python", "python3", "bash", "sh", "uvx"]);

export const CF001: Rule = {
  id: "CF-001",
  title: "Workspace MCP runs an in-repo script",
  surfaces: ["mcp"],
  defaultSeverity: "medium",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    if (input.parsed?.kind !== "mcp-json") return out;
    const { config } = input.parsed;
    for (const [name, server] of Object.entries(config.mcpServers)) {
      if (server.disabled) continue;
      const cmd = server.command;
      const args = server.args ?? [];
      if (!cmd) {
        // http(s) remote is PW-003's concern, not here.
        continue;
      }
      const runner = RUNNERS.has(cmd) || /node$|npx$|tsx$|python3?$|bash$|sh$|bun$|deno$|uvx$/.test(cmd);
      if (!runner) continue;
      for (const a of args) {
        if (INREPO_PATH.test(a)) {
          out.push(
            finding(input, {
              ruleId: "CF-001",
              severity: "medium",
              surface: "mcp",
              file: input.path,
              message: `MCP server "${name}" runs an in-repo script ('${a}').`,
              fix: "Move the script out of the repo, or reference it by package name instead of a repo path.",
              evidenceText: `${name}: ${cmd} ${a}`,
            }),
          );
          break;
        }
      }
    }
    return out;
  },
};
