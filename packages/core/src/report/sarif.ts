/**
 * SARIF 2.1.0 output. See https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html
 * The property test suite validates this against the SARIF 2.1.0 schema shape.
 */
import type { Finding, Rule, Severity } from "../model.js";
import type { Coverage } from "./json.js";

export interface SarifReport {
  $schema: string;
  version: "2.1.0";
  runs: SarifRun[];
}

interface SarifRun {
  properties?: { coverage: Coverage };
  tool: {
    driver: {
      name: string;
      version: string;
      informationUri: string;
      rules: SarifRule[];
    };
  };
  results: SarifResult[];
}

interface SarifRule {
  id: string;
  name: string;
  shortDescription: { text: string };
  defaultConfiguration: { level: string };
  properties: { tags: string[] };
}

interface SarifResult {
  ruleId: string;
  level: "none" | "note" | "warning" | "error";
  message: { text: string };
  locations: SarifLocation[];
  partialFingerprints?: { primary: string };
  properties?: { source: "rule" | "judge"; confidence: number };
}

interface SarifLocation {
  physicalLocation: {
    artifactLocation: { uri: string };
    region?: { startLine: number; startColumn?: number };
  };
}

const SEVERITY_TO_LEVEL: Record<Severity, "none" | "note" | "warning" | "error"> = {
  info: "none",
  low: "note",
  medium: "warning",
  high: "error",
  critical: "error",
};

const TOOL_NAME = "Hexorcist";
const TOOL_VERSION = "0.1.0";
const INFO_URI = "https://github.com/kiroween/hexorcist";

export function toSarif(findings: readonly Finding[], rules: readonly Rule[], coverage?: Coverage): SarifReport {
  const ruleMap = new Map(rules.map((r) => [r.id, r]));
  const sarifRules: SarifRule[] = rules.map((r) => ({
    id: r.id,
    name: r.id,
    shortDescription: { text: r.title },
    defaultConfiguration: { level: SEVERITY_TO_LEVEL[r.defaultSeverity] },
    properties: { tags: ["security", r.surfaces[0] ?? "unknown"] },
  }));

  const results: SarifResult[] = findings.map((f) => ({
    ruleId: f.ruleId,
    level: SEVERITY_TO_LEVEL[f.severity],
    message: { text: f.message },
    locations: [
      {
        physicalLocation: {
          artifactLocation: { uri: f.file },
          region: f.line
            ? { startLine: f.line, ...(f.column ? { startColumn: f.column } : {}) }
            : undefined,
        },
      },
    ],
    partialFingerprints: { primary: `${f.file}:${f.line ?? 0}:${f.ruleId}` },
    properties: { source: f.source, confidence: f.confidence },
  }));

  void ruleMap; // available for future enrichment

  return {
    $schema: "https://docs.oasis-open.org/sarif/sarif/v2.1.0/cos02/sarif-schema-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        ...(coverage ? { properties: { coverage } } : {}),
        tool: {
          driver: {
            name: TOOL_NAME,
            version: TOOL_VERSION,
            informationUri: INFO_URI,
            rules: sarifRules,
          },
        },
        results,
      },
    ],
  };
}
