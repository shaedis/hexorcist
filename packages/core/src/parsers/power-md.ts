/**
 * Parser for legacy Power manifest (POWER.md with YAML frontmatter).
 * Extracts name, keywords, description. Never throws.
 */
import { parse as parseYaml } from "yaml";
import type { ParsedFile, PowerFrontmatter } from "../model.js";
import { splitFrontmatter } from "./steering.js";

export function parsePowerMd(path: string, content: string): ParsedFile {
  const base: ParsedFile = { surface: "power", path, content };
  const { frontmatterRaw, body } = splitFrontmatter(content);

  if (frontmatterRaw === undefined) {
    return {
      ...base,
      parsed: { kind: "power-md", frontmatter: {}, body },
    };
  }

  let data: unknown;
  try {
    data = parseYaml(frontmatterRaw);
  } catch (e) {
    return {
      ...base,
      parseError: `Invalid POWER.md frontmatter YAML: ${(e as Error).message}`,
      parsed: { kind: "power-md", frontmatter: {}, body },
    };
  }

  if (data == null || typeof data !== "object") {
    return { ...base, parsed: { kind: "power-md", frontmatter: {}, body } };
  }
  const obj = data as Record<string, unknown>;
  const fm: PowerFrontmatter = {
    name: typeof obj["name"] === "string" ? obj["name"] : undefined,
    description: typeof obj["description"] === "string" ? obj["description"] : undefined,
    keywords: Array.isArray(obj["keywords"])
      ? obj["keywords"].filter((k): k is string => typeof k === "string")
      : typeof obj["keywords"] === "string"
        ? obj["keywords"].split(/[\s,]+/).filter(Boolean)
        : undefined,
    raw: obj,
  };
  return { ...base, parsed: { kind: "power-md", frontmatter: fm, body } };
}
