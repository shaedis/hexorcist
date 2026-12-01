/**
 * Pure helpers for Séance: parse a public GitHub URL and decide which repo files
 * are worth fetching. No I/O here, so it is unit-testable.
 */

export interface GithubTarget {
  owner: string;
  repo: string;
  /** Branch/tag/sha; undefined means the default branch (HEAD). */
  ref?: string;
  /** Sub-directory within the repo ("" = repo root). */
  subpath: string;
}

const NAME_RE = /^[A-Za-z0-9_.-]{1,100}$/;

export const SLASH_REF_MESSAGE =
  "Branch names with '/' are not supported. Use a tag, a commit SHA, or the default branch.";

export type ParseResult = { ok: true; target: GithubTarget } | { ok: false; reason: string };

const BAD_URL = "Use a public GitHub URL like https://github.com/owner/repo";

/**
 * Parse https://github.com/owner/repo[/tree/ref[/sub/path]].
 *
 * A URL cannot tell `/tree/feature/x` (branch "feature/x") from `/tree/main/x` (branch "main",
 * folder "x"), so only the first segment is ever used as the ref. A ref written with an encoded
 * slash is rejected here. The ambiguous case is caught when GitHub says the ref does not exist
 * (see fetchRepoFiles), without any extra API call.
 */
export function parseGithubUrl(input: string): ParseResult {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return { ok: false, reason: BAD_URL };
  }
  if (url.protocol !== "https:" || url.hostname !== "github.com") return { ok: false, reason: BAD_URL };
  const parts = url.pathname.split("/").filter(Boolean);
  const owner = parts[0];
  const repoRaw = parts[1];
  if (!owner || !repoRaw) return { ok: false, reason: BAD_URL };
  const repo = repoRaw.replace(/\.git$/, "");
  if (!NAME_RE.test(owner) || !NAME_RE.test(repo)) return { ok: false, reason: BAD_URL };
  if (parts.length === 2) return { ok: true, target: { owner, repo, subpath: "" } };
  if (parts[2] !== "tree" || !parts[3]) return { ok: false, reason: BAD_URL };
  let ref: string;
  try {
    ref = decodeURIComponent(parts[3]);
  } catch {
    return { ok: false, reason: BAD_URL };
  }
  if (ref.includes("/")) return { ok: false, reason: SLASH_REF_MESSAGE };
  const subpath = parts.slice(4).join("/");
  if (subpath.split("/").some((s) => s === "..")) return { ok: false, reason: BAD_URL };
  return { ok: true, target: { owner, repo, ref, subpath } };
}

/** Limits that bound how much we fetch from GitHub. */
export const LIMITS = {
  maxFiles: 60,
  maxFileBytes: 256 * 1024,
  timeoutMs: 15_000,
} as const;

/** Is this repo path a file Hexorcist knows how to scan? */
export function isRelevantPath(path: string): boolean {
  const q = "/" + path;
  const name = path.slice(path.lastIndexOf("/") + 1);
  if (path.split("/").includes("node_modules")) return false;
  if (name === "POWER.md" || name === "plugin.json" || name === "mcp.json" || name === "AGENTS.md") {
    return true;
  }
  if (name === "SKILL.md") return true;
  if (name.endsWith(".kiro.hook")) return true;
  if (q.includes("/.kiro/agents/") && name.endsWith(".json")) return true;
  if (q.includes("/hooks/") && name.endsWith(".json")) return true;
  if (q.includes("/steering/") && name.endsWith(".md")) return true;
  if (q.includes("/.kiro/specs/") && name.endsWith(".md")) return true;
  return false;
}

export type Unscanned = { path: string; reason: "oversized" | "unreadable" | "limit" };

/**
 * Filter a tree listing to relevant files under `subpath`. Relevant files that were
 * dropped (too large, or past maxFiles) are returned in `unscanned` so the report can
 * say it is incomplete instead of silently looking clean.
 */
export function selectFilesDetailed(
  tree: { path: string; type: string; size?: number }[],
  subpath: string,
): { paths: string[]; unscanned: Unscanned[] } {
  const prefix = subpath ? subpath.replace(/\/+$/, "") + "/" : "";
  const relevant = tree
    .filter((e) => e.type === "blob")
    .filter((e) => e.path.startsWith(prefix))
    .filter((e) => isRelevantPath(e.path.slice(prefix.length)));
  const unscanned: Unscanned[] = [];
  const fits: string[] = [];
  for (const e of relevant) {
    if ((e.size ?? 0) > LIMITS.maxFileBytes) {
      unscanned.push({ path: e.path.slice(prefix.length), reason: "oversized" });
    } else fits.push(e.path);
  }
  for (const p of fits.slice(LIMITS.maxFiles)) {
    unscanned.push({ path: p.slice(prefix.length), reason: "limit" });
  }
  return { paths: fits.slice(0, LIMITS.maxFiles), unscanned };
}

/** Paths only; see selectFilesDetailed for what was dropped. */
export function selectFiles(
  tree: { path: string; type: string; size?: number }[],
  subpath: string,
): string[] {
  return selectFilesDetailed(tree, subpath).paths;
}
