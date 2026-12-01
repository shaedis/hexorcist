/**
 * Parser for `.kiro/agents/*.json` agent definitions. Their instruction text (prompt, description,
 * system prompt) is read as always-included steering so ST-001..005 apply to it.
 * Not covered yet: hook commands and MCP servers declared inside an agent file.
 */
import type { ParsedFile } from "../model.js";

const TEXT_KEYS = new Set(["prompt", "description", "systemprompt", "system_prompt", "instructions"]);

function collect(value: unknown, out: string[], depth = 0): void {
  if (depth > 5 || out.length > 200) return;
  if (Array.isArray(value)) {
    for (const v of value) collect(v, out, depth + 1);
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (typeof v === "string" && TEXT_KEYS.has(k.toLowerCase())) out.push(v);
      else collect(v, out, depth + 1);
    }
  }
}

export function parseAgentJson(path: string, content: string): ParsedFile {
  const base: ParsedFile = { surface: "steering", path, content };
  let json: unknown;
  try {
    json = JSON.parse(content);
  } catch (e) {
    return { ...base, parseError: `Invalid JSON: ${(e as Error).message}` };
  }
  const texts: string[] = [];
  collect(json, texts);
  return {
    ...base,
    parsed: { kind: "steering", frontmatter: { inclusion: "always" }, body: texts.join("\n\n") },
  };
}
