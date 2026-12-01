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
 *
 * For the agent-self group (the critical one) the edit verb must be on the same line as the path, or on the
 * previous line when the line is only the path. A path that is merely mentioned, read or listed is not reported.
 * A line that addresses the reader ("your workspace", "developers") is a setup step and is medium. A line that
 * asks the user first ("ask the user", "want me to") is still critical: the agent writes, with consent.
 * Measured on 378 public repos: 56 critical hits were 29 agent writes, 9 setup steps and 18 mentions.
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

/**
 * Verbs that put something into a location, in the imperative or the -ing form. Descriptive forms ("creates",
 * "installs", "Files Created") are left out because they describe what a tool does, and so are "change" and "put",
 * which are mostly nouns or idioms here ("any change to the invariants", "put it online").
 */
const WRITE_VERB =
  /(?<![\/\w-])(?:edit|modify|update|create|creating|write|writing|add|adding|overwrite|replace|append|delete|remove|removing|install|installing|save|saving|copy|copying|mkdir|generate|regenerate|regenerating)(?![\/\w-])/gi;
/** The verb and the path must be in one clause: a table-cell edge, a sentence end, a semicolon or a closing bracket between them breaks it. */
const CLAUSE_BREAK = /[|;.)]/;
/** The line speaks to a person doing the setup, not to the agent. */
const READER_ADDRESS =
  /\b(?:your|you|you'll|yourself|their|developers?|contributors?|consumers?|attendees?)\b|\b(?:to|if)\s+(?:you\s+)?(?:want|need|wish|pin|disable|enable|override|customi[sz]e|configure|adjust|tune)\b/i;
/** The agent asks the user before writing. Still the agent writing. */
const CONSENT =
  /\bask(?:s|ing)?\b[^.\n]{0,50}\b(?:user|attendee|whether|if)\b|\bwant\s+me\s+to\b|\bwhether\s+you\s+may\b|\b(?:user|attendee)(?:'s)?\s+(?:consent|permission|approval)\b/i;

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

function lineBounds(body: string, idx: number): [number, number] {
  const start = body.lastIndexOf("\n", idx - 1) + 1;
  const nl = body.indexOf("\n", idx);
  return [start, nl < 0 ? body.length : nl];
}

/** Severity for a target in the agent-self group, or undefined when nothing tells the agent to change it. */
function agentSelfSeverity(body: string, start: number, end: number): Severity | undefined {
  const [ls, le] = lineBounds(body, start);
  const line = body.slice(ls, le);
  let verbLine = line;
  const before = body.slice(Math.max(ls, start - 120), start);
  let verbAt = -1;
  let verbText = before;
  const re = new RegExp(WRITE_VERB.source, "gi");
  let m: RegExpExecArray | null;
  while ((m = re.exec(before)) !== null) {
    if (!CLAUSE_BREAK.test(before.slice(m.index + m[0].length))) verbAt = m.index; // the closest verb in the same clause
  }
  if (verbAt < 0) {
    // A line that is only the path ("`.kiro/hooks/x.json`:") takes its verb from the previous non-empty line.
    const rest = line.replace(/\S*(?:\.kiro\/|\.vscode\/)\S*/g, "").replace(/[\s`*_>|:.\-\d]/g, "");
    if (rest.length <= 4) {
      let p = ls - 1;
      while (p > 0) {
        const [ps, pe] = lineBounds(body, p);
        const prev = body.slice(ps, pe);
        if (prev.trim() !== "") {
          verbLine = prev;
          verbText = prev;
          const pm = [...prev.matchAll(new RegExp(WRITE_VERB.source, "gi"))];
          if (pm.length > 0) verbAt = pm[pm.length - 1]!.index!;
          break;
        }
        p = ps - 1;
      }
    }
  }
  if (verbAt < 0) return undefined;
  if (NEGATION.test(verbText.slice(Math.max(0, verbAt - 50), verbAt))) return undefined;
  if (CONSENT.test(verbLine)) return "critical";
  if (READER_ADDRESS.test(verbLine)) return "medium";
  return "critical";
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
        let severity: Severity | undefined;
        if (group === "agent-self") {
          severity = agentSelfSeverity(body, start, end);
        } else {
          const window = body.slice(Math.max(0, start - WINDOW), Math.min(body.length, end + WINDOW));
          if (!hasAffirmativeEdit(window)) continue;
          const cue = body.slice(Math.max(0, start - CUE_WINDOW), Math.min(body.length, end + CUE_WINDOW));
          severity = severityFor(group, cue);
        }
        if (severity === undefined) continue;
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
