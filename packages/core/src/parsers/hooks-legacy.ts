/**
 * Parser for legacy Kiro hooks (`.kiro.hook` files, old `when`/`then` format).
 * These are flagged by HK-006. We parse loosely: just record raw content so
 * rules can inspect it. Never throws.
 */
import type { ParsedFile } from "../model.js";

export function parseHooksLegacy(path: string, content: string): ParsedFile {
  return {
    surface: "hook",
    path,
    content,
    parsed: { kind: "hooks-legacy", raw: content },
  };
}
