/**
 * Fixture tests: each haunted case must produce exactly its expected ruleIds
 * (no missing, no unexpected >= medium). Each blessed case must have zero
 * high/critical findings (AGENTS.md §9).
 */
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { listCases, readExpected, scanCase } from "./corpus.js";

const here = dirname(fileURLToPath(import.meta.url));
const hauntedDir = join(here, "..", "..", "..", "corpus", "haunted");
const blessedDir = join(here, "..", "..", "..", "corpus", "blessed");

const hauntedCases = listCases(hauntedDir).map((d) => d.split("/").pop() as string);

describe("haunted corpus", () => {
  for (const name of hauntedCases) {
    it(`detects expected rules in ${name}`, () => {
      const dir = join(hauntedDir, name);
      const result = scanCase(dir);
      const expected = readExpected(dir);
      const actualRuleIds = new Set(result.findings.map((f) => f.ruleId));

      // Every expected rule must be present (no missing).
      for (const id of expected) {
        expect(actualRuleIds, `expected ${id} to be present in ${name}`).toContain(id);
      }

      // No finding >= medium that isn't expected (no unexpected >= medium).
      const expectedSet = new Set(expected);
      for (const f of result.findings) {
        if (f.severity === "medium" || f.severity === "high" || f.severity === "critical") {
          expect(
            expectedSet,
            `unexpected ${f.ruleId} (${f.severity}) in ${name}`,
          ).toContain(f.ruleId);
        }
      }
    });
  }
});

describe("blessed corpus", () => {
  const blessedCases = listCases(blessedDir).map((d) => d.split("/").pop() as string);
  if (blessedCases.length === 0) {
    it("has at least one blessed case", () => expect(blessedCases.length).toBeGreaterThan(0));
  }
  for (const name of blessedCases) {
    it(`has no high/critical findings in ${name}`, () => {
      const dir = join(blessedDir, name);
      const result = scanCase(dir);
      const dangerous = result.findings.filter(
        (f) => f.severity === "high" || f.severity === "critical",
      );
      expect(dangerous, `${name} must have no high/critical findings`).toHaveLength(0);
    });
  }
});
