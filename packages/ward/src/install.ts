/**
 * Ward install planning. Pure: callers (the CLI) do the file reads and writes.
 * Only ever targets one dedicated file so the user's own hooks are never edited.
 */

export const WARD_HOOK_FILE = ".kiro/hooks/hexorcist-ward.json";

/** Tool selectors per https://kiro.dev/docs/hooks/types/ (categories and @mcp). */
const SELECTORS = [
  { name: "hexorcist-ward-write", matcher: "write" },
  { name: "hexorcist-ward-shell", matcher: "shell" },
  { name: "hexorcist-ward-mcp", matcher: "@mcp" },
] as const;

export function guardCommand(guardScript: string): string {
  if (/["\r\n]/.test(guardScript)) throw new Error("Guard script path contains unsupported characters.");
  return `node "${guardScript}"`;
}

export function wardHookConfig(guardScript: string): object {
  const command = guardCommand(guardScript);
  return {
    version: "v1",
    hooks: SELECTORS.map((s) => ({
      name: s.name,
      trigger: "PreToolUse",
      matcher: s.matcher,
      action: { type: "command", command },
    })),
  };
}

export interface InstallPlan {
  status: "create" | "update" | "unchanged";
  content: string;
  /** Human-readable diff. */
  diff: string;
}

function lineDiff(before: string | undefined, after: string): string {
  const a = before === undefined ? [] : before.split("\n");
  const b = after.split("\n");
  if (before === undefined) return b.map((l) => `+ ${l}`).join("\n");
  return [...a.map((l) => `- ${l}`), ...b.map((l) => `+ ${l}`)].join("\n");
}

export function planInstall(existing: string | undefined, guardScript: string): InstallPlan {
  const content = JSON.stringify(wardHookConfig(guardScript), null, 2) + "\n";
  if (existing === content) return { status: "unchanged", content, diff: "" };
  return {
    status: existing === undefined ? "create" : "update",
    content,
    diff: lineDiff(existing, content),
  };
}

export interface CheckResult {
  ok: boolean;
  problems: string[];
}

/** Verify an installed hook file. `guardExists` is supplied by the caller (it touches the fs). */
export function checkInstalled(
  content: string | undefined,
  guardScript: string,
  guardExists: boolean,
): CheckResult {
  const problems: string[] = [];
  if (content === undefined) return { ok: false, problems: [`${WARD_HOOK_FILE} is missing.`] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return { ok: false, problems: [`${WARD_HOOK_FILE} is not valid JSON.`] };
  }
  const hooks = (parsed as { hooks?: { name?: string; trigger?: string; matcher?: string; action?: { command?: string } }[] })
    .hooks;
  if (!Array.isArray(hooks)) return { ok: false, problems: ["The hook file has no hooks array."] };
  const expected = guardCommand(guardScript);
  for (const s of SELECTORS) {
    const h = hooks.find((x) => x.name === s.name);
    if (!h) problems.push(`Missing hook ${s.name}.`);
    else {
      if (h.trigger !== "PreToolUse") problems.push(`${s.name} is not a PreToolUse hook.`);
      if (h.matcher !== s.matcher) problems.push(`${s.name} has an unexpected matcher.`);
      if (h.action?.command !== expected) problems.push(`${s.name} does not run the current guard script.`);
    }
  }
  if (!guardExists) problems.push("The guard script does not exist; run pnpm build.");
  return { ok: problems.length === 0, problems };
}
