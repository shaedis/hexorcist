import { describe, expect, it } from "vitest";
import { isRelevantPath, parseGithubUrl, selectFiles } from "./github-url.js";
import { handleSeance, scanFetched } from "./seance-handler.js";

describe("parseGithubUrl", () => {
  it("parses a repo URL", () => {
    expect(parseGithubUrl("https://github.com/acme/power")).toEqual({
      owner: "acme",
      repo: "power",
      subpath: "",
    });
  });
  it("parses tree URLs with ref and subpath, and strips .git", () => {
    expect(parseGithubUrl("https://github.com/acme/power.git")?.repo).toBe("power");
    expect(parseGithubUrl("https://github.com/acme/power/tree/main/powers/x")).toEqual({
      owner: "acme",
      repo: "power",
      ref: "main",
      subpath: "powers/x",
    });
  });
  it("rejects non-GitHub hosts, http, traversal and junk", () => {
    expect(parseGithubUrl("https://evil.example/acme/power")).toBeUndefined();
    expect(parseGithubUrl("http://github.com/acme/power")).toBeUndefined();
    expect(parseGithubUrl("https://github.com/acme")).toBeUndefined();
    expect(parseGithubUrl("not a url")).toBeUndefined();
  });
  it("never yields a subpath containing '..' (URL normalization collapses it)", () => {
    for (const u of [
      "https://github.com/acme/power/tree/main/../x",
      "https://github.com/acme/power/tree/main/%2e%2e/x",
      "https://github.com/acme/power/tree/main/a/../../b",
    ]) {
      const t = parseGithubUrl(u);
      expect(t?.subpath.split("/") ?? []).not.toContain("..");
    }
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
