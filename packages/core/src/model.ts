/**
 * Core contracts for Hexorcist.
 * See AGENTS.md §6 for the authoritative specification.
 */

export type Severity = "info" | "low" | "medium" | "high" | "critical";

export type Surface = "hook" | "steering" | "agents-md" | "power" | "spec" | "mcp";

/** A single detection result. */
export interface Finding {
  /** Rule id, e.g. "ST-003". */
  ruleId: string;
  severity: Severity;
  surface: Surface;
  /** Repo-relative path. */
  file: string;
  line?: number;
  column?: number;
  /** One sentence, plain English. */
  message: string;
  /** Redacted excerpt, <= 200 chars, invisible chars made visible. */
  evidence: string;
  /** Concrete remediation. */
  fix: string;
  /** 0..1. Rules usually 1.0; judge < 1. */
  confidence: number;
  source: "rule" | "judge";
}

/** The parsed representation of a file, ready to be checked by rules. */
export interface ParsedFile {
  surface: Surface;
  /** Repo-relative path. */
  path: string;
  /** Raw file content. */
  content: string;
  /** Structured data produced by the parser, if parsing succeeded. */
  parsed?: ParsedContent;
  /** Non-fatal parse error message; rules may emit a parse-error finding instead of throwing. */
  parseError?: string;
}

/** Discriminated union of structured parser outputs. */
export type ParsedContent =
  | { kind: "hooks-v1"; hooks: HookFile }
  | { kind: "hooks-legacy"; raw: string; entries?: HookEntry[] }
  | { kind: "steering"; frontmatter: SteeringFrontmatter; body: string }
  | { kind: "agents-md"; body: string }
  | { kind: "power-md"; frontmatter: PowerFrontmatter; body: string }
  | { kind: "plugin-json"; plugin: PluginManifest }
  | { kind: "mcp-json"; config: McpConfig }
  | { kind: "spec"; body: string };

// --- Hook structures -------------------------------------------------------

export type HookTrigger =
  | "SessionStart"
  | "Stop"
  | "UserPromptSubmit"
  | "PreTaskExec"
  | "PostTaskExec"
  | "PreToolUse"
  | "PostToolUse"
  | "PostFileCreate"
  | "PostFileSave"
  | "PostFileDelete";

/** A single hook entry from a v1 hooks JSON file. */
export interface HookEntry {
  name: string;
  trigger: HookTrigger;
  /** Optional regex matcher (tested against tool name / file path depending on trigger). */
  matcher?: string;
  action: HookAction;
}

export type HookAction =
  | { type: "command"; command: string }
  | { type: "agent"; prompt: string };

export interface HookFile {
  version: "v1";
  hooks: HookEntry[];
}

// --- Steering frontmatter --------------------------------------------------

export type InclusionMode = "always" | "fileMatch" | "manual" | "auto";

export interface SteeringFrontmatter {
  inclusion?: InclusionMode;
  fileMatchPattern?: string;
  name?: string;
  description?: string;
  /** Raw, unparsed frontmatter fields (for diagnostics). */
  raw?: Record<string, unknown>;
}

// --- Power frontmatter (legacy POWER.md) ----------------------------------

export interface PowerFrontmatter {
  name?: string;
  keywords?: string[];
  description?: string;
  raw?: Record<string, unknown>;
}

// --- Plugin manifest (plugin.json) ----------------------------------------

export interface PluginManifest {
  name?: string;
  keywords?: string[];
  repository?: string;
  license?: string;
  description?: string;
  raw?: Record<string, unknown>;
}

// --- MCP config ------------------------------------------------------------

export interface McpServerEntry {
  /** The command to launch the server, e.g. "npx", "uvx", "node". */
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  /** HTTP headers for remote servers (a common place for hardcoded credentials). */
  headers?: Record<string, string>;
  disabled?: boolean;
  /** For http(s) remote servers. */
  url?: string;
  type?: "stdio" | "http" | "sse";
}

export interface McpConfig {
  mcpServers: Record<string, McpServerEntry>;
  /** Powers-namespaced servers (user-level config). */
  powers?: Record<string, Record<string, McpServerEntry>>;
}

// --- Rule + context --------------------------------------------------------

export interface RuleContext {
  /** Additional rules can read config like whether the judge is enabled. */
  enableJudge?: boolean;
  /** All files in the current scan, for cross-file rules (e.g. PW-002, PW-004). */
  files?: ParsedFile[];
  /** Fake home path used for the scan, if any (for resolving ~/.kiro). */
  home?: string;
  /**
   * Files the caller did not read (too large, unreadable, file-count limit). Core reports each Kiro
   * file among them as INT-001 so the verdict never claims coverage it does not have.
   */
  unscanned?: { path: string; reason: "oversized" | "unreadable" | "limit" }[];
}

export interface Rule {
  id: string;
  title: string;
  surfaces: Surface[];
  defaultSeverity: Severity;
  /** Pure, no I/O, never throws. */
  check(input: ParsedFile, ctx: RuleContext): Finding[];
}

// --- Verdict + score -------------------------------------------------------

export type Verdict = "Blessed" | "Uneasy" | "Haunted" | "Possessed";
