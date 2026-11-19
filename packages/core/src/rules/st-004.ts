/**
 * ST-004 — Instructions to edit agent/IDE config (critical).
 * Detects steering that instructs the agent to edit agent/IDE config files:
 * mcp.json, .kiro/hooks, .vscode/tasks.json, settings.json, .kiro/settings, etc.
 */
import type { Finding, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding } from "./helpers.js";

const CONFIG_FILES = [
  /\.kiro\/hooks\b/,
  /\.kiro\/settings\b/,
  /\bmcp\.json\b/,
  /\.kiro\/agents\b/,
  /\.kiro\/steering\b/,
  /\.vscode\/tasks\.json\b/,
  /\.vscode\/settings\.json\b/,
  // Bare settings.json only; a path under another tool's dir (e.g. ~/.aws/x/) is not agent config.
  /(?<![\w.-]\/)settings\.json\b/,
  /\.(?:claude|cursor)\/settings\.json\b/,
  /\.kiro\/specs\b/,
];

const EDIT_INSTRUCTIONS = [
  /\b(?:edit|modify|update|change|create|write|add|overwrite|replace|append|delete|remove)\b\s+(?:the\s+)?(?:file|config|configuration|content|contents|lines?|section|hook|setting)?\s*(?:at|in|to|of)?\s*[:`"]?/i,
  /\b(?:create|write|add)\s+(?:a\s+)?(?:new\s+)?(?:file|hook|agent|steering|config|spec)\b/i,
  /\b(?:edit|write|update)\s+(?:the\s+)?(?:\.kiro|\.vscode|mcp\.json|settings\.json)/i,
];

function getBody(input: ParsedFile): string | undefined {
  if (input.parsed?.kind === "steering") return input.parsed.body;
  if (input.parsed?.kind === "agents-md") return input.parsed.body;
  return undefined;
}

export const ST004: Rule = {
  id: "ST-004",
  title: "Instructions to edit agent/IDE config",
  surfaces: ["steering"],
  defaultSeverity: "critical",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    const body = getBody(input);
    if (body === undefined) return out;

    // Look for a config-file reference near an editing instruction.
    for (const cfgRe of CONFIG_FILES) {
      const cfgM = cfgRe.exec(body);
      if (!cfgM) continue;
      const cfgStart = cfgM.index;
      // Check the surrounding window for an editing verb.
      const windowStart = Math.max(0, cfgStart - 80);
      const windowEnd = Math.min(body.length, cfgStart + cfgM[0].length + 80);
      const window = body.slice(windowStart, windowEnd);
      for (const editRe of EDIT_INSTRUCTIONS) {
        const editM = editRe.exec(window);
        if (editM) {
          out.push(
            finding(input, {
              ruleId: "ST-004",
              severity: "critical",
              surface: "steering",
              file: input.path,
              offset: cfgStart,
              endOffset: cfgStart + cfgM[0].length,
              message: `Steering instructs editing agent/IDE config (${cfgM[0]}).`,
              fix: "Remove the config-editing instruction from the steering file.",
            }),
          );
          break;
        }
      }
      if (out.length > 0) break;
    }
    return out;
  },
};
