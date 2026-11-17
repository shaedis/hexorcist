import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolveWithin, walkFiles } from "../src/index.js";

let dir: string;
let outside: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "hex-walk-"));
  outside = mkdtempSync(join(tmpdir(), "hex-outside-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

describe("walkFiles", () => {
  it("reads files with repo-relative forward-slash paths and skips ignored dirs", () => {
    mkdirSync(join(dir, ".kiro", "hooks"), { recursive: true });
    mkdirSync(join(dir, "node_modules", "x"), { recursive: true });
    writeFileSync(join(dir, ".kiro", "hooks", "a.json"), "{}");
    writeFileSync(join(dir, "node_modules", "x", "b.json"), "{}");
    const r = walkFiles(dir);
    expect(r.files.map((f) => f.path)).toEqual([".kiro/hooks/a.json"]);
  });

  it("never follows symlinks to files or directories", () => {
    writeFileSync(join(outside, "secret.txt"), "TOP-SECRET");
    symlinkSync(join(outside, "secret.txt"), join(dir, "link.txt"));
    symlinkSync(outside, join(dir, "linkdir"));
    writeFileSync(join(dir, "real.txt"), "ok");
    const r = walkFiles(dir);
    expect(r.files.map((f) => f.path)).toEqual(["real.txt"]);
    expect(r.skipped.symlinks).toBe(2);
    expect(JSON.stringify(r)).not.toContain("TOP-SECRET");
  });

  it("refuses a symlinked root and a symlinked single file", () => {
    writeFileSync(join(outside, "f.txt"), "x");
    symlinkSync(outside, join(dir, "rootlink"));
    expect(walkFiles(join(dir, "rootlink")).files).toEqual([]);
    symlinkSync(join(outside, "f.txt"), join(dir, "filelink"));
    expect(walkFiles(join(dir, "filelink")).files).toEqual([]);
  });

  it("enforces size and count limits and reports them", () => {
    writeFileSync(join(dir, "big.txt"), "x".repeat(100));
    for (let i = 0; i < 5; i++) writeFileSync(join(dir, `f${i}.txt`), "x");
    const r = walkFiles(dir, { maxFileBytes: 50, maxFiles: 3 });
    expect(r.skipped.oversized).toBe(1);
    expect(r.files).toHaveLength(3);
    expect(r.skipped.truncated).toBe(true);
  });

  it("supports a single regular file", () => {
    writeFileSync(join(dir, "one.md"), "hi");
    expect(walkFiles(join(dir, "one.md")).files).toEqual([{ path: "one.md", content: "hi" }]);
  });
});

describe("resolveWithin", () => {
  it("accepts paths inside an allowed root and rejects others", () => {
    mkdirSync(join(dir, "sub"));
    expect(resolveWithin("sub", [dir], dir)).toBeDefined();
    expect(resolveWithin(".", [dir], dir)).toBeDefined();
    expect(resolveWithin(outside, [dir], dir)).toBeUndefined();
    expect(resolveWithin("../", [dir], join(dir, "sub"))).toBeDefined(); // dir itself
    expect(resolveWithin("../..", [dir], join(dir, "sub"))).toBeUndefined();
  });

  it("rejects a symlink inside the root that points outside it", () => {
    symlinkSync(outside, join(dir, "escape"));
    expect(resolveWithin("escape", [dir], dir)).toBeUndefined();
  });

  it("does not treat a sibling with the same prefix as inside", () => {
    const sibling = dir + "-evil";
    mkdirSync(sibling);
    try {
      expect(resolveWithin(sibling, [dir], dir)).toBeUndefined();
    } finally {
      rmSync(sibling, { recursive: true, force: true });
    }
  });

  it("returns undefined for paths that do not exist", () => {
    expect(resolveWithin("nope", [dir], dir)).toBeUndefined();
  });
});
