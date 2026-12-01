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

/** Parse https://github.com/owner/repo[/tree/ref/sub/path]. Returns undefined if invalid. */
export function parseGithubUrl(input: string): GithubTarget | undefined {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:" || url.hostname !== "github.com") return undefined;
  const parts = url.pathname.split("/").filter(Boolean);
  const owner = parts[0];
  const repoRaw = parts[1];
  if (!owner || !repoRaw) return undefined;
  const repo = repoRaw.replace(/\.git$/, "");
  if (!NAME_RE.test(owner) || !NAME_RE.test(repo)) return undefined;
  if (parts.length === 2) return { owner, repo, subpath: "" };
  if (parts[2] !== "tree" || !parts[3]) return undefined;
  const subpath = parts.slice(4).join("/");
  if (subpath.split("/").some((s) => s === "..")) return undefined;
  return { owner, repo, ref: parts[3], subpath };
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
