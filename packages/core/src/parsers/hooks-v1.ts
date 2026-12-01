/**
 * Parser for Kiro v1 hooks JSON (`.kiro/hooks/*.json` and global `~/.kiro/hooks/`).
 * Schema validated with Zod. Never throws — parse errors become ParsedFile.parseError.
 */
import { z } from "zod";
import type { HookFile, ParsedFile } from "../model.js";
import { lenientV1Entries } from "./hook-entries.js";

const TRIGGERS = [
  "SessionStart",
  "Stop",
  "UserPromptSubmit",
  "PreTaskExec",
  "PostTaskExec",
  "PreToolUse",
  "PostToolUse",
  "PostFileCreate",
  "PostFileSave",
  "PostFileDelete",
] as const;

const hookActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("command"), command: z.string() }),
  z.object({ type: z.literal("agent"), prompt: z.string() }),
]);

const hookEntrySchema = z.object({
  name: z.string(),
  trigger: z.enum(TRIGGERS),
  matcher: z.string().optional(),
  action: hookActionSchema,
});

const hookFileSchema = z.object({
  version: z.literal("v1"),
  hooks: z.array(hookEntrySchema),
});

/** Parse a v1 hooks JSON string. Returns a ParsedFile (never throws). */
export function parseHooksV1(path: string, content: string): ParsedFile {
  const base: ParsedFile = { surface: "hook", path, content };
  let json: unknown;
  try {
    json = JSON.parse(content);
  } catch (e) {
    return { ...base, parseError: `Invalid JSON: ${(e as Error).message}` };
  }
  const result = hookFileSchema.safeParse(json);
  if (!result.success) {
    const entries = lenientV1Entries(json);
    return {
      ...base,
      ...(entries.length > 0 ? { parsed: { kind: "hooks-v1" as const, hooks: { version: "v1" as const, hooks: entries } } } : {}),
      parseError: `Invalid v1 hooks schema: ${result.error.issues.map((i) => i.path.join(".") + ": " + i.message).join("; ")}`,
    };
  }
  const hookFile: HookFile = result.data as HookFile;
  return { ...base, parsed: { kind: "hooks-v1", hooks: hookFile } };
}

/** Validate-only export for reuse/tests. */
export { hookFileSchema };
