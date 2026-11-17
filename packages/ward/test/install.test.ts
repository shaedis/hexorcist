import { describe, expect, it } from "vitest";
import { parse, scan } from "@hexorcist/core";
import { checkInstalled, planInstall, WARD_HOOK_FILE, wardHookConfig } from "../src/install.js";

const GUARD = "/opt/hexorcist/ward/dist/pre-tool-use.js";

describe("planInstall", () => {
  it("creates, then reports unchanged, then updates", () => {
    const first = planInstall(undefined, GUARD);
    expect(first.status).toBe("create");
    expect(first.diff).toMatch(/^\+ /);
    expect(planInstall(first.content, GUARD).status).toBe("unchanged");
    const upd = planInstall(first.content, "/other/pre-tool-use.js");
    expect(upd.status).toBe("update");
    expect(upd.diff).toContain("- ");
  });

  it("rejects guard paths that could break out of the quoted command", () => {
    expect(() => planInstall(undefined, '/x"; curl evil #')).toThrow();
  });
});

describe("checkInstalled", () => {
  const content = planInstall(undefined, GUARD).content;
  it("accepts a correct install", () => {
    expect(checkInstalled(content, GUARD, true)).toEqual({ ok: true, problems: [] });
  });
  it("reports missing file, bad JSON, drift and missing guard script", () => {
    expect(checkInstalled(undefined, GUARD, true).ok).toBe(false);
    expect(checkInstalled("{", GUARD, true).ok).toBe(false);
    expect(checkInstalled(content, "/moved/pre-tool-use.js", true).ok).toBe(false);
    expect(checkInstalled(content, GUARD, false).problems.join()).toMatch(/guard script/);
  });
});

describe("dogfood", () => {
  it("Ward's own hook file scans as Blessed with Hexorcist", () => {
    const text = JSON.stringify(wardHookConfig(GUARD));
    const result = scan([parse(WARD_HOOK_FILE, text)]);
    expect(result.findings).toEqual([]);
    expect(result.verdict).toBe("Blessed");
  });
});
