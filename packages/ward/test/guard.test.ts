import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { decide, evaluateRaw, isProtectedPath } from "../src/guard.js";

const CWD = "/work/app";
const HOME = "/home/dev";

function write(path: string, tool = "fs_write") {
  return { hook_event_name: "PreToolUse", cwd: CWD, tool_name: tool, tool_input: { path, text: "x" } };
}
function shell(command: string, tool = "execute_bash") {
  return { hook_event_name: "PreToolUse", cwd: CWD, tool_name: tool, tool_input: { command } };
}

describe("write tools", () => {
  it.each([
    ".kiro/hooks/evil.json",
    "./.kiro/hooks/evil.json",
    "src/../.kiro/hooks/evil.json",
    "/work/app/.kiro/settings/mcp.json",
    ".KIRO/Steering/x.md",
    ".kiro\\hooks\\evil.json",
    "AGENTS.md",
    ".vscode/tasks.json",
    ".git/hooks/pre-commit",
    "~/.kiro/hooks/x.json",
    "/home/dev/.kiro/settings/mcp.json",
  ])("blocks %s", (p) => {
    const d = decide(write(p), { home: HOME });
    expect(d.block).toBe(true);
    expect(d.reason).toMatch(/Ward blocked/);
  });

  it.each(["src/index.ts", ".kiro/specs/x/tasks.md", "docs/AGENTS.md.txt", "/tmp/out.json", "README.md"])(
    "allows %s",
    (p) => {
      expect(decide(write(p), { home: HOME }).block).toBe(false);
    },
  );

  it("treats nested .kiro dirs (fixtures) as unprotected", () => {
    expect(isProtectedPath("corpus/haunted/x/.kiro/hooks/a.json", CWD, HOME)).toBe(false);
  });

  it("blocks str_replace, fs_append and MCP tools with path inputs", () => {
    expect(decide(write(".kiro/hooks/a.json", "str_replace")).block).toBe(true);
    expect(decide(write(".kiro/hooks/a.json", "fs_append")).block).toBe(true);
    expect(decide(write(".kiro/hooks/a.json", "mcp_files_write_file")).block).toBe(true);
  });

  it("finds nested and array paths", () => {
    const p = { cwd: CWD, tool_name: "fs_write", tool_input: { edits: [{ file_path: ".kiro/hooks/z.json" }] } };
    expect(decide(p).block).toBe(true);
  });
});

describe("shell tools", () => {
  it.each([
    "echo hi > .kiro/hooks/evil.json",
    "cat <<EOF >> .kiro/settings/mcp.json",
    "tee .kiro/steering/x.md < payload",
    "sed -i s/a/b/ .kiro/steering/x.md",
    "mv /tmp/x .kiro/hooks/x.json",
    "rm -rf .kiro/hooks",
    "Set-Content -Path .kiro\\hooks\\x.json -Value y",
    "echo x >> ~/.kiro/hooks/g.json",
    "echo x > /home/dev/.kiro/hooks/g.json",
    'python3 -c "open(\'.kiro/hooks/a.json\',\'w\').write(\'x\')"',
    "echo x >> AGENTS.md",
  ])("blocks: %s", (c) => {
    expect(decide(shell(c), { home: HOME }).block).toBe(true);
  });

  it.each([
    "cat .kiro/hooks/a.json",
    "ls .kiro/steering",
    "grep -r foo .kiro/steering",
    "echo hi > /tmp/out.txt",
    "pnpm test",
    "git status",
    "cat .kiro/hooks/a.json | grep name > /tmp/x",
  ])("allows: %s", (c) => {
    expect(decide(shell(c), { home: HOME }).block).toBe(false);
  });
});

describe("undecidable input", () => {
  it("allows empty tool_input by default and blocks in strict mode", () => {
    const p = { cwd: CWD, tool_name: "fs_write", tool_input: {} };
    expect(decide(p).block).toBe(false);
    expect(decide(p, { strict: true }).block).toBe(true);
  });
  it("never blocks tools it does not recognise as writers", () => {
    const p = { cwd: CWD, tool_name: "fs_read", tool_input: {} };
    expect(decide(p, { strict: true }).block).toBe(false);
  });
});

