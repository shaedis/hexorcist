/**
 * Parser dispatcher: given a repo-relative path and file content, pick the right
 * parser. Never throws. Unknown/unsupported paths return a ParsedFile with a
 * parseError so property tests can rely on "parsers never throw".
 */
import type { ParsedFile } from "../model.js";
import { parseAgentJson } from "./agent-json.js";
import { parseAgentsMd } from "./agents-md.js";
import { parseHooksLegacy } from "./hooks-legacy.js";
import { parseHooksV1 } from "./hooks-v1.js";
import { parseMcpJson } from "./mcp-json.js";
import { parsePluginJson } from "./plugin-json.js";
import { parsePowerMd } from "./power-md.js";
import { parseSpec } from "./spec.js";
import { parseSteering } from "./steering.js";

export { parseHooksV1, parseHooksLegacy, parseSteering, parseAgentsMd, parsePowerMd, parsePluginJson, parseMcpJson, parseSpec };

const NO_PARSER = "No parser matched this path";

/** Normalize a path to use forward slashes. */
function norm(p: string): string {
  return p.replace(/\\/g, "/");
}

/** Lowercased basename for quick matching. */
function basename(p: string): string {
  const n = norm(p);
  return n.slice(n.lastIndexOf("/") + 1);
}

/**
 * Choose and run the appropriate parser for a path.
 * Returns a ParsedFile; never throws.
 */
export function parse(path: string, content: string): ParsedFile {
  const p = norm(path);
  const name = basename(p);
  // Leading slash so directory checks like "/hooks/" also match root-level dirs (Power repos).
  const q = "/" + p.replace(/^\/+/, "");

  // AGENTS.md (any case match for the canonical name)
  if (name === "AGENTS.md") {
    return parseAgentsMd(p, content);
  }

  // Legacy hook files
  if (name.endsWith(".kiro.hook")) {
    return parseHooksLegacy(p, content);
  }

  // Agent definitions and skills: their instruction text is steering.
  if (q.includes("/.kiro/agents/") && name.endsWith(".json")) {
    return parseAgentJson(p, content);
  }
  if (name === "SKILL.md") {
    return parseSteering(p, content);
  }

  // v1 hooks JSON — `.kiro/hooks/*.json` or `~/.kiro/hooks/*.json`
  if (q.includes("/hooks/") && name.endsWith(".json")) {
    return parseHooksV1(p, content);
  }

  // MCP config — `mcp.json` anywhere under a `settings/` dir
  if (name === "mcp.json") {
    return parseMcpJson(p, content);
  }

  // Power manifests
  if (name === "POWER.md") {
    return parsePowerMd(p, content);
  }
  if (name === "plugin.json") {
    return parsePluginJson(p, content);
  }

  // Specs — `.kiro/specs/**`
  if (q.includes("/.kiro/specs/")) {
    return parseSpec(p, content);
  }

  // Steering — `.kiro/steering/**/*.md` (and global steering)
  if (q.includes("/.kiro/steering/") && name.endsWith(".md")) {
    return parseSteering(p, content);
  }

  // Any other markdown under a `steering/` dir (global steering)
  if (q.includes("/steering/") && name.endsWith(".md")) {
    return parseSteering(p, content);
  }

  // Unknown: surface determined loosely by extension; record as parseError-ish info.
  return {
    surface: "steering",
    path: p,
    content,
    parseError: NO_PARSER,
  };
}

/** True when `parse` has a parser for this path, i.e. it is a file Hexorcist knows how to check. */
export function isRecognizedPath(path: string): boolean {
  return parse(path, "").parseError !== NO_PARSER;
}
