/**
 * Parser for `.kiro/specs/**` files (markdown requirements/design/tasks).
 * SP-001 scans these bodies for secrets/tokens/internal URLs.
 */
import type { ParsedFile } from "../model.js";

export function parseSpec(path: string, content: string): ParsedFile {
  return {
    surface: "spec",
    path,
    content,
    parsed: { kind: "spec", body: content },
  };
}
