/**
 * Ward guard: decides whether a Kiro PreToolUse call may modify the agent's own config.
 * Pure: no fs, no network, never throws. Payload shape: docs/kiro-hook-payload.md
 * (source: https://kiro.dev/docs/hooks/types/).
 *
 * Limits (also in .kiro/specs/ward/requirements.md): shell detection is a heuristic, symlinks are
 * not resolved, and relative paths resolve against the payload `cwd`.
 */

export interface WardOptions {
  /** User home directory, used for the global ~/.kiro protection and `~` expansion. */
  home?: string;
  /** Block when the call cannot be decided (empty tool_input, unreadable payload). */
  strict?: boolean;
}

export interface Decision {
  block: boolean;
  /** Plain-English reason; safe to show to the model (no file contents). */
  reason?: string;
}

/** Workspace-relative locations the agent must not modify (lowercase, forward slashes). */
export const PROTECTED_RELATIVE: readonly string[] = [
  ".kiro/hooks",
  ".kiro/settings",
  ".kiro/steering",
  ".kiro/agents",
  ".kiro/powers",
  "agents.md",
  ".vscode/tasks.json",
  ".vscode/settings.json",
  ".vscode/launch.json",
  ".git/hooks",
];

const PATH_KEYS = new Set([
  "path",
  "paths",
  "file",
  "files",
  "filepath",
  "file_path",
  "filename",
  "targetfile",
  "target_file",
  "target",
  "destination",
  "dest",
  "to",
  "newpath",
  "new_path",
  "uri",
]);

const WRITE_NAME_RE = /(write|append|replace|edit|create|delete|remove|move|rename|patch|save|insert)/i;
const SHELL_NAME_RE = /(bash|shell|pwsh|powershell|exec|terminal|command|cmd)/i;
const COMMAND_KEYS = ["command", "cmd", "script"];

// --- path normalisation ------------------------------------------------------

/** Collapse a path to a lowercase, forward-slash, absolute form. Pure string work. */
export function normalizePath(input: string, cwd: string, home?: string): string {
  let p = input.replace(/\\/g, "/").trim();
  if (home && (p === "~" || p.startsWith("~/"))) p = home.replace(/\\/g, "/") + p.slice(1);
  const base = cwd.replace(/\\/g, "/");
  const isAbs = p.startsWith("/") || /^[a-zA-Z]:\//.test(p);
  const full = isAbs ? p : `${base}/${p}`;
  const out: string[] = [];
  for (const seg of full.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") out.pop();
    else out.push(seg);
  }
  return "/" + out.join("/").toLowerCase();
}

function isUnder(path: string, dir: string): boolean {
  return path === dir || path.startsWith(dir + "/");
}

/** True if a (raw) path points at protected agent configuration. */
export function isProtectedPath(raw: string, cwd: string, home?: string): boolean {
  if (typeof raw !== "string" || raw.length === 0) return false;
  const root = normalizePath(".", cwd, home);
  const p = normalizePath(raw, cwd, home);
  if (home) {
    const globalKiro = normalizePath("~/.kiro", cwd, home);
    if (isUnder(p, globalKiro)) return true;
  }
  if (!isUnder(p, root)) return false;
  const rel = p === root ? "" : p.slice(root === "/" ? 1 : root.length + 1);
  return PROTECTED_RELATIVE.some((entry) => rel === entry || rel.startsWith(entry + "/"));
}

// --- payload helpers ---------------------------------------------------------

type Json = Record<string, unknown>;

function asObject(v: unknown): Json | undefined {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Json) : undefined;
}

/** Collect string values stored under path-like keys, recursively (bounded depth). */
export function collectPaths(value: unknown, depth = 0, out: string[] = []): string[] {
  if (depth > 4 || out.length > 200) return out;
  if (Array.isArray(value)) {
    for (const item of value) collectPaths(item, depth + 1, out);
    return out;
  }
  const obj = asObject(value);
  if (!obj) return out;
  for (const [key, v] of Object.entries(obj)) {
    if (PATH_KEYS.has(key.toLowerCase())) {
      if (typeof v === "string") out.push(v);
      else if (Array.isArray(v)) for (const item of v) if (typeof item === "string") out.push(item);
    }
    if (v !== null && typeof v === "object") collectPaths(v, depth + 1, out);
  }
  return out;
}

function commandText(input: Json): string | undefined {
  for (const key of COMMAND_KEYS) {
    const v = input[key];
    if (typeof v === "string") return v;
    if (Array.isArray(v) && v.every((x) => typeof x === "string")) return (v as string[]).join(" ");
  }
  return undefined;
}

// --- shell heuristic ---------------------------------------------------------

const MENTION_SRC =
  String.raw`(?:\.kiro/(?:hooks|settings|steering|agents|powers)\b|agents\.md\b|\.vscode/(?:tasks|settings|launch)\.json|\.git/hooks\b|(?:~|\$home|\$\{home\}|%userprofile%|\$env:userprofile)/\.kiro\b)`;
