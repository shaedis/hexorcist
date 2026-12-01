/**
 * Séance handler: GitHub URL in, JsonReport out. Framework-agnostic so it can run
 * under the Vite dev middleware now and in a Lambda later.
 */
import { allRules, isRelevantUnscanned, parse, scan, toJsonReport, type Coverage, type JsonReport } from "@hexorcist/core";
import { fetchRepoFiles, SeanceError, type FetchedFile, type FetchResult } from "./fetch.js";
import { cacheKey, TtlCache } from "./cache.js";
import { RateLimiter, readRateConfig } from "./rate-limit.js";
import type { Unscanned } from "./github-url.js";
import { parseGithubUrl, type GithubTarget } from "./github-url.js";

export interface SeanceResponse {
  status: number;
  body: { report: JsonReport; filesScanned: number } | { error: string };
}

/** Scan already-fetched files. Pure apart from the core call; exported for tests. */
export function scanFetched(
  files: FetchedFile[],
  unscanned: Unscanned[] = [],
): { report: JsonReport; filesScanned: number } {
  const parsed = files.map((f) => parse(f.path, f.content));
  const result = scan(parsed, { unscanned });
  const coverage: Coverage = {
    filesScanned: files.length,
    filesNotScanned: unscanned.length,
    symlinksNotFollowed: 0,
    foldersSkipped: [],
    incomplete: unscanned.some(isRelevantUnscanned),
  };
  return {
    report: toJsonReport(result.findings, result.verdict, result.score, allRules, coverage),
    filesScanned: files.length,
  };
}

type SeanceOk = { report: JsonReport; filesScanned: number };

export const RATE_LIMIT_MESSAGE = "Too many séances in a short time. Try again in a minute.";

export interface SeanceDeps {
  limiter: RateLimiter;
  cache: TtlCache<SeanceOk>;
  fetchFiles: (target: GithubTarget) => Promise<FetchResult>;
}

export function defaultDeps(): SeanceDeps {
  return {
    limiter: new RateLimiter(readRateConfig()),
    cache: new TtlCache<SeanceOk>(),
    fetchFiles: fetchRepoFiles,
  };
}

/**
 * Order of checks: input, rate limit, cache, GitHub. The limiter runs before any GitHub call.
 * Only successful scans are cached, and the cache stores the finished report, not repo files.
 */
export async function handleSeanceWith(deps: SeanceDeps, url: unknown, client: string): Promise<SeanceResponse> {
  if (typeof url !== "string" || url.length > 300) {
    return { status: 400, body: { error: "Provide a GitHub URL." } };
  }
  const parsed = parseGithubUrl(url);
  if (!parsed.ok) return { status: 400, body: { error: parsed.reason } };
  const target = parsed.target;
  if (!deps.limiter.allow(client)) return { status: 429, body: { error: RATE_LIMIT_MESSAGE } };

  const key = cacheKey(target);
  const hit = deps.cache.get(key);
  if (hit) return { status: 200, body: hit };

  try {
    const { files, skipped } = await deps.fetchFiles(target);
    if (files.length === 0 && skipped.length === 0) {
      return {
        status: 422,
        body: { error: "No Kiro files found (POWER.md, plugin.json, hooks, steering, mcp.json)." },
      };
    }
    const out = scanFetched(files, skipped);
    deps.cache.set(key, out);
    return { status: 200, body: out };
  } catch (e) {
    if (e instanceof SeanceError) return { status: e.status, body: { error: e.message } };
    return { status: 500, body: { error: "Unexpected error." } };
  }
}

let shared: SeanceDeps | undefined;

/** Entry point used by the dev/preview server. `client` comes from clientKey(). */
export function handleSeance(url: unknown, client = "unknown"): Promise<SeanceResponse> {
  shared ??= defaultDeps();
  return handleSeanceWith(shared, url, client);
}
