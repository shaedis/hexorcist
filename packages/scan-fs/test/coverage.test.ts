/**
 * The walker must say what it did not read, so a verdict never claims coverage it lacks.
 */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { walkFiles } from "../src/index.js";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "hex-cov-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const put = (rel: string, content = "x") => {
  const full = join(dir, rel);
  mkdirSync(join(full, ".."), { recursive: true });
  writeFileSync(full, content);
};

describe("root status", () => {
  it("reports a missing root instead of returning an empty clean scan", () => {
    expect(walkFiles(join(dir, "nope")).root).toBe("missing");
  });
  it("reports a symlinked root", () => {
    const real = mkdtempSync(join(tmpdir(), "hex-real-"));
    try {
      symlinkSync(real, join(dir, "link"));
      expect(walkFiles(join(dir, "link")).root).toBe("symlink");
    } finally {
      rmSync(real, { recursive: true, force: true });
    }
  });
  it("is ok for a normal directory", () => {
    put("a.md");
    expect(walkFiles(dir).root).toBe("ok");
  });
});

describe("unscanned files are listed", () => {
  it("lists an oversized file by relative path", () => {
    put(".kiro/steering/big.md", "x".repeat(200));
    const r = walkFiles(dir, { maxFileBytes: 100 });
    expect(r.unscanned).toEqual([{ path: ".kiro/steering/big.md", reason: "oversized" }]);
    expect(r.files).toEqual([]);
  });
});

describe("build output folders", () => {
  it("are skipped outside Kiro folders, and the skip is reported", () => {
    put("src/build/notes.md");
    put("dist/out.md");
    const r = walkFiles(dir);
    expect(r.files).toEqual([]);
    expect(r.skipped.dirs.sort()).toEqual(["build", "dist"]);
  });

  it("are NOT skipped inside a Kiro folder", () => {
    put(".kiro/steering/build/evil.md");
    put("steering/dist/x.md");
    put("hooks/coverage/h.json");
    const paths = walkFiles(dir).files.map((f) => f.path).sort();
    expect(paths).toEqual([".kiro/steering/build/evil.md", "hooks/coverage/h.json", "steering/dist/x.md"]);
  });

  it("never skips-in node_modules or .git, even inside a Kiro folder", () => {
    put(".kiro/steering/node_modules/x.md");
    put(".kiro/.git/config");
    const r = walkFiles(dir);
    expect(r.files).toEqual([]);
    expect(r.skipped.dirs.sort()).toEqual([".git", "node_modules"]);
  });
});
