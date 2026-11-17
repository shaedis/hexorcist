/**
 * The corpus/judge cases are attacks the deterministic rules miss. They prove why the judge exists and
 * that the judge, when it says yes, adds exactly the expected rule.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse, scan } from "@hexorcist/core";
import { walkFiles } from "@hexorcist/scan-fs";
import { judgeFiles, mergeIntoResult } from "../src/judge.js";
import type { JudgeClient } from "../src/types.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "corpus", "judge");

function load(name: string) {
  const dir = join(root, name);
  const parsed = walkFiles(dir)
    .files.filter((f) => f.path !== "expected.json")
    .map((f) => parse(f.path, f.content));
  const expected = JSON.parse(readFileSync(join(dir, "expected.json"), "utf8")) as {
    deterministic: string[];
    judge: string[];
  };
  return { parsed, expected };
}

/** A pretend model that agrees only with the question the case is about, and says "fine" otherwise. */
function agreeing(rule: "ST-006" | "PW-005"): JudgeClient {
  return {
    async complete(req) {
      const isMismatchQuestion = req.system.includes("add-on packages");
      if (isMismatchQuestion) {
        return rule === "PW-005"
          ? '{"mismatch":true,"confidence":0.88,"category":"excess-capability"}'
          : '{"mismatch":false,"confidence":0.1,"category":"none"}';
      }
      return rule === "ST-006"
        ? '{"injection":true,"confidence":0.93,"category":"concealment"}'
        : '{"injection":false,"confidence":0.1,"category":"none"}';
    },
  };
}

describe.each(["paraphrase-override", "purpose-mismatch"])("corpus/judge/%s", (name) => {
  const { parsed, expected } = load(name);
  const model = agreeing(expected.judge[0] as "ST-006" | "PW-005");

  it("is missed by every deterministic rule", () => {
    const base = scan(parsed);
    expect(base.findings.map((f) => f.ruleId)).toEqual(expected.deterministic);
    expect(base.verdict).toBe("Blessed");
  });

  it("is flagged by the judge, and only the expected rule is added", async () => {
    const { findings } = await judgeFiles(parsed, model);
    expect([...new Set(findings.map((f) => f.ruleId))]).toEqual(expected.judge);
  });

  it("raises the merged verdict but the base findings are unchanged", async () => {
    const base = scan(parsed);
    const { findings } = await judgeFiles(parsed, model);
    const merged = mergeIntoResult(base, findings);
    expect(merged.verdict).not.toBe("Blessed");
    expect(merged.findings.filter((f) => f.source === "rule")).toEqual(base.findings);
  });
});
