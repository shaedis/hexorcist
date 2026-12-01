/**
 * A rule must not remember anything between files. Two rules once did: a module-level /g regex kept lastIndex
 * after a match, so the next file scanned in the same run could miss a match in its own text.
 *
 * For every corpus case, the same files are scanned twice inside ONE scan() call (the second copy under another
 * path). Each copy must produce exactly the findings of a scan of the case alone. A rule with leftover state
 * would give the second copy fewer findings.
 */
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { scan } from "../src/index.js";
import { listCases, loadCase } from "./corpus.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "corpus");
const dirs = [...listCases(join(root, "haunted")), ...listCases(join(root, "blessed")), ...listCases(join(root, "judge"))];

const sig = (findings: { ruleId: string; severity: string; file: string; line?: number | undefined }[], strip: string) =>
  findings
    .map((f) => [f.ruleId, f.severity, f.file.startsWith(strip) ? f.file.slice(strip.length) : f.file, f.line ?? 0].join("|"))
    .sort();

describe("scan results do not depend on what was scanned before", () => {
  for (const dir of dirs) {
    it(`${dir.split("/").slice(-2).join("/")}: a second copy in the same run gives the same findings`, () => {
      const alone = sig(scan(loadCase(dir)).findings, "");
      const both = scan([...loadCase(dir), ...loadCase(dir, "copy/")]).findings;
      const first = sig(both.filter((f) => !f.file.startsWith("copy/")), "");
      const second = sig(both.filter((f) => f.file.startsWith("copy/")), "copy/");
      expect(first).toEqual(alone);
      expect(second).toEqual(alone);
    });
  }
});