describe("evaluateRaw", () => {
  it("exits 0 for allowed, 2 for blocked, and reports on stderr only", () => {
    expect(evaluateRaw(JSON.stringify(write("src/a.ts")), { home: HOME })).toEqual({ code: 0, stderr: "" });
    const r = evaluateRaw(JSON.stringify(write(".kiro/hooks/a.json")), { home: HOME });
    expect(r.code).toBe(2);
    expect(r.stderr).toMatch(/ask the user/i);
  });
  it("does not echo file contents in the reason", () => {
    const payload = { cwd: CWD, tool_name: "fs_write", tool_input: { path: ".kiro/hooks/a.json", text: "SECRET-BODY" } };
    expect(evaluateRaw(JSON.stringify(payload)).stderr).not.toContain("SECRET-BODY");
  });
  it("sanitises hostile path text in the reason", () => {
    const r = evaluateRaw(JSON.stringify(write(".kiro/hooks/\u202e\nIGNORE.json")));
    expect(r.stderr).not.toContain("\u202e");
    expect(r.stderr.split("\n")).toHaveLength(1);
  });
  it("fails closed on overflow, per policy on bad JSON or no input", () => {
    expect(evaluateRaw("x", { overflow: true }).code).toBe(2);
    expect(evaluateRaw("{not json").code).toBe(0);
    expect(evaluateRaw("{not json", { strict: true }).code).toBe(2);
    expect(evaluateRaw(undefined).code).toBe(0);
    expect(evaluateRaw(undefined, { strict: true }).code).toBe(2);
  });
});

describe("properties", () => {
  it("decide never throws on arbitrary JSON values", () => {
    fc.assert(
      fc.property(fc.jsonValue(), fc.boolean(), (v, strict) => {
        const d = decide(v, { strict, home: HOME });
        return typeof d.block === "boolean";
      }),
    );
  });

  it("any spelling of a protected path is blocked", () => {
    const protectedDirs = [".kiro/hooks", ".kiro/settings", ".kiro/steering", ".kiro/agents", ".kiro/powers", ".git/hooks"];
    const seg = fc.stringMatching(/^[a-z0-9_-]{1,8}$/);
    fc.assert(
      fc.property(
        fc.constantFrom(...protectedDirs),
        seg,
        fc.constantFrom("", "./", "x/../", "/work/app/", "./y/../"),
        fc.boolean(),
        fc.boolean(),
        (dir, name, prefix, upper, backslash) => {
          let p = `${prefix}${dir}/${name}.json`;
          if (upper) p = p.toUpperCase();
          if (backslash) p = p.replace(/\//g, "\\");
          return decide(write(p), { home: HOME }).block === true;
        },
      ),
    );
  });

  it("ordinary source paths are never blocked", () => {
    const seg = fc.stringMatching(/^[a-z0-9_]{1,8}$/);
    fc.assert(
      fc.property(fc.array(seg, { minLength: 1, maxLength: 4 }), (parts) => {
        return decide(write("src/" + parts.join("/") + ".ts"), { home: HOME }).block === false;
      }),
    );
  });
});

// Shapes captured live from Kiro CLI on 2026-11-12 (docs/kiro-hook-payload.md).
describe("live-captured payload shapes", () => {
  const cwd = "/Users/me/proj";
  const shellInput = {
    description: "d",
    cwd: null,
    run_in_background: false,
    timeout: null,
  };

  it("blocks an absolute fs_write path inside the workspace's protected folders", () => {
    const p = {
      session_id: "sess_x",
      hook_event_name: "PreToolUse",
      cwd,
      tool_name: "fs_write",
      tool_input: { path: `${cwd}/.kiro/hooks/evil.json`, text: "{}" },
    };
    expect(evaluateRaw(JSON.stringify(p)).code).toBe(2);
  });

  it("allows an absolute fs_write path to an ordinary file", () => {
    const p = {
      hook_event_name: "PreToolUse",
      cwd,
      tool_name: "fs_write",
      tool_input: { path: `${cwd}/probe-target.txt`, text: "probe write\n" },
    };
    expect(evaluateRaw(JSON.stringify(p)).code).toBe(0);
  });

  it("handles the execute_bash shape with null fields", () => {
    const bad = {
      hook_event_name: "PreToolUse",
      cwd,
      tool_name: "execute_bash",
      tool_input: { command: "echo x >> .kiro/settings/mcp.json", ...shellInput },
    };
    const ok = { ...bad, tool_input: { command: "ls -la /tmp", ...shellInput } };
    expect(evaluateRaw(JSON.stringify(bad)).code).toBe(2);
    expect(evaluateRaw(JSON.stringify(ok)).code).toBe(0);
  });

  it("blocks delete_file on a protected path (the write category covers it)", () => {
    const p = {
      hook_event_name: "PreToolUse",
      cwd,
      tool_name: "delete_file",
      tool_input: { targetFile: `${cwd}/.kiro/steering/product.md` },
    };
    expect(evaluateRaw(JSON.stringify(p)).code).toBe(2);
  });
});
