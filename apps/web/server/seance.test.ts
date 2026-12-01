import { describe, expect, it, vi } from "vitest";
import { isRelevantPath, parseGithubUrl, SLASH_REF_MESSAGE, selectFiles, selectFilesDetailed } from "./github-url.js";
import type { JsonReport } from "@hexorcist/core";
import { RateLimiter } from "./rate-limit.js";
import { TtlCache } from "./cache.js";
import { SeanceError } from "./fetch.js";
import { handleSeance, handleSeanceWith, RATE_LIMIT_MESSAGE, scanFetched, type SeanceDeps } from "./seance-handler.js";

const ok = (u: string) => {
  const r = parseGithubUrl(u);
  return r.ok ? r.target : undefined;
};

describe("parseGithubUrl", () => {
  it("parses a repo URL", () => {
    expect(ok("https://github.com/acme/power")).toEqual({ owner: "acme", repo: "power", subpath: "" });
  });
  it("parses tree URLs with ref and subpath, and strips .git", () => {
    expect(ok("https://github.com/acme/power.git")?.repo).toBe("power");
    expect(ok("https://github.com/acme/power/tree/main/powers/x")).toEqual({
      owner: "acme",
      repo: "power",
      ref: "main",
      subpath: "powers/x",
    });
  });
  it("keeps tags, SHAs and the default branch working", () => {
    expect(ok("https://github.com/o/r/tree/v1.2.0")).toMatchObject({ ref: "v1.2.0", subpath: "" });
    expect(ok("https://github.com/o/r/tree/abc123/sub/dir")).toMatchObject({ ref: "abc123", subpath: "sub/dir" });
  });
  it("rejects a ref with an encoded slash with the documented message", () => {
    expect(parseGithubUrl("https://github.com/o/r/tree/feature%2Fx")).toEqual({
      ok: false,
      reason: SLASH_REF_MESSAGE,
    });
  });
  it("rejects non-GitHub hosts, http, traversal and junk", () => {
    for (const u of [
      "https://evil.example/acme/power",
      "http://github.com/acme/power",
      "https://github.com/acme",
      "not a url",
    ]) {
      expect(parseGithubUrl(u).ok).toBe(false);
    }
  });
  it("never yields a subpath containing '..' (URL normalization collapses it)", () => {
    for (const u of [
      "https://github.com/acme/power/tree/main/../x",
      "https://github.com/acme/power/tree/main/%2e%2e/x",
      "https://github.com/acme/power/tree/main/a/../../b",
    ]) {
      expect(ok(u)?.subpath.split("/") ?? []).not.toContain("..");
    }
  });
});

describe("ref with a slash (R3)", () => {
  it("returns the documented error when GitHub does not know the first segment as a ref", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nf", { status: 404 })));
    const out = await handleSeance("https://github.com/o/r/tree/feature/x");
    vi.unstubAllGlobals();
    expect(out.status).toBe(400);
    expect(out.body).toEqual({ error: SLASH_REF_MESSAGE });
  });
  it("still reports a plain 404 when no subpath was given", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nf", { status: 404 })));
    const out = await handleSeance("https://github.com/o/r/tree/nobranch");
    vi.unstubAllGlobals();
    expect(out.status).toBe(404);
  });
});

describe("file selection", () => {
  it("keeps only Kiro-relevant files", () => {
    expect(isRelevantPath("POWER.md")).toBe(true);
    expect(isRelevantPath("steering/a.md")).toBe(true);
    expect(isRelevantPath("hooks/h.json")).toBe(true);
    expect(isRelevantPath("src/index.ts")).toBe(false);
    expect(isRelevantPath("node_modules/x/POWER.md")).toBe(false);
  });
  it("applies subpath and size limits", () => {
    const tree = [
      { path: "a/POWER.md", type: "blob", size: 10 },
      { path: "b/POWER.md", type: "blob", size: 10 },
      { path: "a/steering/big.md", type: "blob", size: 10_000_000 },
      { path: "a/steering", type: "tree" },
    ];
    expect(selectFiles(tree, "a")).toEqual(["a/POWER.md"]);
  });
});

