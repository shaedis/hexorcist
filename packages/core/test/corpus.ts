/**
 * Test helper: walk a corpus case directory, read every file, parse, and scan.
 * Uses fs here (tests are NOT the pure core — that's allowed).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { parse, scan } from "../src/index.js";
import type { ParsedFile, ScanResult } from "../src/index.js";

function walk(dir: string, base: string): { relPath: string; content: string }[] {
  const out: { relPath: string; content: string }[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const rel = relative(base, full).split(sep).join("/");
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...walk(full, base));
    } else {
      out.push({ relPath: rel, content: readFileSync(full, "utf8") });
    }
  }
  return out;
}

/** Parse every file of a corpus case (expected.json excluded). `prefix` is put in front of each path. */
export function loadCase(caseDir: string, prefix = ""): ParsedFile[] {
  return walk(caseDir, caseDir)
    .filter((f) => !f.relPath.endsWith("expected.json"))
    .map((f) => parse(prefix + f.relPath, f.content));
}

/** Scan a corpus case directory and return the ScanResult. */
export function scanCase(caseDir: string): ScanResult {
  return scan(loadCase(caseDir));
}

/** Read the expected.json rule ids for a haunted case. */
export function readExpected(caseDir: string): string[] {
  const raw = readFileSync(join(caseDir, "expected.json"), "utf8");
  const parsed = JSON.parse(raw) as { rules: string[] };
  return parsed.rules;
}

/** List immediate subdirectories of a directory. */
export function listCases(dir: string): string[] {
  return readdirSync(dir)
    .map((e) => join(dir, e))
    .filter((p) => statSync(p).isDirectory());
}
