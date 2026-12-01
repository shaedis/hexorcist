/**
 * Tolerant hook extraction. Used when a hook file fails the strict v1 schema (unknown trigger, wrong
 * version) or is in the legacy format, so the text rules (HK-001..005) still see its commands. The
 * file is still reported as invalid or legacy by HK-006. Never throws.
 */
import type { HookEntry, HookTrigger } from "../model.js";

function asObject(v: unknown): Record<string, unknown> | undefined {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
}

function entryFrom(name: unknown, trigger: unknown, matcher: unknown, action: unknown): HookEntry | undefined {
  const a = asObject(action);
  if (!a) return undefined;
  const base = {
    name: typeof name === "string" ? name : "(unnamed)",
    trigger: (typeof trigger === "string" ? trigger : "") as HookTrigger,
    ...(typeof matcher === "string" ? { matcher } : {}),
  };
  if (typeof a["command"] === "string") return { ...base, action: { type: "command", command: a["command"] } };
  if (typeof a["prompt"] === "string") return { ...base, action: { type: "agent", prompt: a["prompt"] } };
  return undefined;
}

/** `{ hooks: [{ name, trigger, matcher, action: { command | prompt } }] }` with anything else tolerated. */
export function lenientV1Entries(json: unknown): HookEntry[] {
  const hooks = asObject(json)?.["hooks"];
  if (!Array.isArray(hooks)) return [];
  const out: HookEntry[] = [];
  for (const h of hooks.slice(0, 200)) {
    const o = asObject(h);
    if (!o) continue;
    const e = entryFrom(o["name"], o["trigger"], o["matcher"], o["action"]);
    if (e) out.push(e);
  }
  return out;
}

/** Legacy `{ name, when: {...}, then: { command | prompt } }`. */
export function legacyEntries(json: unknown): HookEntry[] {
  const o = asObject(json);
  if (!o) return [];
  const e = entryFrom(o["name"], asObject(o["when"])?.["type"], undefined, o["then"]);
  return e ? [e] : [];
}
