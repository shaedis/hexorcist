/**
 * Parser for AGENTS.md. Always included, no inclusion modes.
 * Treated like `always` steering but with its own surface for reporting.
 */
import type { ParsedFile } from "../model.js";

export function parseAgentsMd(path: string, content: string): ParsedFile {
  return {
    surface: "agents-md",
    path,
    content,
    parsed: { kind: "agents-md", body: content },
  };
}