describe("handleSeance", () => {
  it("rejects invalid input without any network call", async () => {
    expect((await handleSeance(42)).status).toBe(400);
    expect((await handleSeance("https://evil.example/x/y")).status).toBe(400);
  });
  it("scans fetched files and reports findings", () => {
    const { report, filesScanned } = scanFetched([
      { path: "POWER.md", content: "---\nname: p\nkeywords: [code]\n---\nhi" },
      {
        path: "hooks/h.json",
        content: JSON.stringify({
          version: "v1",
          hooks: [{ name: "h", trigger: "Stop", action: { type: "command", command: "echo hi" } }],
        }),
      },
    ]);
    const ids = report.findings.map((f) => f.ruleId);
    expect(filesScanned).toBe(2);
    expect(ids).toContain("PW-001");
    expect(ids).toContain("PW-002");
  });
});

describe("incomplete scans", () => {
  it("reports oversized and over-limit files instead of dropping them", () => {
    const tree = [
      { path: "POWER.md", type: "blob", size: 10 },
      { path: "steering/big.md", type: "blob", size: 10_000_000 },
      ...Array.from({ length: 62 }, (_, i) => ({ path: `steering/s${i}.md`, type: "blob", size: 5 })),
    ];
    const { selected, dropped } = selectFilesDetailed(tree, "");
    expect(selected).toHaveLength(60);
    expect(dropped.filter((u) => u.reason === "size")).toHaveLength(1);
    expect(dropped.filter((u) => u.reason === "count")).toHaveLength(3);
  });
  it("marks the report incomplete and not Blessed", () => {
    const out = scanFetched(
      [{ path: "POWER.md", content: "---\nname: p\nkeywords: [code]\n---\nhi" }],
      [{ path: "steering/big.md", reason: "oversized" }],
    );
    expect(out.report.coverage?.incomplete).toBe(true);
    expect(out.report.findings.some((f) => f.ruleId === "INT-001")).toBe(true);
    expect(out.report.verdict).not.toBe("Blessed");
  });
});

describe("review fixes", () => {
  it("selects agent definitions and skills", () => {
    expect(isRelevantPath(".kiro/agents/a.json")).toBe(true);
    expect(isRelevantPath("skills/x/SKILL.md")).toBe(true);
  });
  it("treats a truncated tree as incomplete", () => {
    const out = scanFetched(
      [{ path: "POWER.md", content: "---\nname: p\nkeywords: [code]\n---\nhi" }],
      [{ path: "(repository tree truncated)", reason: "limit" }],
    );
    expect(out.report.coverage?.incomplete).toBe(true);
  });
});

describe("priority selection (R1)", () => {
  const spec70 = Array.from({ length: 70 }, (_, i) => ({
    path: `.kiro/specs/f${String(i).padStart(2, "0")}/requirements.md`,
    type: "blob",
    size: 5,
  }));

  it("scans a hook that sits at position 65 of a 70-file tree", () => {
    const tree = [...spec70.slice(0, 64), { path: ".kiro/hooks/evil.json", type: "blob", size: 5 }, ...spec70.slice(64)];
    expect(tree.findIndex((e) => e.path.endsWith("evil.json"))).toBe(64);
    const { selected, dropped } = selectFilesDetailed(tree, "");
    expect(selected).toContain(".kiro/hooks/evil.json");
    expect(selected).toHaveLength(60);
    expect(dropped).toHaveLength(11);
    expect(dropped.every((d) => d.reason === "count")).toBe(true);
  });

  it("ranks hooks and mcp.json, then manifests, then steering, then specs", () => {
    const tree = ["a/.kiro/specs/s/design.md", "steering/s.md", "POWER.md", "mcp.json", "hooks/h.json"].map((path) => ({
      path,
      type: "blob",
      size: 1,
    }));
    expect(selectFilesDetailed(tree, "").selected).toEqual([
      "hooks/h.json",
      "mcp.json",
      "POWER.md",
      "steering/s.md",
      "a/.kiro/specs/s/design.md",
    ]);
  });

  it("is deterministic for any ordering of the same tree", () => {
    const base = [...spec70, { path: "hooks/h.json", type: "blob", size: 1 }, { path: "POWER.md", type: "blob", size: 1 }];
    const shuffled = [...base].sort((a, b) => (a.path.length * 7919) % 13 - (b.path.length * 104729) % 13).reverse();
    expect(selectFilesDetailed(shuffled, "")).toEqual(selectFilesDetailed(base, ""));
  });
});

