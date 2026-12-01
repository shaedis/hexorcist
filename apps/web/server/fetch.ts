/**
 * Server-side GitHub fetch for Séance. Only talks to api.github.com for the
 * repo the user submitted. Never follows URLs found inside scanned content.
 * Bounded by LIMITS (file count, file size, total time).
 */
import { LIMITS, SLASH_REF_MESSAGE, selectFilesDetailed, type GithubTarget, type Unscanned } from "./github-url.js";

const API = "https://api.github.com";

export class SeanceError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function headers(accept: string): Record<string, string> {
  const h: Record<string, string> = {
    Accept: accept,
    "User-Agent": "hexorcist-seance",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  // Optional token to raise the rate limit; never required, never logged.
  const token = process.env["HEXORCIST_GITHUB_TOKEN"];
  if (token) h["Authorization"] = `Bearer ${token}`;
  return h;
}

async function gh(path: string, accept: string, signal: AbortSignal): Promise<Response> {
  const res = await fetch(`${API}${path}`, { headers: headers(accept), signal });
  if (res.status === 404) throw new SeanceError("Repository or path not found (public repos only).", 404);
  if (res.status === 403 || res.status === 429) {
    throw new SeanceError("GitHub rate limit reached. Try again later.", 429);
  }
  if (!res.ok) throw new SeanceError(`GitHub returned HTTP ${res.status}.`, 502);
  return res;
}

export interface FetchedFile {
  path: string;
  content: string;
}

export interface FetchResult {
  files: FetchedFile[];
  /** Relevant files that were not read: too large, past the file limit, or failed to fetch. */
  skipped: Unscanned[];
}

/** Fetch the Kiro-relevant files of a repo. Paths are relative to the target subpath. */
export async function fetchRepoFiles(target: GithubTarget): Promise<FetchResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LIMITS.timeoutMs);
  try {
    const { owner, repo } = target;
    const ref = encodeURIComponent(target.ref ?? "HEAD");
    const treeRes = await gh(
      `/repos/${owner}/${repo}/git/trees/${ref}?recursive=1`,
      "application/vnd.github+json",
      controller.signal,
    ).catch((e: unknown) => {
      // A missing ref plus a subpath is most likely a branch name containing "/".
      if (e instanceof SeanceError && e.status === 404 && target.ref && target.subpath) {
        throw new SeanceError(SLASH_REF_MESSAGE, 400);
      }
      throw e;
    });
    const tree = (await treeRes.json()) as {
      truncated?: boolean;
      tree?: { path: string; type: string; size?: number }[];
    };
    const { selected: paths, dropped } = selectFilesDetailed(tree.tree ?? [], target.subpath);
    const skipped: Unscanned[] = dropped.map((d) => ({
      path: d.path,
      reason: d.reason === "size" ? "oversized" : "limit",
    }));
    // GitHub cuts very large trees short. Say so instead of scanning a partial list as if complete.
    if (tree.truncated) skipped.push({ path: "(repository tree truncated)", reason: "limit" });
    const prefix = target.subpath ? target.subpath.replace(/\/+$/, "") + "/" : "";

    const files = await Promise.all(
      paths.map(async (p): Promise<FetchedFile | undefined> => {
        const encoded = p.split("/").map(encodeURIComponent).join("/");
        const rel = p.slice(prefix.length);
        let text: string;
        try {
          const res = await gh(
            `/repos/${owner}/${repo}/contents/${encoded}?ref=${ref}`,
            "application/vnd.github.raw+json",
            controller.signal,
          );
          text = await res.text();
        } catch (e) {
          // A rate limit or timeout ends the whole request; any other single-file failure is reported.
          if (e instanceof SeanceError && e.status !== 429) {
            skipped.push({ path: rel, reason: "unreadable" });
            return undefined;
          }
          throw e;
        }
        if (Buffer.byteLength(text, "utf8") > LIMITS.maxFileBytes) {
          skipped.push({ path: rel, reason: "oversized" });
          return undefined;
        }
        return { path: p.slice(prefix.length), content: text };
      }),
    );
    return { files: files.filter((f): f is FetchedFile => f !== undefined), skipped };
  } catch (e) {
    if (e instanceof SeanceError) throw e;
    if ((e as Error).name === "AbortError") throw new SeanceError("Fetching from GitHub timed out.", 504);
    throw new SeanceError("Could not reach GitHub.", 502);
  } finally {
    clearTimeout(timer);
  }
}
