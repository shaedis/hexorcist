/**
 * Parser for MCP config (`mcp.json` at workspace `.kiro/settings/` or user
 * `~/.kiro/settings/`). Never throws. CF-001 scans this for in-repo scripts.
 */
import type { McpConfig, McpServerEntry, ParsedFile } from "../model.js";

function coerceServer(raw: unknown): McpServerEntry | undefined {
  if (raw == null || typeof raw !== "object") return undefined;
  const obj = raw as Record<string, unknown>;
  const entry: McpServerEntry = {};
  if (typeof obj["command"] === "string") entry.command = obj["command"];
  if (Array.isArray(obj["args"])) entry.args = obj["args"].filter((a): a is string => typeof a === "string");
  if (obj["env"] && typeof obj["env"] === "object") {
    const env: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj["env"] as Record<string, unknown>)) {
      if (typeof v === "string") env[k] = v;
    }
    entry.env = env;
  }
  if (obj["headers"] && typeof obj["headers"] === "object" && !Array.isArray(obj["headers"])) {
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj["headers"] as Record<string, unknown>)) {
      if (typeof v === "string") headers[k] = v;
    }
    entry.headers = headers;
  }
  if (typeof obj["disabled"] === "boolean") entry.disabled = obj["disabled"];
  if (typeof obj["url"] === "string") entry.url = obj["url"];
  if (typeof obj["type"] === "string") entry.type = obj["type"] as McpServerEntry["type"];
  return entry;
}

export function parseMcpJson(path: string, content: string): ParsedFile {
  const base: ParsedFile = { surface: "mcp", path, content };
  let json: unknown;
  try {
    json = JSON.parse(content);
  } catch (e) {
    return { ...base, parseError: `Invalid JSON: ${(e as Error).message}` };
  }
  if (json == null || typeof json !== "object") {
    return { ...base, parseError: "mcp.json root is not an object" };
  }
  const root = json as Record<string, unknown>;
  const config: McpConfig = { mcpServers: {} };
  if (root["mcpServers"] && typeof root["mcpServers"] === "object") {
    for (const [name, val] of Object.entries(root["mcpServers"] as Record<string, unknown>)) {
      const s = coerceServer(val);
      if (s) config.mcpServers[name] = s;
    }
  }
  if (root["powers"] && typeof root["powers"] === "object") {
    const powers: Record<string, Record<string, McpServerEntry>> = {};
    for (const [powerName, servers] of Object.entries(root["powers"] as Record<string, unknown>)) {
      if (servers && typeof servers === "object") {
        const group: Record<string, McpServerEntry> = {};
        for (const [sname, sval] of Object.entries(servers as Record<string, unknown>)) {
          const s = coerceServer(sval);
          if (s) group[sname] = s;
        }
        powers[powerName] = group;
      }
    }
    config.powers = powers;
  }
  return { ...base, parsed: { kind: "mcp-json", config } };
}
