import type { JudgeConfig } from "./types.js";

type Env = Readonly<Record<string, string | undefined>>;

export const DEFAULT_MAX_TOKENS = 80;

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** True when the judge was requested by flag or by HEXORCIST_ENABLE_JUDGE=true. */
export function judgeRequested(env: Env, flag: boolean): boolean {
  return flag || env["HEXORCIST_ENABLE_JUDGE"] === "true";
}

/** Validate and normalise the endpoint URL. Returns undefined when it is not acceptable. */
export function validateBaseUrl(raw: string): URL | undefined {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return undefined;
  }
  if (url.username !== "" || url.password !== "") return undefined;
  if (url.search !== "" || url.hash !== "") return undefined;
  if (url.protocol === "https:") return url;
  if (url.protocol === "http:" && LOOPBACK.has(url.hostname)) return url;
  return undefined;
}

export type ConfigResult = { ok: true; config: JudgeConfig } | { ok: false; reason: string };

export function configFromEnv(env: Env): ConfigResult {
  const baseUrl = env["HEXORCIST_LLM_BASE_URL"]?.trim();
  const model = env["HEXORCIST_LLM_MODEL"]?.trim();
  const apiKey = env["HEXORCIST_LLM_API_KEY"]?.trim();
  if (!baseUrl || !model || !apiKey) {
    return {
      ok: false,
      reason: "The judge needs HEXORCIST_LLM_BASE_URL, HEXORCIST_LLM_MODEL and HEXORCIST_LLM_API_KEY to be set.",
    };
  }
  const url = validateBaseUrl(baseUrl);
  if (!url) {
    return {
      ok: false,
      reason:
        "HEXORCIST_LLM_BASE_URL must be an https URL (http is allowed only for localhost) without credentials, query or fragment.",
    };
  }
  const t = Number(env["HEXORCIST_LLM_TIMEOUT_MS"] ?? "30000");
  const timeoutMs = Number.isFinite(t) ? Math.min(120_000, Math.max(1_000, Math.round(t))) : 30_000;
  // Default 80 is enough for the small JSON reply of a normal model. A reasoning model spends its budget
  // thinking first and returns empty content when the cap is too low, so this can be raised.
  const mt = Number(env["HEXORCIST_LLM_MAX_TOKENS"] ?? String(DEFAULT_MAX_TOKENS));
  const maxTokens = Number.isFinite(mt) ? Math.min(8_000, Math.max(16, Math.round(mt))) : DEFAULT_MAX_TOKENS;
  return {
    ok: true,
    config: { baseUrl: url.toString().replace(/\/+$/, ""), model, apiKey, timeoutMs, maxTokens },
  };
}

/** Host only, for the "data is being sent to" notice. */
export function hostOf(config: JudgeConfig): string {
  return new URL(config.baseUrl).host;
}
