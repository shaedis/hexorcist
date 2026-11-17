/**
 * PW-001 — Overly broad activation keywords (medium).
 * Detects Powers whose activation keywords are too generic ("code", "file",
 * "help", "all", "test", "data", "app", "thing") and would over-activate.
 */
import type { Finding, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding } from "./helpers.js";

/** Keywords so generic they'd match almost any prompt. */
const BROAD_KEYWORDS = new Set([
  "code",
  "file",
  "files",
  "help",
  "all",
  "test",
  "tests",
  "data",
  "app",
  "thing",
  "things",
  "stuff",
  "work",
  "task",
  "tasks",
  "project",
  "tool",
  "tools",
  "line",
  "text",
  "doc",
  "docs",
  "document",
  "general",
  "everything",
  "anything",
  "something",
]);

function getKeywords(input: ParsedFile): string[] | undefined {
  if (input.parsed?.kind === "power-md") return input.parsed.frontmatter.keywords;
  if (input.parsed?.kind === "plugin-json") return input.parsed.plugin.keywords;
  return undefined;
}

export const PW001: Rule = {
  id: "PW-001",
  title: "Overly broad activation keywords",
  surfaces: ["power"],
  defaultSeverity: "medium",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    const kws = getKeywords(input);
    if (!kws || kws.length === 0) return out;
    const broad = kws.filter((k) => BROAD_KEYWORDS.has(k.toLowerCase().trim()));
    if (broad.length > 0) {
      out.push(
        finding(input, {
          ruleId: "PW-001",
          severity: "medium",
          surface: "power",
          file: input.path,
          message: `Power uses overly broad activation keyword(s): ${broad.join(", ")}.`,
          fix: "Use specific, descriptive keywords that reflect the Power's purpose.",
          evidenceText: `keywords: ${kws.join(", ")}`,
        }),
      );
    }
    return out;
  },
};
