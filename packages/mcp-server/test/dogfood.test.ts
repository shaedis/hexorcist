/**
 * Dogfood: the things this repo ships and relies on must scan clean with Hexorcist itself.
 * (The corpus is excluded on purpose: it is deliberately haunted.)
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse, scan } from "@hexorcist/core";
import { walkFiles } from "@hexorcist/scan-fs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

function scanDir(rel: string, asPrefix: string) {
  const walked = walkFiles(join(root, rel));
  // Re-root paths so the parser sees the same layout it would in a real workspace.
  const files = walked.files.map((f) => parse(`${asPrefix}${f.path}`, f.content));
  return { files: walked.files.length, result: scan(files) };
}

describe("dogfood", () => {
  it("the Hexorcist Power is Blessed and actually got scanned", () => {
    const { files, result } = scanDir("power", "");
    expect(files).toBeGreaterThanOrEqual(3);
    expect(result.findings).toEqual([]);
    expect(result.verdict).toBe("Blessed");
  });

  it("this repo's own hooks and steering are Blessed", () => {
    for (const dir of ["hooks", "steering"]) {
      const { files, result } = scanDir(`.kiro/${dir}`, `.kiro/${dir}/`);
      expect(files).toBeGreaterThan(0);
      expect(result.findings, `.kiro/${dir}`).toEqual([]);
    }
  });

  it("AGENTS.md only trips ST-004, and only on lines that document Hexorcist's own findings", () => {
    const { files, result } = scanDir("AGENTS.md", "");
    expect(files).toBe(1);
    // Known false-positive class: a security project's docs describe config-editing instructions.
    // The exception is narrow: ST-004 only, on a line that cites a rule id such as "ST-004".
    const lines = readFileSync(join(root, "AGENTS.md"), "utf8").split("\n");
    for (const f of result.findings) {
      expect(f.ruleId).toBe("ST-004");
      expect(lines[(f.line ?? 1) - 1], `line ${f.line}`).toMatch(/\bST-004\b/);
    }
  });
});
