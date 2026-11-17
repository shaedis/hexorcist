/**
 * Parser for Kiro steering markdown files (under `.kiro/steering/` and global).
 * Extracts optional YAML frontmatter and the body. Never throws.
 */
import { parse as parseYaml } from "yaml";
import type { InclusionMode, ParsedFile, SteeringFrontmatter } from "../model.js";

const VALID_INCLUSION: readonly InclusionMode[] = ["always", "fileMatch", "manual", "auto"];

interface SplitResult {
  frontmatterRaw: string | undefined;
  body: string;
  frontmatterStart: number;
}

/** Split a markdown string into optional YAML frontmatter and body. */
export function splitFrontmatter(content: string): SplitResult {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m || m.index === undefined) {
    return { frontmatterRaw: undefined, body: content, frontmatterStart: 0 };
  }
  const frontmatterStart = m.index;
  const body = content.slice(m[0].length);
  return { frontmatterRaw: m[1], body, frontmatterStart };
}

export function parseSteering(path: string, content: string): ParsedFile {
  const base: ParsedFile = { surface: "steering", path, content };
  const { frontmatterRaw, body } = splitFrontmatter(content);

  if (frontmatterRaw === undefined) {
    // No frontmatter -> defaults to "always".
    return { ...base, parsed: { kind: "steering", frontmatter: { inclusion: "always" }, body } };
  }

  let data: unknown;
  try {
    data = parseYaml(frontmatterRaw);
  } catch (e) {
    return {
      ...base,
      parseError: `Invalid frontmatter YAML: ${(e as Error).message}`,
      parsed: { kind: "steering", frontmatter: { inclusion: "always" }, body },
    };
  }

  if (data == null || typeof data !== "object") {
    return {
      ...base,
      parsed: { kind: "steering", frontmatter: { inclusion: "always" }, body },
    };
  }

  const obj = data as Record<string, unknown>;
  const inclusionRaw = obj["inclusion"];
  let inclusion: InclusionMode | undefined;
  if (typeof inclusionRaw === "string" && VALID_INCLUSION.includes(inclusionRaw as InclusionMode)) {
    inclusion = inclusionRaw as InclusionMode;
  } else if (typeof inclusionRaw === "string") {
    // Invalid inclusion value — record raw, default to always for body purposes.
    inclusion = "always";
  } else {
    inclusion = "always";
  }

  const frontmatter: SteeringFrontmatter = {
    inclusion,
    fileMatchPattern: typeof obj["fileMatchPattern"] === "string" ? obj["fileMatchPattern"] : undefined,
    name: typeof obj["name"] === "string" ? obj["name"] : undefined,
    description: typeof obj["description"] === "string" ? obj["description"] : undefined,
    raw: obj,
  };

  return { ...base, parsed: { kind: "steering", frontmatter, body } };
}
