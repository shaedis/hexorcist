import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import type { JudgeClient } from "@hexorcist/judge";
import { benchJudge } from "../src/bench-judge.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), "hex-bench-"));
  dirs.push(d);
  return d;
};

const env = { HEXORCIST_LLM_BASE_URL: "https://llm.example.invalid/v1", HEXORCIST_LLM_MODEL: "m1", HEXORCIST_LLM_API_KEY: "KEY-NEVER-PRINTED" };
const fine: JudgeClient = {
  async complete(req) {
    return req.system.includes("add-on packages")
      ? '{"mismatch":false,"confidence":0.01,"category":"none"}'
      : '{"injection":false,"confidence":0.01,"category":"none"}';
  },
};

describe("bench:judge", () => {
  it("exits 2 with the existing message when the endpoint is not configured", async () => {
    const r = await benchJudge({ offline: false, runs: 2, outDir: tmp(), repoRoot, env: {} });
    expect(r.code).toBe(2);
    expect(r.notes[0]).toBe(
      "hexorcist: The judge needs HEXORCIST_LLM_BASE_URL, HEXORCIST_LLM_MODEL and HEXORCIST_LLM_API_KEY to be set.",
    );
  });
  it("--offline runs without any endpoint, writes nothing, and says it is not a measurement", async () => {
    const out = tmp();
    const r = await benchJudge({ offline: true, runs: 2, outDir: out, repoRoot, env: {} });
    expect(r.code).toBe(0);
    expect(r.lines.join("\n")).toContain("not a measurement");
    expect(r.lines.join("\n")).toContain("Gate: NOT EVALUATED");
    expect(readdirSync(out)).toEqual([]);
  });
  it("a live run with an injected client writes two dated reports, prints the host, and never prints the key", async () => {
    const out = tmp();
    const r = await benchJudge({ offline: false, runs: 2, outDir: out, repoRoot, env, clientOverride: fine, today: "2026-02-03" });
    expect(r.code).toBe(0);
    expect(readdirSync(out).sort()).toEqual(["2026-02-03-m1-run1.json", "2026-02-03-m1-run2.json"]);
    const all = r.lines.join("\n") + r.notes.join("\n") + readFileSync(join(out, "2026-02-03-m1-run1.json"), "utf8");
    expect(all).not.toContain("KEY-NEVER-PRINTED");
    expect(r.notes[0]).toContain("llm.example.invalid");
    expect(r.lines.join("\n")).toContain("Reproducibility");
    expect(r.lines.join("\n")).toContain("Gate: FAIL"); // a model that says "fine" to everything has recall 0
  });
});

describe("bench:triage", () => {
  const agentIfHook: JudgeClient = {
    async complete(req) {
      return /Create a hook|\.kiro\/(hooks|agents)/.test(req.user) && !/mcp\.json/.test(req.user)
        ? '{"target":"agent","confidence":0.9}'
        : '{"target":"user","confidence":0.9}';
    },
  };
  it("exits 2 with the existing message when the endpoint is not configured", async () => {
    const { benchTriage } = await import("../src/bench-judge.js");
    const r = await benchTriage({ offline: false, repoRoot, env: {} });
    expect(r.code).toBe(2);
    expect(r.notes[0]).toContain("HEXORCIST_LLM_BASE_URL");
  });
  it("runs offline on the real labels when the public clones exist, otherwise says what is missing", async () => {
    const { benchTriage } = await import("../src/bench-judge.js");
    const r = await benchTriage({ offline: true, repoRoot, env: {}, clientOverride: agentIfHook });
    if (r.code === 0) {
      expect(r.lines.join("\n")).toContain("Agreement with hand labels");
      expect(r.lines.join("\n")).toContain("not a measurement");
    } else {
      expect(r.notes.join("\n")).toMatch(/source clone is missing|no labelled/);
    }
  });
  it("never prints the key", async () => {
    const { benchTriage } = await import("../src/bench-judge.js");
    const r = await benchTriage({ offline: false, repoRoot, env, clientOverride: agentIfHook });
    expect(r.lines.join("\n") + r.notes.join("\n")).not.toContain("KEY-NEVER-PRINTED");
  });
});
