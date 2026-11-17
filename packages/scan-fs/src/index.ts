/**
 * Safe filesystem access for scanning untrusted trees.
 * - Never follows symlinks (lstat everywhere), so a scanned repo cannot point us at other files.
 * - Bounded file size and file count.
 * - Reports what it skipped so callers can say so.
 */
import { lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";

export interface WalkOptions {
  maxFiles?: number;
  maxFileBytes?: number;
}

export interface WalkResult {
  files: { path: string; content: string }[];
  skipped: { symlinks: number; oversized: number; unreadable: number; truncated: boolean };
}

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", "coverage"]);

export function walkFiles(root: string, options: WalkOptions = {}): WalkResult {
  const maxFiles = options.maxFiles ?? 5000;
  const maxFileBytes = options.maxFileBytes ?? 512 * 1024;
  const result: WalkResult = {
    files: [],
    skipped: { symlinks: 0, oversized: 0, unreadable: 0, truncated: false },
  };

  function addFile(full: string, rel: string, size: number) {
    if (result.files.length >= maxFiles) {
      result.skipped.truncated = true;
      return;
    }
    if (size > maxFileBytes) {
      result.skipped.oversized++;
      return;
    }
    try {
      result.files.push({ path: rel, content: readFileSync(full, "utf8") });
    } catch {
      result.skipped.unreadable++;
    }
  }

  function recurse(dir: string) {
    let entries: string[];
    try {
      entries = readdirSync(dir).sort();
    } catch {
      result.skipped.unreadable++;
      return;
    }
    for (const entry of entries) {
      if (SKIP_DIRS.has(entry)) continue;
      const full = join(dir, entry);
      let st;
      try {
        st = lstatSync(full);
      } catch {
        result.skipped.unreadable++;
        continue;
      }
      if (st.isSymbolicLink()) {
        result.skipped.symlinks++;
      } else if (st.isDirectory()) {
        recurse(full);
      } else if (st.isFile()) {
        addFile(full, relative(root, full).split(sep).join("/"), st.size);
      }
    }
  }

  let rootStat;
  try {
    rootStat = lstatSync(root);
  } catch {
    return result;
  }
  if (rootStat.isSymbolicLink()) {
    result.skipped.symlinks++;
    return result;
  }
  if (rootStat.isFile()) {
    addFile(root, basename(root), rootStat.size);
    return result;
  }
  recurse(root);
  return result;
}

/**
 * Resolve `candidate` (relative paths resolve against `base`) and return its real path only if it
 * lies inside one of `allowedRoots` (also resolved to real paths). Otherwise undefined.
 */
export function resolveWithin(
  candidate: string,
  allowedRoots: readonly string[],
  base: string = process.cwd(),
): string | undefined {
  let real: string;
  try {
    real = realpathSync(resolve(base, candidate));
  } catch {
    return undefined;
  }
  for (const r of allowedRoots) {
    let rootReal: string;
    try {
      rootReal = realpathSync(r);
    } catch {
      continue;
    }
    if (real === rootReal || real.startsWith(rootReal.endsWith(sep) ? rootReal : rootReal + sep)) {
      return real;
    }
  }
  return undefined;
}
