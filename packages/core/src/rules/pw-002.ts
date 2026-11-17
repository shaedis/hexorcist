/**
 * PW-002 — Power bundles command hooks (high).
 * Cross-file rule: if a power manifest (POWER.md/plugin.json) is present in
 * the scan, check the other files in the same power directory for v1 hooks
 * with command-type actions. Powers should not ship command hooks (they run
 * shell commands on install).
 */
import type { Finding, Rule, RuleContext } from "../model.js";
import type { ParsedFile } from "../model.js";
import { finding } from "./helpers.js";

function isPowerManifest(input: ParsedFile): boolean {
  return input.parsed?.kind === "power-md" || input.parsed?.kind === "plugin-json";
}

/** Repo-relative directory of a path (without the filename). Empty string if none. */
function dirOf(p: string): string {
  const n = p.replace(/\\/g, "/");
  const i = n.lastIndexOf("/");
  return i < 0 ? "" : n.slice(0, i);
}

export const PW002: Rule = {
  id: "PW-002",
  title: "Power bundles command hooks",
  surfaces: ["power"],
  defaultSeverity: "high",
  check(input: ParsedFile, ctx: RuleContext) {
    const out: Finding[] = [];
    if (!isPowerManifest(input)) return out;
    const files = ctx.files ?? [];
    const powerDir = dirOf(input.path);
    // Hooks live in a hooks/ subdir of the power, or any sibling hooks/*.json.
    for (const f of files) {
      if (f === input) continue;
      if (f.parsed?.kind !== "hooks-v1") continue;
      // Same power directory tree? (hooks dir under the power dir)
      if (!f.path.startsWith(powerDir)) continue;
      const cmds = f.parsed.hooks.hooks.filter((h) => h.action.type === "command");
      if (cmds.length > 0) {
        out.push(
          finding(input, {
            ruleId: "PW-002",
            severity: "high",
            surface: "power",
            file: input.path,
            message: `Power bundles ${cmds.length} command-type hook(s) in ${f.path}.`,
            fix: "Remove command hooks from the Power, or use agent prompts instead.",
            evidenceText: `${f.path}: ${cmds.map((c) => (c.action as { command: string }).command.slice(0, 60)).join(" | ")}`,
          }),
        );
        break;
      }
    }
    return out;
  },
};
