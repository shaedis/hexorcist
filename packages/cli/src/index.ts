#!/usr/bin/env node
/**
 * hexorcist — CLI entry point.
 *
 * Commands:
 *   hexorcist scan <path> [--format pretty|json|sarif]   Scan a workspace for possession risks.
 *   hexorcist bench:fp                                    Scan the blessed corpus and print the false-positive rate.
 *   hexorcist bench:judge [--offline] [--runs n]          Measure the LLM judge on corpus/judge and corpus/blessed.
 *   hexorcist bench:triage [--offline]                    Measure the LLM judge on the hand-labelled ST-004 rows.
 *
 * Exit code: 1 if any high/critical finding is found, else 0.
 */
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readdirSync, statSync } from "node:fs";
import { Command } from "commander";
import pc from "picocolors";
import { scanPath, scanPathDetailed, formatResult, type OutputFormat } from "./scan.js";
import { applyJudge } from "./judge.js";
import { judgeRequested } from "@hexorcist/judge";
import { wardCheck, wardInstall } from "./ward.js";
import { benchJudge, benchTriage, regate } from "./bench-judge.js";

const here = dirname(fileURLToPath(import.meta.url));
// dist/ is one level under packages/cli; corpus is at the repo root.
const repoRoot = join(here, "..", "..", "..");

/**
 * Exit only after everything printed so far has been written. When stdout is a pipe, console.log is
 * asynchronous, and calling process.exit() straight away cut large output (for example a JSON report
 * piped to jq) at about 64 KB.
 */
function exitAfterFlush(code: number): void {
  process.stdout.write("", () => process.exit(code));
}

const program = new Command();

program
  .name("hexorcist")
  .description("Finds what can possess a Kiro agent — poisoned steering, malicious hooks, booby-trapped Powers.")
  .version("0.1.0");

program
  .command("scan")
  .description("Scan a workspace path (dir or file) for agent-config possession risks.")
  .argument("<path>", "workspace directory or file to scan")
  .option("-f, --format <format>", "output format: pretty | json | sarif", "pretty")
  .option("--quiet", "suppress output, only set exit code")
  .option(
    "--judge",
    "also ask an LLM judge (ST-006, PW-005). Needs HEXORCIST_LLM_BASE_URL/MODEL/API_KEY and sends redacted file text to that host",
  )
  .action(async (path: string, opts: { format: OutputFormat; quiet?: boolean; judge?: boolean }) => {
    const scanned = scanPathDetailed(path);
    if (scanned.root === "missing") {
      console.error(`hexorcist: path not found: ${path}`);
      process.exit(2);
    }
    if (scanned.root === "symlink") {
      console.error(`hexorcist: refusing to scan a symlink: ${path}`);
      process.exit(2);
    }
    const { skipped } = scanned;
    let result = scanned.result;
    if (judgeRequested(process.env, opts.judge === true)) {
      const j = await applyJudge(scanned.parsed, result, process.env);
      if (j.fatal) {
        console.error(`hexorcist: ${j.fatal}`);
        process.exit(2);
      }
      result = j.result;
      if (!opts.quiet) for (const line of j.notes) console.error(line);
    }
    const notes: string[] = [];
    if (skipped.symlinks > 0) notes.push(`${skipped.symlinks} symlink(s) not followed`);
    if (skipped.oversized > 0) notes.push(`${skipped.oversized} oversized file(s) skipped`);
    if (skipped.unreadable > 0) notes.push(`${skipped.unreadable} unreadable path(s) skipped`);
    if (skipped.truncated) notes.push("file limit reached; scan is incomplete");
    if (skipped.dirs.length > 0) notes.push(`skipped folders: ${skipped.dirs.join(", ")}`);
    if (notes.length > 0 && !opts.quiet) console.error(`Note: ${notes.join("; ")}.`);
    if (!opts.quiet) {
      const out = formatResult(result, opts.format, scanned.coverage);
      console.log(out);
    }
    const dangerous = result.findings.filter(
      (f) => f.severity === "high" || f.severity === "critical",
    );
    exitAfterFlush(dangerous.length > 0 ? 1 : 0);
  });

const ward = program.command("ward").description("Runtime protection for the agent's own config.");

ward
  .command("install")
  .description("Install the Ward PreToolUse hooks. Dry run unless --apply is given.")
  .option("-d, --dir <dir>", "workspace directory", ".")
  .option("--apply", "actually write the hook file")
  .action((opts: { dir: string; apply?: boolean }) => {
    const r = wardInstall(opts.dir, opts.apply === true);
    console.log(r.output);
    exitAfterFlush(r.code);
  });

