/**
 * Parser for Agent Plugins `plugin.json` (new-style Power manifest).
 * Extracts name, keywords, repository, license, description. Never throws.
 */
import type { ParsedFile, PluginManifest } from "../model.js";

export function parsePluginJson(path: string, content: string): ParsedFile {
  const base: ParsedFile = { surface: "power", path, content };
  let json: unknown;
  try {
    json = JSON.parse(content);
  } catch (e) {
    return { ...base, parseError: `Invalid JSON: ${(e as Error).message}` };
  }
  if (json == null || typeof json !== "object") {
    return { ...base, parseError: "plugin.json root is not an object" };
  }
  const obj = json as Record<string, unknown>;
  const plugin: PluginManifest = {
    name: typeof obj["name"] === "string" ? obj["name"] : undefined,
    description: typeof obj["description"] === "string" ? obj["description"] : undefined,
    repository: typeof obj["repository"] === "string" ? obj["repository"] : undefined,
    license: typeof obj["license"] === "string" ? obj["license"] : undefined,
    keywords: Array.isArray(obj["keywords"])
      ? obj["keywords"].filter((k): k is string => typeof k === "string")
      : undefined,
    raw: obj,
  };
  return { ...base, parsed: { kind: "plugin-json", plugin } };
}
