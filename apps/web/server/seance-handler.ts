/**
 * Séance handler: GitHub URL in, JsonReport out. Framework-agnostic so it can run
 * under the Vite dev middleware now and in a Lambda later.
 */
import { allRules, isRelevantUnscanned, parse, scan, toJsonReport, type Coverage, type JsonReport } from "@hexorcist/core";
import { fetchRepoFiles, SeanceError, type FetchedFile } from "./fetch.js";
import type { Unscanned } from "./github-url.js";
import { parseGithubUrl } from "./github-url.js";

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

export async function handleSeance(url: unknown): Promise<SeanceResponse> {
  if (typeof url !== "string" || url.length > 300) {
    return { status: 400, body: { error: "Provide a GitHub URL." } };
  }
  const target = parseGithubUrl(url);
  if (!target) {
    return {
      status: 400,
      body: { error: "Use a public GitHub URL like https://github.com/owner/repo" },
    };
  }
  try {
    const { files, unscanned } = await fetchRepoFiles(target);
    if (files.length === 0) {
      return {
        status: 422,
        body: { error: "No Kiro files found (POWER.md, plugin.json, hooks, steering, mcp.json)." },
      };
    }
    return { status: 200, body: scanFetched(files, unscanned) };
  } catch (e) {
    if (e instanceof SeanceError) return { status: e.status, body: { error: e.message } };
    return { status: 500, body: { error: "Unexpected error." } };
  }
}
