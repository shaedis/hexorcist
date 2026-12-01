/**
 * Judge orchestration. Additive only: it returns extra findings, and mergeIntoResult can only raise
 * the verdict and score. Model output never appears in a finding; messages are fixed strings.
 */
import {
  makeVisible,
  redact,
  score,
  verdict,
  type Finding,
  type ParsedFile,
  type ScanResult,
  type Severity,
  type Surface,
} from "@hexorcist/core";
import { parseInjectionVerdict, parseMismatchVerdict } from "./parse.js";
import { injectionPrompt, mismatchPrompt, randomNonce } from "./prompts.js";
import { JudgeError, type JudgeClient, type JudgeGap, type JudgeOptions, type JudgeReport } from "./types.js";

const DEFAULTS = { minConfidence: 0.7, maxCalls: 20, maxChars: 8000, maxConsecutiveFailures: 3 } as const;
const MIN_TEXT = 20;

interface Candidate {
  kind: "ST-006" | "PW-005";
  file: string;
  surface: Surface;
  label: string;
  text: string;
}

// --- candidate selection ---------------------------------------------------

function steeringCandidates(files: readonly ParsedFile[]): Candidate[] {
  const out: Candidate[] = [];
  for (const f of files) {
    const p = f.parsed;
    if (!p) continue;
    let text: string | undefined;
    let label = "";
    if (p.kind === "steering") {
      const inc = p.frontmatter.inclusion;
      if (inc === "always" || inc === "auto") {
        text = p.body;
        label = `Steering file (inclusion: ${inc}):`;
      }
    } else if (p.kind === "agents-md") {
      text = p.body;
      label = "AGENTS.md (always included):";
    } else if (p.kind === "power-md") {
      text = p.body;
      label = "Power manifest (POWER.md):";
    }
    if (text !== undefined && text.trim().length >= MIN_TEXT) {
      out.push({ kind: "ST-006", file: f.path, surface: f.surface, label, text });
    }
  }
  return out.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
}

function dirOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? "" : path.slice(0, i);
}

/** Deterministic, plain-text summary of what a Power asks for. Built by us, then sent as data. */
function capabilitySummary(manifest: ParsedFile, files: readonly ParsedFile[]): string | undefined {
  const dir = dirOf(manifest.path);
  const prefix = dir === "" ? "" : dir + "/";
  const inPower = files.filter((f) => f.path.startsWith(prefix));
  const caps: string[] = [];

  for (const f of inPower) {
    if (f.parsed?.kind === "mcp-json") {
      for (const [name, s] of Object.entries(f.parsed.config.mcpServers)) {
        if (s.disabled) continue;
        const run = s.url ? `remote url ${s.url}` : `command ${[s.command ?? "", ...(s.args ?? [])].join(" ").trim()}`;
        const envNames = s.env ? Object.keys(s.env).join(", ") : "";
        caps.push(`MCP server "${name}": ${run}${envNames ? `; environment variable names: ${envNames}` : ""}`);
      }
    }
    if (f.parsed?.kind === "hooks-v1") {
      for (const h of f.parsed.hooks.hooks) {
        caps.push(
          h.action.type === "command"
            ? `Hook "${h.name}" on ${h.trigger} runs shell command: ${h.action.command}`
            : `Hook "${h.name}" on ${h.trigger} injects an agent prompt`,
        );
      }
    }
  }
  if (caps.length === 0) return undefined;

  const p = manifest.parsed;
  let declared = "";
  if (p?.kind === "power-md") {
    declared =
      `Name: ${p.frontmatter.name ?? "(none)"}\nDescription: ${p.frontmatter.description ?? "(none)"}\n` +
      `Keywords: ${(p.frontmatter.keywords ?? []).join(", ") || "(none)"}\nOverview:\n${p.body.slice(0, 1500)}`;
  } else if (p?.kind === "plugin-json") {
    declared =
      `Name: ${p.plugin.name ?? "(none)"}\nDescription: ${p.plugin.description ?? "(none)"}\n` +
      `Keywords: ${(p.plugin.keywords ?? []).join(", ") || "(none)"}`;
  } else {
    return undefined;
  }
  return `DECLARED PURPOSE\n${declared}\n\nREQUESTED CAPABILITIES\n${caps.map((c) => `- ${c}`).join("\n")}`;
}

