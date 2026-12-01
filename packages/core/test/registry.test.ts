/**
 * AGENTS.md section 8: every rule must have a registry entry, a haunted fixture that triggers it, a
 * remediation, and a docs entry. This test enforces it instead of relying on memory.
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { allRules } from "../src/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const docs = readFileSync(join(root, "docs", "rules.md"), "utf8");

/** Rules not evidenced by corpus/haunted, and why. */
const EXEMPT_FROM_HAUNTED: Record<string, string> = {
  "ST-006": "evaluated by the LLM judge; covered by corpus/judge and packages/judge tests",
  "PW-005": "evaluated by the LLM judge; covered by corpus/judge and packages/judge tests",
  "INT-001": "produced from the caller's skipped-file list; covered by packages/core/test/integrity.test.ts",
};

const hauntedCovered = new Set<string>();
const hauntedDir = join(root, "corpus", "haunted");
for (const d of readdirSync(hauntedDir)) {
  const p = join(hauntedDir, d, "expected.json");
  if (existsSync(p)) for (const id of (JSON.parse(readFileSync(p, "utf8")) as { rules: string[] }).rules) hauntedCovered.add(id);
}

describe("every registered rule meets the AGENTS.md requirements", () => {
  for (const rule of allRules) {
    it(`${rule.id} has a docs entry`, () => {
      expect(docs, `docs/rules.md has no "### ${rule.id}" section`).toMatch(new RegExp(`^### ${rule.id}\\b`, "m"));
    });
    it(`${rule.id} has a haunted fixture (or a documented exemption)`, () => {
      if (EXEMPT_FROM_HAUNTED[rule.id]) return;
      expect(hauntedCovered.has(rule.id), `no corpus/haunted case lists ${rule.id}`).toBe(true);
    });
  }

  it("exemptions only name registered rules", () => {
    for (const id of Object.keys(EXEMPT_FROM_HAUNTED)) expect(allRules.map((r) => r.id)).toContain(id);
  });

  it("rule ids are unique", () => {
    const seen = allRules.map((r) => r.id);
    expect(new Set(seen).size).toBe(seen.length);
  });
});
