import type { Surface } from "@hexorcist/core";

export interface CompletionRequest {
  system: string;
  user: string;
}

/** Anything that can answer a chat prompt with text. Faked in tests; HTTP in production. */
export interface JudgeClient {
  complete(req: CompletionRequest): Promise<string>;
}

export type JudgeErrorKind = "http" | "timeout" | "network" | "bad-response";

/**
 * Judge failure. The message is built by us from the kind and HTTP status only; it never contains a
 * response body, a prompt, or the API key.
 */
export class JudgeError extends Error {
  constructor(
    readonly kind: JudgeErrorKind,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "JudgeError";
  }
}

export interface JudgeConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
  timeoutMs: number;
  /** Reply token cap sent as max_tokens. Reasoning models need far more than the default. */
  maxTokens: number;
}

export interface JudgeOptions {
  /** Minimum model confidence before anything is reported. Default 0.7. */
  minConfidence?: number;
  /** Maximum number of model calls per run. Default 20. */
  maxCalls?: number;
  /** Maximum characters of file text sent per call. Default 8000. */
  maxChars?: number;
  /** Stop after this many consecutive failures. Default 3. */
  maxConsecutiveFailures?: number;
  /** Boundary generator, injectable for deterministic tests. */
  nonce?: () => string;
}

/** A file the judge was asked to assess but did not (failed or refused call, call cap, early stop). */
export interface JudgeGap {
  file: string;
  surface: Surface;
  reason: "failed" | "cap" | "aborted";
  /** For "failed": our own description of the failure, such as "http 400". */
  detail?: string;
}

export interface JudgeReport {
  callsMade: number;
  flagged: number;
  /** Candidates not judged because of the call cap. */
  skippedByCap: number;
  /** Files whose text was cut to maxChars. */
  truncated: number;
  failures: number;
  /** Distinct failure descriptions, e.g. "http 401". */
  failureKinds: string[];
  /** True when the run stopped early because of repeated failures. */
  aborted: boolean;
  /** Files that were not assessed. A refusal here is a coverage gap, not a clean result. */
  gaps: JudgeGap[];
}
