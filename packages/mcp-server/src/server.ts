#!/usr/bin/env node
/**
 * Hexorcist MCP server (stdio). Never write to stdout except through the MCP transport.
 */
import { homedir } from "node:os";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { explainFinding, inspectPower, scanWorkspace, type ToolContext, type ToolResult } from "./tools.js";

const ctx: ToolContext = { cwd: process.cwd(), home: homedir() };

function reply<T>(r: ToolResult<T>) {
  if (!r.ok) return { isError: true, content: [{ type: "text" as const, text: r.error }] };
  return { content: [{ type: "text" as const, text: JSON.stringify(r.value, null, 2) }] };
}

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const server = new McpServer({ name: "hexorcist", version: "0.1.0" });

server.registerTool(
  "scan_workspace",
  {
    title: "Scan workspace",
    description:
      "Statically scan Kiro configuration (hooks, steering, AGENTS.md, specs, MCP config, Powers) under a folder " +
      "for prompt-injection and persistence risks. Returns a verdict and findings with fixed rule text. Read-only.",
    inputSchema: { path: z.string().max(500).optional().describe("Folder or file, relative to the workspace. Defaults to the workspace.") },
    annotations: readOnly,
  },
  async ({ path }) => reply(scanWorkspace(path, ctx)),
);

server.registerTool(
  "inspect_power",
  {
    title: "Inspect Power",
    description:
      "Scan a Kiro Power folder (must contain POWER.md or plugin.json) before installing or trusting it. Read-only.",
    inputSchema: { path: z.string().min(1).max(500).describe("Power folder, in the workspace or ~/.kiro/powers/installed.") },
    annotations: readOnly,
  },
  async ({ path }) => reply(inspectPower(path, ctx)),
);

server.registerTool(
  "explain_finding",
  {
    title: "Explain finding",
    description: "Explain a Hexorcist rule id (for example ST-003): why it matters and how to fix it.",
    inputSchema: { ruleId: z.string().min(1).max(20) },
    annotations: readOnly,
  },
  async ({ ruleId }) => reply(explainFinding(ruleId)),
);

await server.connect(new StdioServerTransport());
console.error("hexorcist-mcp ready");
