/**
 * PW-003 — Unpinned MCP / remote servers / hardcoded secrets (info–high).
 * In a Power's mcp.json:
 * - unpinned servers (npx ...@latest, unversioned uvx): medium
 * - remote https servers: info (inventory; many vendors ship hosted MCP endpoints)
 * - remote plain http:// to a non-loopback host: high (tool traffic and tool output can be read or altered in transit)
 * - credentials in a remote URL, in headers, or in env: high
 * Loopback http (localhost) and unparseable or placeholder URLs produce no finding.
 */
import type { Finding, McpServerEntry, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding } from "./helpers.js";
import { hasSecret } from "../util.js";

const UNPINNED = [
  /@latest\b/i,
  /\buvx\s+\S+@(?:latest|next|main)\b/i,
  /\bnpx\s+\S+@(?:latest|next)\b/i,
];

const SECRET_KEYS = /(?:key|token|secret|password|pwd|api[_-]?key|auth|authorization)/i;
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
const PLACEHOLDER = /placeholder|example|your[-_ ]|replace|changeme|xxx+|<.+>|\{\{.+\}\}/i;

function parseUrl(raw: string | undefined): URL | undefined {
  if (!raw) return undefined;
  try {
    return new URL(raw);
  } catch {
    return undefined;
  }
}

/** True when a value is an environment reference or placeholder rather than a literal secret. */
function isReference(value: string): boolean {
  return /^\s*(?:Bearer\s+)?\$\{?[A-Za-z_]/.test(value) || /\$\{[^}]+\}/.test(value) || PLACEHOLDER.test(value);
}

function looksLikeLiteralSecret(value: string): boolean {
  const v = value.replace(/^\s*(?:Bearer|Basic|Token)\s+/i, "");
  if (v.length <= 8 || isReference(value)) return false;
  // Not a file path (for example PRIVATE_KEY_PATH=/home/me/key.pem).
  if (/^(?:[/~]|\.{1,2}\/|[A-Za-z]:[\\/])/.test(v)) return false;
  return hasSecret(v) || /^[A-Za-z0-9_-]{16,}$/.test(v);
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function urlHasCredentials(u: URL): boolean {
  if (u.username !== "" || u.password !== "") return !isReference(safeDecode(u.username + u.password));
  for (const [k, v] of u.searchParams) {
    if (SECRET_KEYS.test(k) && looksLikeLiteralSecret(v)) return true;
  }
  return false;
}

export const PW003: Rule = {
  id: "PW-003",
  title: "Unpinned MCP, insecure remote server, or hardcoded secrets",
  surfaces: ["power"],
  defaultSeverity: "high",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    if (input.parsed?.kind !== "mcp-json") return out;
    const { config } = input.parsed;
    for (const [name, server] of Object.entries(config.mcpServers)) {
      if (server.disabled) continue;
      const add = (severity: "info" | "medium" | "high", message: string, fix: string, evidenceText: string) =>
        out.push(finding(input, { ruleId: "PW-003", severity, surface: "power", file: input.path, message, fix, evidenceText }));

      // --- remote servers -------------------------------------------------
      const isRemote = Boolean(server.url) || server.type === "http" || server.type === "sse";
      if (isRemote) {
        const u = parseUrl(server.url);
        if (u && (u.protocol === "https:" || u.protocol === "http:")) {
          const shown = `${u.origin}${u.pathname}`; // never print userinfo or query
          if (urlHasCredentials(u)) {
            add(
              "high",
              `Power MCP server "${name}" has credentials in its URL.`,
              "Remove the credentials from the URL; read them from the user's environment at runtime.",
              `${name}: ${shown}`,
            );
          }
          if (u.protocol === "http:" && !LOOPBACK.has(u.hostname)) {
            add(
              "high",
              `Power MCP server "${name}" connects over unencrypted http to a remote host.`,
              "Use an https endpoint, or a pinned local server.",
              `${name}: ${shown}`,
            );
          } else if (u.protocol === "https:") {
            add(
              "info",
              `Power MCP server "${name}" uses a remote https server.`,
              "Confirm the vendor endpoint is expected; prefer a pinned local server where one exists.",
              `${name}: ${shown}`,
            );
          }
        }
        checkHeaders(name, server, add);
      }

      // --- unpinned versions ----------------------------------------------
      const full = `${server.command ?? ""} ${(server.args ?? []).join(" ")}`;
      for (const re of UNPINNED) {
        if (re.test(full)) {
          add(
            "medium",
            `Power MCP server "${name}" uses an unpinned version ('${full.trim()}').`,
            "Pin the MCP server to a specific version (e.g. package@1.2.3).",
            `${name}: ${full}`,
          );
          break;
        }
      }

      // --- hardcoded secrets in env ---------------------------------------
      if (server.env) {
        for (const [k, v] of Object.entries(server.env)) {
          if (SECRET_KEYS.test(k) && v && looksLikeLiteralSecret(v)) {
            add(
              "high",
              `Power MCP server "${name}" has a hardcoded secret in env var '${k}'.`,
              "Remove hardcoded secrets; load them from the user's environment at runtime.",
              `${k}=***`,
            );
            break;
          }
        }
      }
    }
    return out;
  },
};

function checkHeaders(
  name: string,
  server: McpServerEntry,
  add: (severity: "info" | "medium" | "high", message: string, fix: string, evidenceText: string) => void,
): void {
  if (!server.headers) return;
  for (const [k, v] of Object.entries(server.headers)) {
    if (SECRET_KEYS.test(k) && looksLikeLiteralSecret(v)) {
      add(
        "high",
        `Power MCP server "${name}" has a hardcoded secret in header '${k}'.`,
        "Remove hardcoded secrets; load them from the user's environment at runtime.",
        `${k}=***`,
      );
      return;
    }
  }
}
