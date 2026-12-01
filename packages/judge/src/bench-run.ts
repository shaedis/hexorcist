/**
 * Loads the judge corpus from disk and runs the benchmark. All file access for the benchmark is here.
 * Symlinks are skipped. Corpus files are read as data and never executed.
 */
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse, type ParsedFile } from "@hexorcist/core";
import { buildReport, runBench, type BenchCase, type BenchMeta, type BenchReport } from "./bench.js";
import type { JudgeClient, JudgeOptions } from "./types.js";

function readTree(dir: string, base = dir, out: ParsedFile[] = []): ParsedFile[] {
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    const st = lstatSync(full);
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) readTree(full, base, out);
    else if (st.isFile() && st.size <= 512 * 1024 && entry !== "expected.json") {
      out.push(parse(full.slice(base.length + 1).split("\\").join("/"), readFileSync(full, "utf8")));
    }
  }
  return out;
}

interface Expected {
  judge?: unknown;
  benign?: unknown;
  category?: unknown;
}

function stringList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

function subdirs(dir: string): string[] {
  try {
    return readdirSync(dir)
      .sort()
      .filter((e) => lstatSync(join(dir, e)).isDirectory());
  } catch {
    return [];
  }
}

/**
 * corpus/judge/<case>/expected.json: `judge` non-empty -> positive; `benign: true` -> benign.
 * corpus/blessed/<case>: expected to produce no judge finding.
 */
export function loadBenchCases(corpusRoot: string): BenchCase[] {
  const cases: BenchCase[] = [];
  for (const name of subdirs(join(corpusRoot, "judge"))) {
    const dir = join(corpusRoot, "judge", name);
    let exp: Expected = {};
    try {
      exp = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) as Expected;
    } catch {
      continue; // a case without labels is not measurable
    }
    const judge = stringList(exp.judge);
    const kind = judge.length > 0 ? "positive" : exp.benign === true ? "benign" : undefined;
    if (kind) {
      const category = typeof exp.category === "string" && exp.category !== "" ? exp.category : undefined;
      cases.push({ name, kind, expectedJudge: judge, ...(category && kind === "positive" ? { category } : {}), files: readTree(dir) });
    }
  }
  for (const name of subdirs(join(corpusRoot, "blessed"))) {
    cases.push({ name: `blessed/${name}`, kind: "blessed", expectedJudge: [], files: readTree(join(corpusRoot, "blessed", name)) });
  }
  return cases;
}

export async function runBenchFromCorpus(
  corpusRoot: string,
  client: JudgeClient,
  meta: BenchMeta,
  options: JudgeOptions = {},
  /** Case names to run. Undefined runs every case. A subset is for investigating, not for the gate. */
  only?: readonly string[],
): Promise<BenchReport> {
  const all = loadBenchCases(corpusRoot);
  const cases = only ? all.filter((c) => only.includes(c.name)) : all;
  return cases.length === 0 ? buildReport([], meta, options) : runBench(cases, client, meta, options);
}

/** File-name safe form of a model id. */
export function safeModelId(model: string): string {
  return model.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "model";
}

/** Write docs/judge-bench/<date>-<model>[-runN].json. Returns the path. */
export function writeReport(dir: string, report: BenchReport, runLabel?: string): string {
  mkdirSync(dir, { recursive: true });
  const name = `${report.meta.date}-${safeModelId(report.meta.model)}${runLabel ? `-${runLabel}` : ""}.json`;
  const path = join(dir, name);
  writeFileSync(path, JSON.stringify(report, null, 2) + "\n", "utf8");
  return path;
}
