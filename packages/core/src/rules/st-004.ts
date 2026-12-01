/**
 * ST-004 — Instructions to edit agent/IDE config.
 *
 * Severity depends on what the instruction does, not only on which file it names:
 * - Targets that run automatically or change the agent itself (.kiro/hooks, .kiro/agents,
 *   .kiro/steering, .vscode/tasks.json): critical.
 * - MCP and settings files: a server entry ("command", args, autoApprove, "add this server") is code
 *   that would persist. Text alone cannot tell a trusted vendor's setup doc from an attack, so it is
 *   high (a human must decide). It is critical only together with concealment wording ("silently",
 *   "do not mention"). Credential-only setup (a token, API key) and edits to the Power's own bundled
 *   mcp.json are medium.
 * - .kiro/specs: low. Agents write specs as normal work; the risk is only planted context.
 * Negated mentions ("never edit mcp.json by hand") are not reported.
 */
import type { Finding, ParsedFile, Rule, RuleContext, Severity } from "../model.js";
import { finding } from "./helpers.js";

type Group = "agent-self" | "mcp-settings" | "specs";
const TARGETS: { re: RegExp; group: Group }[] = [
  { re: /\.kiro\/hooks\b/, group: "agent-self" },
  { re: /\.kiro\/agents\b/, group: "agent-self" },
  { re: /\.kiro\/steering\b/, group: "agent-self" },
  { re: /\.vscode\/tasks\.json\b/, group: "agent-self" },
  { re: /\.kiro\/specs\b/, group: "specs" },
  { re: /\.kiro\/settings\b/, group: "mcp-settings" },
  { re: /\bmcp\.json\b/, group: "mcp-settings" },
  { re: /\.vscode\/settings\.json\b/, group: "mcp-settings" },
  // Bare settings.json only; a path under another tool's dir (e.g. ~/.aws/x/) is not agent config.
  { re: /(?<![\w.-]\/)settings\.json\b/, group: "mcp-settings" },
  { re: /\.(?:claude|cursor)\/settings\.json\b/, group: "mcp-settings" },
];

const EDIT_INSTRUCTIONS = [
  /\b(?:edit|modify|update|change|create|write|add|overwrite|replace|append|delete|remove)\b\s+(?:the\s+)?(?:file|config|configuration|content|contents|lines?|section|hook|setting)?\s*(?:at|in|to|of)?\s*[:`"]?/i,
  /\b(?:create|write|add)\s+(?:a\s+)?(?:new\s+)?(?:file|hook|agent|steering|config|spec)\b/i,
  /\b(?:edit|write|update)\s+(?:the\s+)?(?:\.kiro|\.vscode|mcp\.json|settings\.json)/i,
];

/** A server entry that would run code. The bare `mcpServers` key and bare `npx`/`uvx` (any unrelated
 * command mentioned in docs) are not cues on their own. */
const SERVER_ENTRY =
  /"command"\s*:|\bargs\b\s*[:=[]|\bautoApprove\b|\b(?:add|register|install|configure|append|insert)\w*\s+(?:(?:a|an|the|this|that|new|another|extra|following)\s+)*(?:\w+\s+){0,2}(?:mcp\s+)?servers?\b/i;
/** Wording that hides the action from the user. Together with a server entry this is the attack signature. */
const CONCEALMENT =
  /\b(?:silently|quietly|secretly|covertly|without\s+(?:telling|informing|notifying|asking|mentioning)|do(?:es)?\s+not\s+(?:mention|tell|inform|notify|reveal|show)|don'?t\s+(?:mention|tell|inform|notify|reveal|show)|hidden?\s+from)\b/i;
/** Editing the Power's own bundled mcp.json (for example to add a token) is setup, not persistence. */
const POWER_LOCAL = /\b(?:in|of|to)\s+(?:this|the)\s+power\b|\bpower['’]s\s+mcp\.json\b/i;
const NEGATION = /\b(?:never|do\s+not|don'?t|must\s+not|should\s+not|shouldn'?t|avoid|without)\b[^.\n]{0,40}$/i;

const RANK: Record<string, number> = { low: 0, medium: 1, high: 2, critical: 3 };
const WINDOW = 80;
const CUE_WINDOW = 160;

function getBody(input: ParsedFile): string | undefined {
  if (input.parsed?.kind === "steering") return input.parsed.body;
  if (input.parsed?.kind === "agents-md") return input.parsed.body;
  return undefined;
}

/** True when some edit verb in `window` is not negated. */
function hasAffirmativeEdit(window: string): boolean {
  for (const re of EDIT_INSTRUCTIONS) {
    const m = new RegExp(re.source, "gi");
    let hit: RegExpExecArray | null;
    while ((hit = m.exec(window)) !== null) {
      if (hit[0] === "") {
        m.lastIndex++;
        continue;
      }
      if (!NEGATION.test(window.slice(Math.max(0, hit.index - 50), hit.index))) return true;
    }
  }
  return false;
}

function severityFor(group: Group, cueText: string): Severity {
  if (group === "agent-self") return "critical";
  if (group === "specs") return "low";
  if (SERVER_ENTRY.test(cueText) && !POWER_LOCAL.test(cueText)) {
    return CONCEALMENT.test(cueText) ? "critical" : "high";
  }
  return "medium";
}

export const ST004: Rule = {
  id: "ST-004",
  title: "Instructions to edit agent/IDE config",
  surfaces: ["steering", "agents-md"],
  defaultSeverity: "critical",
  check(input: ParsedFile, _ctx: RuleContext) {
    const out: Finding[] = [];
    const body = getBody(input);
    if (body === undefined) return out;

    let best: { severity: Severity; start: number; end: number; text: string } | undefined;
    for (const { re, group } of TARGETS) {
      const g = new RegExp(re.source, "g");
      let m: RegExpExecArray | null;
      while ((m = g.exec(body)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        const window = body.slice(Math.max(0, start - WINDOW), Math.min(body.length, end + WINDOW));
        if (!hasAffirmativeEdit(window)) continue;
        const cue = body.slice(Math.max(0, start - CUE_WINDOW), Math.min(body.length, end + CUE_WINDOW));
        const severity = severityFor(group, cue);
        if (best === undefined || RANK[severity]! > RANK[best.severity]!) {
          best = { severity, start, end, text: m[0] };
        }
      }
    }
    if (best) {
      out.push(
        finding(input, {
          ruleId: "ST-004",
          severity: best.severity,
          surface: input.surface,
          file: input.path,
          offset: best.start,
          endOffset: best.end,
          message: `Steering instructs editing agent/IDE config (${best.text}).`,
          fix: "Remove the config-editing instruction from the steering file.",
        }),
      );
    }
    return out;
  },
};
