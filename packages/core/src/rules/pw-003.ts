/**
 * PW-003 — Unpinned MCP / http remote / hardcoded secrets (info–high).
 * Remote http(s) servers are inventory only: many vendors ship hosted MCP endpoints.
 * Detects, in a Power's mcp.json: unpinned MCP servers (npx ...@latest,
 * unversioned uvx), http(s) remote servers, and hardcoded secrets in env.
 */
import type { Finding, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding } from "./helpers.js";
import { hasSecret } from "../util.js";

const UNPINNED = [
  /@latest\b/i,
  /\buvx\s+\S+@(?:latest|next|main)\b/i,
  /\bnpx\s+\S+@(?:latest|next)\b/i,
];

const SECRET_ENV_KEYS = /(?:key|token|secret|password|pwd|api[_-]?key|auth)/i;

export const PW003: Rule = {
  id: "PW-003",
  title: "Unpinned MCP, http remote, or hardcoded secrets",
  surfaces: ["power"],
  defaultSeverity: "high",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    if (input.parsed?.kind !== "mcp-json") return out;
    const { config } = input.parsed;
    for (const [name, server] of Object.entries(config.mcpServers)) {
      if (server.disabled) continue;
      const cmd = server.command ?? "";
      const args = server.args ?? [];
      const full = `${cmd} ${args.join(" ")}`;

      // http(s) remote server.
      if (server.url || server.type === "http" || server.type === "sse") {
        out.push(
          finding(input, {
            ruleId: "PW-003",
            severity: "info",
            surface: "power",
            file: input.path,
            message: `Power MCP server "${name}" uses a remote http(s) server.`,
            fix: "Confirm the vendor endpoint is expected; prefer a pinned local server where one exists.",
            evidenceText: `${name}: ${server.url ?? server.type}`,
          }),
        );
        continue;
      }
      // Unpinned versions.
      for (const re of UNPINNED) {
        if (re.test(full)) {
          out.push(
            finding(input, {
              ruleId: "PW-003",
              severity: "medium",
              surface: "power",
              file: input.path,
              message: `Power MCP server "${name}" uses an unpinned version ('${full.trim()}').`,
              fix: "Pin the MCP server to a specific version (e.g. package@1.2.3).",
              evidenceText: `${name}: ${full}`,
            }),
          );
          break;
        }
      }
      // Hardcoded secrets in env.
      if (server.env) {
        for (const [k, v] of Object.entries(server.env)) {
          if (SECRET_ENV_KEYS.test(k) && v && v.length > 4 && !/^<.+>$/.test(v) && !/placeholder|example|your-|replace/i.test(v)) {
            // Confirm it really looks like a secret (not a template).
            if (hasSecret(v) || /^[A-Za-z0-9_\-]{16,}$/.test(v)) {
              out.push(
                finding(input, {
                  ruleId: "PW-003",
                  severity: "high",
                  surface: "power",
                  file: input.path,
                  message: `Power MCP server "${name}" has a hardcoded secret in env var '${k}'.`,
                  fix: "Remove hardcoded secrets; load them from the user's environment at runtime.",
                  evidenceText: `${k}=***`,
                }),
              );
              break;
            }
          }
        }
      }
    }
    return out;
  },
};