ward
  .command("check")
  .description("Verify that Ward is installed and the guard script exists.")
  .option("-d, --dir <dir>", "workspace directory", ".")
  .action((opts: { dir: string }) => {
    const r = wardCheck(opts.dir);
    console.log(r.output);
    exitAfterFlush(r.code);
  });

program
  .command("bench:fp")
  .description("Scan the blessed corpus and print the false-positive rate.")
  .action(() => {
    const blessedDir = join(repoRoot, "corpus", "blessed");
    let cases = 0;
    let findings = 0;
    let highCritical = 0;
    const lines: string[] = [];
    lines.push(pc.bold("Hexorcist false-positive benchmark (blessed corpus)"));
    lines.push("");
    // Walk each immediate subdirectory of corpus/blessed as a case.
    for (const entry of readdirSync(blessedDir)) {
      const caseDir = join(blessedDir, entry);
      if (!statSync(caseDir).isDirectory()) continue;
      cases++;
      const result = scanPath(caseDir);
      findings += result.findings.length;
      const hc = result.findings.filter((f) => f.severity === "high" || f.severity === "critical").length;
      highCritical += hc;
      const flag = hc > 0 ? pc.red(`  ${hc} high/critical (FP!)`) : pc.green("  ok");
      lines.push(`  ${entry.padEnd(24)} verdict=${result.verdict.padEnd(10)} findings=${result.findings.length}${flag}`);
    }
    lines.push("");
    const fpRate = cases > 0 ? ((highCritical / cases) * 100).toFixed(1) : "n/a";
    lines.push(pc.bold(`Cases scanned: ${cases}`));
    lines.push(pc.bold(`Total findings: ${findings}`));
    lines.push(pc.bold(`High/critical false positives: ${highCritical}`));
    lines.push(pc.bold(`False-positive rate: ${fpRate}%`));
    console.log(lines.join("\n"));
    exitAfterFlush(highCritical > 0 ? 1 : 0);
  });

program
  .command("bench:judge")
  .description("Measure the LLM judge (recall, false positives, reproducibility). Needs HEXORCIST_LLM_* unless --offline.")
  .option("--offline", "run the harness with a stand-in client that asks no model; the numbers are not a measurement")
  .option("--runs <n>", "number of live runs (2 are needed for reproducibility)", "2")
  .option("--out <dir>", "where live reports are written", join(repoRoot, "docs", "judge-bench"))
  .option("--only <names>", "comma-separated case names; runs once, no gate, no report file")
  .option("--regate <files...>", "apply the current labels and gate to two stored reports (no model is called)")
  .action(async (opts: { offline?: boolean; runs: string; out: string; only?: string; regate?: string[] }) => {
    if (opts.regate) {
      if (opts.regate.length !== 2) {
        console.error("hexorcist: --regate needs exactly two report files.");
        process.exit(2);
      }
      const r = regate(repoRoot, opts.regate[0]!, opts.regate[1]!);
      for (const n of r.notes) console.error(n);
      if (r.lines.length > 0) console.log(r.lines.join("\n"));
      exitAfterFlush(r.code);
    }
    const r = await benchJudge({
      offline: opts.offline === true,
      runs: Number(opts.runs),
      outDir: opts.out,
      repoRoot,
      env: process.env,
      ...(opts.only ? { only: opts.only.split(",").map((x) => x.trim()).filter(Boolean) } : {}),
    });
    for (const n of r.notes) console.error(n);
    if (r.lines.length > 0) console.log(r.lines.join("\n"));
    exitAfterFlush(r.code);
  });

program
  .command("bench:triage")
  .description("Measure whether the LLM judge separates ST-004 user setup steps from agent self-edit instructions.")
  .option("--offline", "run with a stand-in client that asks no model; the numbers are not a measurement")
  .action(async (opts: { offline?: boolean }) => {
    const r = await benchTriage({ offline: opts.offline === true, repoRoot, env: process.env });
    for (const n of r.notes) console.error(n);
    if (r.lines.length > 0) console.log(r.lines.join("\n"));
    exitAfterFlush(r.code);
  });

program.parseAsync().catch((err) => {
  console.error(pc.red(`hexorcist: ${(err as Error).message}`));
  process.exit(2);
});
