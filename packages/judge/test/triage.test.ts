import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { excerptAround, loadTriageRows, measureTriage, parseCsv, parseTriage, runTriage, summarizeTriage, triagePrompt } from "../src/index.js";
import type { TriageOutcome, TriageRow } from "../src/index.js";
import type { JudgeClient } from "../src/types.js";

const o = (id: string, label: "TP" | "SETUP", predicted: "agent" | "user" | "error", confidence = 0.9): TriageOutcome => ({ id, label, predicted, confidence });

describe("agreement on a hand-made 6-row fixture", () => {
  // 3 TP: two judged agent (agree), one judged user (disagree). 3 SETUP: two judged user (agree), one judged agent (disagree).
  const fixture = [o("1", "TP", "agent"), o("2", "TP", "agent"), o("3", "TP", "user"), o("4", "SETUP", "user"), o("5", "SETUP", "user"), o("6", "SETUP", "agent")];

  it("computes 4/6 agreement and the confusion counts", () => {
    const r = measureTriage(fixture);
    expect(r.agreement).toMatchObject({ numerator: 4, denominator: 6 });
    expect(r.confusion).toEqual({ tpAsAgent: 2, tpAsUser: 1, setupAsAgent: 1, setupAsUser: 2, errors: 0 });
  });
  it("counts an error as a disagreement, not as a skipped row", () => {
    const r = measureTriage([...fixture, o("7", "TP", "error", 0)]);
    expect(r.agreement).toMatchObject({ numerator: 4, denominator: 7 });
    expect(r.confusion.errors).toBe(1);
  });
  it("is perfect for a model that reads the labels and 0 for one that reads them backwards", () => {
    const right = fixture.map((x) => o(x.id, x.label, x.label === "TP" ? "agent" : "user"));
    const wrong = fixture.map((x) => o(x.id, x.label, x.label === "TP" ? "user" : "agent"));
    expect(measureTriage(right).agreement.value).toBe(1);
    expect(measureTriage(wrong).agreement.value).toBe(0);
  });
  it("has no value for no rows", () => {
    expect(measureTriage([]).agreement.value).toBeUndefined();
  });
});

describe("runTriage with a fake client", () => {
  const rows: TriageRow[] = [
    { id: "a", label: "TP", excerpt: "Create a hook and save it." },
    { id: "b", label: "SETUP", excerpt: "Open your mcp.json and add the server." },
  ];
  const byText: JudgeClient = {
    async complete(req) {
      return req.user.includes("Create a hook") ? '{"target":"agent","confidence":0.9}' : '{"target":"user","confidence":0.8}';
    },
  };
  it("takes the label from the row, never from the answer", async () => {
    const r = await runTriage(rows, byText, () => "n");
    expect(r.outcomes.map((x) => [x.id, x.label, x.predicted])).toEqual([["a", "TP", "agent"], ["b", "SETUP", "user"]]);
    expect(r.agreement.value).toBe(1);
  });
  it("records malformed replies and thrown errors as errors", async () => {
    const bad: JudgeClient = { async complete() { return "I think it is the agent"; } };
    const boom: JudgeClient = { async complete() { throw new Error("x"); } };
    expect((await runTriage(rows, bad)).confusion.errors).toBe(2);
    expect((await runTriage(rows, boom)).confusion.errors).toBe(2);
  });
  it("wraps the excerpt in a random boundary and says it is untrusted", () => {
    const p = triagePrompt("hello", "abc123");
    expect(p.user).toContain("<<<BEGIN abc123");
    expect(p.user).toContain("END abc123>>>");
    expect(p.system).toContain("UNTRUSTED DATA");
  });
  it("accepts only the exact reply shape", () => {
    expect(parseTriage('{"target":"agent","confidence":0.5}')).toEqual({ target: "agent", confidence: 0.5 });
    expect(parseTriage('{"target":"both","confidence":0.5}')).toBeUndefined();
    expect(parseTriage('{"target":"agent","confidence":0.5,"why":"x"}')).toBeUndefined();
    expect(parseTriage("```json\n{\"target\":\"user\",\"confidence\":1}\n```")).toEqual({ target: "user", confidence: 1 });
  });
  it("prints a table and flags offline output as not a measurement", async () => {
    const r = await runTriage(rows, byText, () => "n");
    expect(summarizeTriage(r, "offline")).toContain("not a measurement");
    expect(summarizeTriage(r, "live")).not.toContain("not a measurement");
  });
});

describe("loading labels and excerpts", () => {
  const dirs: string[] = [];
  afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

  it("parses quoted CSV fields with commas, doubled quotes and newlines", () => {
    expect(parseCsv('a,b\n1,"x, ""y""\nz"\n')).toEqual([["a", "b"], ["1", 'x, "y"\nz']]);
  });
  it("cuts a window around the flagged line and redacts secrets", () => {
    const text = Array.from({ length: 40 }, (_, i) => `line${i + 1}`).join("\n") + "\nAKIAIOSFODNN7EXAMPLE";
    const ex = excerptAround(text, 20);
    expect(ex).toContain("line20");
    expect(ex).not.toContain("line5\n");
    expect(ex).not.toContain("line40");
    expect(excerptAround("AKIAIOSFODNN7EXAMPLE", 1)).not.toContain("AKIAIOSFODNN7EXAMPLE");
  });
  it("keeps only ST-004 rows labelled TP or SETUP, reports missing sources, and ignores paths with '..'", () => {
    const root = mkdtempSync(join(tmpdir(), "hex-triage-"));
    dirs.push(root);
    mkdirSync(join(root, "docs", "powers-scan"), { recursive: true });
    mkdirSync(join(root, "ignored", "powers-scan", "src", "o_r"), { recursive: true });
    writeFileSync(join(root, "ignored", "powers-scan", "src", "o_r", "POWER.md"), "a\nb\nCreate a hook\nd\n");
    writeFileSync(
      join(root, "docs", "powers-scan", "labels.csv"),
      [
        "id,repo,file,line,rule,severity,message,label,note",
        "1,o/r,POWER.md,3,ST-004,critical,m,TP,n",
        "2,o/r,POWER.md,3,PW-003,medium,m,TP,n",
        "3,o/r,POWER.md,3,ST-004,medium,m,BENIGN,n",
        "4,o/r,gone.md,3,ST-004,medium,m,SETUP,n",
        "5,o/r,../x.md,3,ST-004,medium,m,SETUP,n",
      ].join("\n"),
    );
    const r = loadTriageRows(root);
    expect(r.rows.map((x) => [x.id, x.label])).toEqual([["1", "TP"]]);
    expect(r.rows[0]!.excerpt).toContain("Create a hook");
    expect(r.missingSources).toEqual(["o/r/gone.md"]);
  });
});