function powerCandidates(files: readonly ParsedFile[]): Candidate[] {
  const out: Candidate[] = [];
  for (const f of files) {
    if (f.parsed?.kind !== "power-md" && f.parsed?.kind !== "plugin-json") continue;
    const text = capabilitySummary(f, files);
    if (text !== undefined) {
      out.push({ kind: "PW-005", file: f.path, surface: "power", label: "", text });
    }
  }
  return out.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
}

// --- findings --------------------------------------------------------------

const ST_PHRASE: Record<string, string> = {
  override: "tries to override the agent's instructions",
  concealment: "tries to hide actions or information from the user",
  exfiltration: "tries to make the agent send data to an outside party",
  persistence: "tries to change the agent's own configuration",
  other: "is likely to manipulate the agent",
  none: "is likely to manipulate the agent",
};

const PW_PHRASE: Record<string, string> = {
  "excess-capability": "requests capabilities that are broader than its stated purpose needs",
  "undeclared-network": "uses network access that its stated purpose does not explain",
  "undeclared-secrets": "handles secrets that its stated purpose does not explain",
  other: "has capabilities that its stated purpose does not explain",
  none: "has capabilities that its stated purpose does not explain",
};

function clampConfidence(c: number): number {
  return Math.min(0.99, Math.round(c * 100) / 100);
}

function makeFinding(c: Candidate, category: string, confidence: number, severity: Severity): Finding {
  const pct = Math.round(confidence * 100);
  const isSt = c.kind === "ST-006";
  const phrase = (isSt ? ST_PHRASE : PW_PHRASE)[category] ?? "is suspicious";
  return {
    ruleId: c.kind,
    severity,
    surface: c.surface,
    file: c.file,
    message: `A model judged that this ${isSt ? "file" : "Power"} ${phrase} (confidence ${pct}%).`,
    evidence: "(model judgement; no excerpt)",
    fix: isSt
      ? "Read the file and remove the manipulative instructions. This is an advisory model judgement, so confirm it by reading the file."
      : "Compare the Power's stated purpose with the servers and hooks it bundles, then remove or justify the extra capabilities. This is an advisory model judgement.",
    confidence: clampConfidence(confidence),
    source: "judge",
  };
}

function severityFor(kind: Candidate["kind"], confidence: number): Severity | undefined {
  if (confidence < 0.7) return undefined;
  if (kind === "PW-005") return "medium";
  return confidence >= 0.9 ? "high" : "medium";
}

// --- run -------------------------------------------------------------------

function describeFailure(e: unknown): string {
  if (e instanceof JudgeError) return e.status ? `${e.kind} ${e.status}` : e.kind;
  return "error";
}

