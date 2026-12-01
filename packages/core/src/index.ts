/**
 * @hexorcist/core — pure scanner.
 * parse(string) -> model -> rules -> Finding[]. No fs, no network.
 */
// Model
export type {
  Severity,
  Surface,
  Finding,
  ParsedFile,
  ParsedContent,
  Rule,
  RuleContext,
  Verdict,
  HookEntry,
  HookAction,
  HookTrigger,
  HookFile,
  SteeringFrontmatter,
  InclusionMode,
  PowerFrontmatter,
  PluginManifest,
  McpConfig,
  McpServerEntry,
} from "./model.js";
export { SEVERITY_ORDER, severityRank } from "./util.js";

// Parsers
export { parse, isRecognizedPath } from "./parsers/index.js";
export {
  parseHooksV1,
  parseHooksLegacy,
  parseSteering,
  parseAgentsMd,
  parsePowerMd,
  parsePluginJson,
  parseMcpJson,
  parseSpec,
} from "./parsers/index.js";
export { splitFrontmatter } from "./parsers/steering.js";
export { hookFileSchema } from "./parsers/hooks-v1.js";

// Rules
export {
  HK001, HK002, HK003, HK004, HK005, HK006,
  ST001, ST002, ST003, ST004, ST005, ST006,
  PW001, PW002, PW003, PW005,
  SP001, CF001, INT001,
  allRules, ruleById, rulesForSurface,
} from "./rules/index.js";
export { INVISIBLE_CHARS } from "./rules/st-002.js";

// Report
export { verdict, highestSeverity, score } from "./report/index.js";
export { toSarif } from "./report/sarif.js";
export { toJsonReport } from "./report/json.js";
export type { SarifReport } from "./report/sarif.js";
export type { JsonReport, Coverage } from "./report/json.js";

// Scanner
export { scan, isRelevantUnscanned } from "./scan.js";
export type { ScanResult } from "./scan.js";

// Utilities
export { redact, hasSecret, makeVisible, truncate, offsetToLineCol, lines, firstMatchLine } from "./util.js";