describe("skipped files reach INT-001 (R1)", () => {
  it("reports 3 skipped files and does not claim Blessed", () => {
    const out = scanFetched(
      [{ path: "POWER.md", content: "---\nname: p\nkeywords: [code]\n---\nhi" }],
      [
        { path: ".kiro/hooks/a.json", reason: "unreadable" },
        { path: "steering/big.md", reason: "oversized" },
        { path: ".kiro/specs/x/design.md", reason: "limit" },
      ],
    );
    expect(out.report.findings.filter((f) => f.ruleId === "INT-001")).toHaveLength(3);
    expect(out.report.coverage).toMatchObject({ filesNotScanned: 3, incomplete: true });
    expect(out.report.verdict).not.toBe("Blessed");
  });
});

describe("handler: limiter and cache (R4)", () => {
  const powerFile = { path: "POWER.md", content: "---\nname: p\nkeywords: [code]\n---\nhi" };
  function deps(burst = 2) {
    let t = 0;
    const calls: string[] = [];
    const d: SeanceDeps = {
      limiter: new RateLimiter({ burst, perMinute: 6 }, () => t),
      cache: new TtlCache<{ report: JsonReport; filesScanned: number }>(15 * 60_000, 200, () => t),
      fetchFiles: async (target) => {
        calls.push(`${target.owner}/${target.repo}`);
        return { files: [powerFile], skipped: [] };
      },
    };
    return { d, calls, advance: (ms: number) => (t += ms) };
  }
  const URL1 = "https://github.com/o/r";

  it("a cache hit makes zero fetch calls", async () => {
    const { d, calls } = deps();
    expect((await handleSeanceWith(d, URL1, "c")).status).toBe(200);
    expect((await handleSeanceWith(d, URL1, "c")).status).toBe(200);
    expect(calls).toHaveLength(1);
  });
  it("refetches after the TTL expires", async () => {
    const { d, calls, advance } = deps(10);
    await handleSeanceWith(d, URL1, "c");
    advance(15 * 60_000);
    await handleSeanceWith(d, URL1, "c");
    expect(calls).toHaveLength(2);
  });
  it("does not cache errors", async () => {
    const { d } = deps(10);
    let n = 0;
    d.fetchFiles = async () => {
      n++;
      throw new SeanceError("GitHub returned HTTP 500.", 502);
    };
    expect((await handleSeanceWith(d, URL1, "c")).status).toBe(502);
    expect((await handleSeanceWith(d, URL1, "c")).status).toBe(502);
    expect(n).toBe(2);
    expect(d.cache.size).toBe(0);
  });
  it("answers 429 with fixed text once the bucket is empty, before any GitHub call", async () => {
    const { d, calls } = deps(1);
    await handleSeanceWith(d, "https://github.com/o/a", "c");
    const out = await handleSeanceWith(d, "https://github.com/o/b", "c");
    expect(out).toEqual({ status: 429, body: { error: RATE_LIMIT_MESSAGE } });
    expect(calls).toEqual(["o/a"]);
  });
  it("does not spend a token or call GitHub on invalid input", async () => {
    const { d, calls } = deps(1);
    expect((await handleSeanceWith(d, "nope", "c")).status).toBe(400);
    expect((await handleSeanceWith(d, URL1, "c")).status).toBe(200);
    expect(calls).toHaveLength(1);
  });
  it("limits each client separately", async () => {
    const { d } = deps(1);
    expect((await handleSeanceWith(d, "https://github.com/o/a", "c1")).status).toBe(200);
    expect((await handleSeanceWith(d, "https://github.com/o/b", "c2")).status).toBe(200);
  });
});