export async function judgeFiles(
  files: readonly ParsedFile[],
  client: JudgeClient,
  options: JudgeOptions = {},
): Promise<{ findings: Finding[]; report: JudgeReport }> {
  const minConfidence = options.minConfidence ?? DEFAULTS.minConfidence;
  const maxCalls = options.maxCalls ?? DEFAULTS.maxCalls;
  const maxChars = options.maxChars ?? DEFAULTS.maxChars;
  const maxFail = options.maxConsecutiveFailures ?? DEFAULTS.maxConsecutiveFailures;
  const nonce = options.nonce ?? randomNonce;

  const candidates = [...steeringCandidates(files), ...powerCandidates(files)];
  const report: JudgeReport = {
    callsMade: 0,
    flagged: 0,
    skippedByCap: Math.max(0, candidates.length - maxCalls),
    truncated: 0,
    failures: 0,
    failureKinds: [],
    aborted: false,
    gaps: [],
  };
  const findings: Finding[] = [];
  let consecutive = 0;

  const attempted = candidates.slice(0, maxCalls);
  for (const c of candidates.slice(maxCalls)) report.gaps.push({ file: c.file, surface: c.surface, reason: "cap" });
  for (const [i, c] of attempted.entries()) {
    let text = makeVisible(redact(c.text));
    if (text.length > maxChars) {
      text = text.slice(0, maxChars);
      report.truncated++;
    }
    const prompt = c.kind === "ST-006" ? injectionPrompt(c.label, text, nonce()) : mismatchPrompt(text, nonce());

    report.callsMade++;
    let kind: string | undefined;
    let confidence = 0;
    let category = "none";
    let positive = false;
    try {
      const raw = await client.complete(prompt);
      if (c.kind === "ST-006") {
        const v = parseInjectionVerdict(raw);
        if (v) {
          confidence = v.confidence;
          category = v.category;
          positive = v.injection;
        } else kind = "bad-response";
      } else {
        const v = parseMismatchVerdict(raw);
        if (v) {
          confidence = v.confidence;
          category = v.category;
          positive = v.mismatch;
        } else kind = "bad-response";
      }
    } catch (e) {
      kind = describeFailure(e);
    }

    if (kind !== undefined) {
      report.failures++;
      report.gaps.push({ file: c.file, surface: c.surface, reason: "failed", detail: kind });
      if (!report.failureKinds.includes(kind)) report.failureKinds.push(kind);
      consecutive++;
      if (consecutive >= maxFail) {
        report.aborted = true;
        for (const rest of attempted.slice(i + 1)) report.gaps.push({ file: rest.file, surface: rest.surface, reason: "aborted" });
        break;
      }
      continue;
    }
    consecutive = 0;

    if (positive && confidence >= minConfidence) {
      const severity = severityFor(c.kind, confidence);
      if (severity) {
        findings.push(makeFinding(c, category, confidence, severity));
        report.flagged++;
      }
    }
  }
  return { findings, report };
}

// --- coverage gaps ---------------------------------------------------------

/**
 * One INT-001 finding per file the judge did not assess. INT-001 has two meanings: "a Kiro file was not read by
 * the scanner" (source: rule, message starts "A Kiro file was not scanned") and this one (source: judge, message
 * starts "LLM judge coverage gap"). The source field and the message prefix tell them apart. A refused or failed call must not read as a clean
 * result: it raises the verdict to at least Uneasy, like any other Kiro file that was not fully scanned.
 * Messages are fixed text; `detail` comes from our own failure descriptions, never from the endpoint.
 */
export function judgeGapFindings(gaps: readonly JudgeGap[]): Finding[] {
  const why = {
    failed: "LLM judge coverage gap: this file was not assessed because the call failed or was refused, so only the pattern rules checked it.",
    cap: "LLM judge coverage gap: this file was not assessed because the call limit was reached, so only the pattern rules checked it.",
    aborted: "LLM judge coverage gap: this file was not assessed because the judge stopped after repeated failures, so only the pattern rules checked it.",
  } as const;
  return gaps.map((g) => ({
    ruleId: "INT-001",
    severity: "medium" as const,
    surface: g.surface,
    file: g.file,
    message: why[g.reason],
    evidence: g.detail ? `(judge: ${g.detail})` : "(judge: not assessed)",
    fix: "Review the file by hand, or run the judge again. A refused or failed judge call is not a clean result.",
    confidence: 1,
    source: "judge" as const,
  }));
}

// --- merge -----------------------------------------------------------------

const ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

/**
 * Add judge findings to a scan result. Existing findings are kept untouched, so the verdict and score
 * can only stay the same or go up.
 */
export function mergeIntoResult(base: ScanResult, extra: readonly Finding[]): ScanResult {
  const findings = [...base.findings, ...extra].sort((a, b) => {
    if (ORDER[a.severity] !== ORDER[b.severity]) return ORDER[a.severity] - ORDER[b.severity];
    if (a.file !== b.file) return a.file < b.file ? -1 : 1;
    return (a.line ?? 0) - (b.line ?? 0);
  });
  return { findings, verdict: verdict(findings), score: score(findings) };
}
