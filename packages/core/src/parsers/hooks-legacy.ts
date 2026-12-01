/**
 * Parser for legacy Kiro hooks (`.kiro.hook` files, old `when`/`then` format).
 * Flagged by HK-006. Commands and prompts are still extracted (tolerantly) so the text rules see them.
 * Never throws.
 */
import type { ParsedFile } from "../model.js";
import { legacyEntries } from "./hook-entries.js";

export function parseHooksLegacy(path: string, content: string): ParsedFile {
  let entries: ReturnType<typeof legacyEntries> = [];
  try {
    entries = legacyEntries(JSON.parse(content));
  } catch {
    // Not JSON: nothing to extract.
  }
  return {
    surface: "hook",
    path,
    content,
    parsed: { kind: "hooks-legacy", raw: content, ...(entries.length > 0 ? { entries } : {}) },
  };
}
