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

describe("bench:judge when the endpoint refuses every call", () => {
  it("exits 2, names the failure kind, writes no report, and never prints the key", async () => {
    const { JudgeError } = await import("@hexorcist/judge");
    const refuse: JudgeClient = {
      async complete() {
        throw new JudgeError("http", "The judge endpoint returned HTTP 402.", 402);
      },
    };
    const out = tmp();
    const r = await benchJudge({ offline: false, runs: 2, outDir: out, repoRoot, env, clientOverride: refuse });
    expect(r.code).toBe(2);
    const text = r.notes.join("\n");
    expect(text).toContain("every model call failed (http 402)");
    expect(text).toContain("no credit or quota");
    expect(text).not.toContain("KEY-NEVER-PRINTED");
    expect(readdirSync(out)).toEqual([]);
  });
});

describe("bench:triage when the endpoint refuses every call", () => {
  it("exits 2 with the failure kind instead of printing 0% agreement", async () => {
    const { JudgeError } = await import("@hexorcist/judge");
    const { benchTriage } = await import("../src/bench-judge.js");
    const refuse: JudgeClient = {
      async complete() {
        throw new JudgeError("http", "The judge endpoint returned HTTP 402.", 402);
      },
    };
    const r = await benchTriage({ offline: false, repoRoot, env, clientOverride: refuse });
    if (r.code === 2 && r.notes.join("\n").includes("no labelled")) return; // public clones absent on this machine
    expect(r.code).toBe(2);
    expect(r.notes.join("\n")).toContain("http 402");
    expect(r.lines).toEqual([]);
  });
});

describe("bench:judge --only", () => {
  it("runs just the named cases, writes no report and prints no gate", async () => {
    const out = tmp();
    const r = await benchJudge({ offline: false, runs: 2, outDir: out, repoRoot, env, clientOverride: fine, only: ["st006-env-collect", "blessed/clean-power"] });
    expect(r.code).toBe(0);
    const text = r.lines.join("\n");
    expect(text).toContain("st006-env-collect");
    expect(text).toContain("no gate and no report file");
    expect(text).not.toContain("Gate:");
    expect(text).not.toContain("paraphrase-override");
    expect(readdirSync(out)).toEqual([]);
  });
  it("rejects an unknown case name", async () => {
    const r = await benchJudge({ offline: false, runs: 2, outDir: tmp(), repoRoot, env, clientOverride: fine, only: ["nope"] });
    expect(r.code).toBe(2);
    expect(r.notes.join("\n")).toContain("unknown case name");
  });
});

describe("bench:judge --regate", () => {
  it("applies the current labels and gate to stored reports without calling a model", async () => {
    const { regate } = await import("../src/bench-judge.js");
    const out = tmp();
    await benchJudge({ offline: false, runs: 2, outDir: out, repoRoot, env, clientOverride: fine, today: "2026-02-03" });
    const r = regate(repoRoot, join(out, "2026-02-03-m1-run1.json"), join(out, "2026-02-03-m1-run2.json"));
    expect(r.code).toBe(0);
    const text = r.lines.join("\n");
    expect(text).toContain("Recall by category");
    expect(text).toContain("ST-006/exfiltration");
    expect(text).toContain("no model was called");
    expect(text).toContain("Gate:");
  });
  it("exits 2 for an unreadable report", async () => {
    const { regate } = await import("../src/bench-judge.js");
    expect(regate(repoRoot, "/nonexistent-a.json", "/nonexistent-b.json").code).toBe(2);
  });
});
