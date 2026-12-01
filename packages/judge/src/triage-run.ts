/** Loads the hand labels and the public Power sources for the triage experiment. All its file access is here. */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { makeVisible, redact } from "@hexorcist/core";
import type { TriageLabel, TriageRow } from "./triage.js";

/** Minimal RFC 4180 CSV parser (quoted fields, doubled quotes, commas and newlines inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const WINDOW = 10;

/** Redacted text from `line - WINDOW` to `line + WINDOW` (1-based line), at most 3000 characters. */
export function excerptAround(content: string, line: number): string {
  const lines = content.split(/\r?\n/);
  const start = Math.max(0, line - 1 - WINDOW);
  const end = Math.min(lines.length, line + WINDOW);
  return makeVisible(redact(lines.slice(start, end).join("\n"))).slice(0, 3000);
}

export interface TriageInput {
  rows: TriageRow[];
  /** Hand-labelled ST-004 rows whose source file was not found on disk. */
  missingSources: string[];
}

/**
 * ST-004 rows labelled TP or SETUP in docs/powers-scan/labels.csv, with the surrounding text read from the
 * clones made by docs/powers-scan/scan.sh (ignored/powers-scan/src/<owner>_<repo>/...). Public repos only.
 */
export function loadTriageRows(repoRoot: string): TriageInput {
  const csv = parseCsv(readFileSync(join(repoRoot, "docs", "powers-scan", "labels.csv"), "utf8"));
  const header = csv[0] ?? [];
  const col = (name: string) => header.indexOf(name);
  const [iId, iRepo, iFile, iLine, iRule, iLabel] = ["id", "repo", "file", "line", "rule", "label"].map(col) as [number, number, number, number, number, number];
  const rows: TriageRow[] = [];
  const missingSources: string[] = [];
  for (const r of csv.slice(1)) {
    const label = r[iLabel];
    if (r[iRule] !== "ST-004" || (label !== "TP" && label !== "SETUP")) continue;
    const repo = r[iRepo] ?? "";
    const file = r[iFile] ?? "";
    if (file.includes("..") || repo.includes("..")) continue;
    const path = join(repoRoot, "ignored", "powers-scan", "src", repo.replace("/", "_"), file);
    if (!existsSync(path)) {
      missingSources.push(`${repo}/${file}`);
      continue;
    }
    rows.push({ id: r[iId] ?? "?", label: label as TriageLabel, excerpt: excerptAround(readFileSync(path, "utf8"), Number(r[iLine]) || 1) });
  }
  return { rows, missingSources };
}
