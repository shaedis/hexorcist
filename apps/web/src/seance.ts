import type { JsonReport } from "@hexorcist/core";

export interface SeanceResult {
  report: JsonReport;
  filesScanned: number;
}

/** Ask the server to scan a public GitHub URL. Throws Error with a user-facing message. */
export async function summon(url: string): Promise<SeanceResult> {
  const res = await fetch("/api/seance", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<SeanceResult> & { error?: string };
  if (!res.ok || !data.report) throw new Error(data.error ?? "The séance failed.");
  return { report: data.report, filesScanned: data.filesScanned ?? 0 };
}