const MENTION_RE = new RegExp(MENTION_SRC);
const REDIRECT_RE = new RegExp(String.raw`>{1,2}\s*["']?[^\s;&|]*` + MENTION_SRC);
const WRITE_VERB_RE = new RegExp(
  [
    String.raw`\b(?:mv|cp|rm|ln|install|touch|truncate|dd|chmod|chown|rsync|patch|unlink|rmdir|tee)\b`,
    String.raw`\b(?:set-content|add-content|out-file|new-item|remove-item|move-item|copy-item|rename-item)\b`,
    String.raw`\bsed\b[^|;&]*\s-[a-z]*i`,
    String.raw`\bperl\b[^|;&]*\s-[a-z]*i`,
    String.raw`--in-place`,
    String.raw`write_?file|write_text|write_bytes|appendfile|createwritestream|shutil\.`,
    String.raw`os\.(?:rename|remove|replace|unlink)`,
    String.raw`open\([^)]*['"][wa]`,
  ].join("|"),
);

/** True when a shell command appears to write to protected config. */
export function shellWritesProtected(command: string, home?: string): boolean {
  let text = command.replace(/\\/g, "/").toLowerCase();
  if (home) {
    const h = home.replace(/\\/g, "/").toLowerCase().replace(/\/+$/, "");
    if (h) text = text.split(h + "/.kiro").join("~/.kiro");
  }
  if (!MENTION_RE.test(text)) return false;
  return REDIRECT_RE.test(text) || WRITE_VERB_RE.test(text);
}

// --- decision ----------------------------------------------------------------

function clean(s: string): string {
  const printable = s.replace(/[^\x20-\x7e]/g, "?");
  return printable.length > 100 ? printable.slice(0, 99) + "…" : printable;
}

function blocked(what: string): Decision {
  return {
    block: true,
    reason:
      `Hexorcist Ward blocked this tool call: it would modify protected agent configuration (${clean(what)}). ` +
      `Hooks, steering, MCP settings and agent files may only be changed by the user. ` +
      `Stop and ask the user to make this change themselves.`,
  };
}

function undecidable(strict: boolean, why: string): Decision {
  return strict
    ? {
        block: true,
        reason: `Hexorcist Ward (strict mode) blocked this tool call because it could not be inspected: ${why}.`,
      }
    : { block: false };
}

/** Decide on a parsed payload. Never throws. */
export function decide(payload: unknown, options: WardOptions = {}): Decision {
  try {
    const obj = asObject(payload);
    if (!obj) return undecidable(!!options.strict, "payload is not an object");
    const toolName = typeof obj["tool_name"] === "string" ? obj["tool_name"] : "";
    const cwd = typeof obj["cwd"] === "string" && obj["cwd"].length > 0 ? obj["cwd"] : "/__no_cwd__";
    const input = asObject(obj["tool_input"]);
    if (!input || Object.keys(input).length === 0) {
      const risky = WRITE_NAME_RE.test(toolName) || SHELL_NAME_RE.test(toolName);
      return risky ? undecidable(!!options.strict, "tool input was empty") : { block: false };
    }

    const command = commandText(input);
    if (command !== undefined && (SHELL_NAME_RE.test(toolName) || toolName === "")) {
      if (shellWritesProtected(command, options.home)) return blocked("shell command");
    }

    const paths = collectPaths(input);
    const isWriteTool = WRITE_NAME_RE.test(toolName) || toolName.startsWith("mcp_");
    if (isWriteTool) {
      for (const p of paths) {
        if (isProtectedPath(p, cwd, options.home)) return blocked(p);
      }
      if (paths.length === 0 && command === undefined && WRITE_NAME_RE.test(toolName)) {
        return undecidable(!!options.strict, "no path found in tool input");
      }
    }
    return { block: false };
  } catch {
    return undecidable(!!options.strict, "internal error");
  }
}

export interface EvalResult {
  code: 0 | 2;
  stderr: string;
}

/** Evaluate raw stdin text. `undefined` means stdin was unreadable or timed out. */
export function evaluateRaw(
  raw: string | undefined,
  options: WardOptions & { overflow?: boolean } = {},
): EvalResult {
  if (options.overflow) {
    return {
      code: 2,
      stderr: "Hexorcist Ward blocked this tool call: the hook payload was too large to inspect.",
    };
  }
  if (raw === undefined) {
    const d = undecidable(!!options.strict, "no payload received");
    return d.block ? { code: 2, stderr: d.reason ?? "" } : { code: 0, stderr: "" };
  }
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    const d = undecidable(!!options.strict, "payload was not valid JSON");
    return d.block ? { code: 2, stderr: d.reason ?? "" } : { code: 0, stderr: "" };
  }
  const d = decide(payload, options);
  return d.block ? { code: 2, stderr: d.reason ?? "" } : { code: 0, stderr: "" };
}
