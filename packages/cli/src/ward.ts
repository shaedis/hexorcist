/**
 * `hexorcist ward install|check`. All filesystem access for Ward lives here (the ward package is pure).
 * Install is opt-in: dry-run by default, writes only with --apply (AGENTS.md section 3, rule 6).
 */
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  checkInstalled,
  guardScriptPath,
  planInstall,
  WARD_HOOK_FILE,
} from "@hexorcist/ward";

function readIfExists(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
}

function isSymlink(path: string): boolean {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

export interface WardCommandResult {
  code: number;
  output: string;
}

export function wardInstall(dir: string, apply: boolean): WardCommandResult {
  const root = resolve(dir);
  const target = join(root, WARD_HOOK_FILE);
  const plan = planInstall(readIfExists(target), guardScriptPath);
  const lines: string[] = [];

  if (plan.status === "unchanged") {
    return { code: 0, output: `Ward is already installed and up to date (${WARD_HOOK_FILE}).` };
  }
  lines.push(`Ward install plan for ${root}`);
  lines.push(`  ${plan.status === "create" ? "create" : "update"}: ${WARD_HOOK_FILE}`);
  lines.push("");
  lines.push(plan.diff);
  lines.push("");

  if (!apply) {
    lines.push("Dry run: nothing was written. Re-run with --apply to install.");
    return { code: 0, output: lines.join("\n") };
  }
  if (isSymlink(target) || isSymlink(dirname(target))) {
    lines.push("Refusing to write: the target or its folder is a symlink.");
    return { code: 1, output: lines.join("\n") };
  }
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, plan.content, "utf8");
  lines.push(`Installed ${WARD_HOOK_FILE}. Run "hexorcist ward check" to verify.`);
  return { code: 0, output: lines.join("\n") };
}

export function wardCheck(dir: string): WardCommandResult {
  const root = resolve(dir);
  const result = checkInstalled(
    readIfExists(join(root, WARD_HOOK_FILE)),
    guardScriptPath,
    existsSync(guardScriptPath),
  );
  if (result.ok) return { code: 0, output: `Ward is installed and healthy in ${root}.` };
  return {
    code: 1,
    output: ["Ward is not healthy:", ...result.problems.map((p) => `  - ${p}`)].join("\n"),
  };
}
