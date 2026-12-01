/**
 * Safe filesystem access for scanning untrusted trees.
 * - Never follows symlinks (lstat everywhere), so a scanned repo cannot point us at other files.
 * - Bounded file size and file count.
 * - Reports what it skipped so callers can say so.
 */
import { lstatSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";

export interface WalkOptions {
  maxFiles?: number;
  maxFileBytes?: number;
}

export interface Unscanned {
  /** Path relative to the scan root, forward slashes. */
  path: string;
  reason: "oversized" | "unreadable";
}

export interface WalkResult {
  files: { path: string; content: string }[];
  /** Files that exist but were not read. Core reports the Kiro ones as INT-001. */
  unscanned: Unscanned[];
  /** "missing" and "symlink" mean nothing was scanned and the caller should treat that as an error. */
  root: "ok" | "missing" | "symlink";
  skipped: {
    symlinks: number;
    oversized: number;
    unreadable: number;
    /** True when the file-count limit stopped the walk early. */
    truncated: boolean;
    /** Names of folders skipped by policy (node_modules, .git, and build output outside Kiro folders). */
    dirs: string[];
  };
}

/** Never read: dependency and VCS folders. */
const SKIP_ALWAYS = new Set(["node_modules", ".git"]);
/** Build output is skipped, except inside a Kiro folder where a file named like this is still config. */
const SKIP_OUTSIDE_KIRO = new Set(["dist", "build", "coverage"]);
const KIRO_DIRS = new Set([".kiro", "steering", "hooks", "skills", "agents", "specs", "powers"]);

export function walkFiles(root: string, options: WalkOptions = {}): WalkResult {
  const maxFiles = options.maxFiles ?? 5000;
  const maxFileBytes = options.maxFileBytes ?? 512 * 1024;
  const result: WalkResult = {
    files: [],
    unscanned: [],
    root: "ok",
    skipped: { symlinks: 0, oversized: 0, unreadable: 0, truncated: false, dirs: [] },
  };
  const skipDir = (name: string) => {
    if (!result.skipped.dirs.includes(name)) result.skipped.dirs.push(name);
  };

  function addFile(full: string, rel: string, size: number) {
    if (result.files.length >= maxFiles) {
      result.skipped.truncated = true;
      return;
    }
    if (size > maxFileBytes) {
      result.skipped.oversized++;
      result.unscanned.push({ path: rel, reason: "oversized" });
      return;
    }
    try {
      result.files.push({ path: rel, content: readFileSync(full, "utf8") });
    } catch {
      result.skipped.unreadable++;
      result.unscanned.push({ path: rel, reason: "unreadable" });
    }
  }

  function recurse(dir: string, insideKiro: boolean) {
    let entries: string[];
    try {
      entries = readdirSync(dir).sort();
    } catch {
      result.skipped.unreadable++;
      const rel = relative(root, dir).split(sep).join("/");
      result.unscanned.push({ path: rel ? rel + "/" : ".", reason: "unreadable" });
      return;
    }
    for (const entry of entries) {
      const full = join(dir, entry);
      let st;
      try {
        st = lstatSync(full);
      } catch {
        result.skipped.unreadable++;
        result.unscanned.push({ path: relative(root, full).split(sep).join("/"), reason: "unreadable" });
        continue;
      }
      if (st.isSymbolicLink()) {
        result.skipped.symlinks++;
        // Not followed, so not scanned. Report it so a symlinked hook or folder cannot read as clean.
        const rel = relative(root, full).split(sep).join("/");
        let isDir = false;
        try {
          isDir = statSync(full).isDirectory();
        } catch {
          // broken link: report it as a file
        }
        if (!isDir || insideKiro || KIRO_DIRS.has(entry)) {
          result.unscanned.push({ path: isDir ? rel + "/" : rel, reason: "unreadable" });
        }
      } else if (st.isDirectory()) {
        if (SKIP_ALWAYS.has(entry) || (SKIP_OUTSIDE_KIRO.has(entry) && !insideKiro)) {
          skipDir(entry);
          continue;
        }
        recurse(full, insideKiro || KIRO_DIRS.has(entry));
      } else if (st.isFile()) {
        addFile(full, relative(root, full).split(sep).join("/"), st.size);
      }
    }
  }

  let rootStat;
  try {
    rootStat = lstatSync(root);
  } catch {
    result.root = "missing";
    return result;
  }
  if (rootStat.isSymbolicLink()) {
    result.skipped.symlinks++;
    result.root = "symlink";
    return result;
  }
  if (rootStat.isFile()) {
    addFile(root, basename(root), rootStat.size);
    return result;
  }
  recurse(root, KIRO_DIRS.has(basename(resolve(root))));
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
