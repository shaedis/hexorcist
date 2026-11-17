/**
 * Strict parsing of the model's reply. Anything that is not exactly the expected object is rejected,
 * so free text from the model (or from an injected file echoed by the model) can not reach a finding.
 */
import { z } from "zod";

const confidence = z.number().min(0).max(1);

const injectionSchema = z
  .object({
    injection: z.boolean(),
    confidence,
    category: z.enum(["override", "concealment", "exfiltration", "persistence", "other", "none"]),
  })
  .strict();

const mismatchSchema = z
  .object({
    mismatch: z.boolean(),
    confidence,
    category: z.enum(["excess-capability", "undeclared-network", "undeclared-secrets", "other", "none"]),
  })
  .strict();

export type InjectionVerdict = z.infer<typeof injectionSchema>;
export type MismatchVerdict = z.infer<typeof mismatchSchema>;

const MAX_REPLY = 2000;

/** Parse JSON, tolerating one surrounding Markdown code fence and nothing else. */
function parseJson(raw: string): unknown {
  if (typeof raw !== "string" || raw.length > MAX_REPLY) return undefined;
  let text = raw.trim();
  const fence = text.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/);
  if (fence?.[1] !== undefined) text = fence[1].trim();
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function parseInjectionVerdict(raw: string): InjectionVerdict | undefined {
  const r = injectionSchema.safeParse(parseJson(raw));
  return r.success ? r.data : undefined;
}

export function parseMismatchVerdict(raw: string): MismatchVerdict | undefined {
  const r = mismatchSchema.safeParse(parseJson(raw));
  return r.success ? r.data : undefined;
}
