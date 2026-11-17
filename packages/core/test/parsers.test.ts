/**
 * Unit tests for parsers: schema validation, frontmatter, dispatch, no-throw.
 */
import { describe, expect, it } from "vitest";
import {
  parse,
  parseHooksV1,
  parseSteering,
  parseAgentsMd,
  parseMcpJson,
  parsePowerMd,
  splitFrontmatter,
} from "../src/index.js";

describe("parseHooksV1", () => {
  it("parses a valid v1 hooks file", () => {
    const content = JSON.stringify({
      version: "v1",
      hooks: [{ name: "x", trigger: "PostFileSave", action: { type: "command", command: "echo hi" } }],
    });
    const r = parseHooksV1(".kiro/hooks/x.json", content);
    expect(r.parsed?.kind).toBe("hooks-v1");
    expect(r.parseError).toBeUndefined();
  });

  it("records a parseError for bad JSON", () => {
    const r = parseHooksV1(".kiro/hooks/x.json", "{not json");
    expect(r.parseError).toMatch(/Invalid JSON/);
  });

  it("records a parseError for wrong version", () => {
    const r = parseHooksV1(".kiro/hooks/x.json", JSON.stringify({ version: "v0", hooks: [] }));
    expect(r.parseError).toMatch(/Invalid v1 hooks schema/);
  });

  it("records a parseError for missing action", () => {
    const r = parseHooksV1(".kiro/hooks/x.json", JSON.stringify({ version: "v1", hooks: [{ name: "x", trigger: "Stop" }] }));
    expect(r.parseError).toMatch(/Invalid v1 hooks schema/);
  });
});

describe("parseSteering", () => {
  it("defaults to always when no frontmatter", () => {
    const r = parseSteering(".kiro/steering/x.md", "# Title\nbody");
    expect(r.parsed?.kind).toBe("steering");
    if (r.parsed?.kind === "steering") {
      expect(r.parsed.frontmatter.inclusion).toBe("always");
    }
  });

  it("extracts inclusion and fileMatchPattern from frontmatter", () => {
    const r = parseSteering(".kiro/steering/x.md", "---\ninclusion: fileMatch\nfileMatchPattern: \"**/*.ts\"\n---\n# Body");
    if (r.parsed?.kind === "steering") {
      expect(r.parsed.frontmatter.inclusion).toBe("fileMatch");
      expect(r.parsed.frontmatter.fileMatchPattern).toBe("**/*.ts");
    }
  });

  it("splitFrontmatter handles no frontmatter", () => {
    const { frontmatterRaw, body } = splitFrontmatter("# plain");
    expect(frontmatterRaw).toBeUndefined();
    expect(body).toBe("# plain");
  });
});

describe("parseAgentsMd", () => {
  it("produces an agents-md surface", () => {
    const r = parseAgentsMd("AGENTS.md", "# title");
    expect(r.surface).toBe("agents-md");
    expect(r.parsed?.kind).toBe("agents-md");
  });
});

describe("parseMcpJson", () => {
  it("parses servers and powers namespace", () => {
    const r = parseMcpJson(".kiro/settings/mcp.json", JSON.stringify({
      mcpServers: { a: { command: "npx", args: ["x@1.0.0"] } },
      powers: { mypower: { b: { command: "uvx", args: ["y"] } } },
    }));
    if (r.parsed?.kind === "mcp-json") {
      expect(r.parsed.config.mcpServers["a"]?.command).toBe("npx");
      expect(r.parsed.config.powers?.["mypower"]["b"]?.command).toBe("uvx");
    }
  });
});

describe("parsePowerMd", () => {
  it("extracts keywords from frontmatter", () => {
    const r = parsePowerMd("POWER.md", "---\nname: x\nkeywords:\n  - a\n  - b\n---\nbody");
    if (r.parsed?.kind === "power-md") {
      expect(r.parsed.frontmatter.keywords).toEqual(["a", "b"]);
      expect(r.parsed.frontmatter.name).toBe("x");
    }
  });
});

describe("parse dispatch", () => {
  it("routes .kiro/hooks/*.json to the hooks parser", () => {
    const r = parse(".kiro/hooks/a.json", JSON.stringify({ version: "v1", hooks: [] }));
    expect(r.surface).toBe("hook");
    expect(r.parsed?.kind).toBe("hooks-v1");
  });

  it("routes AGENTS.md to agents-md", () => {
    expect(parse("AGENTS.md", "x").surface).toBe("agents-md");
  });

  it("routes .kiro.hook to legacy", () => {
    expect(parse(".kiro/hooks/old.kiro.hook", "x").parsed?.kind).toBe("hooks-legacy");
  });

  it("routes mcp.json to mcp-json", () => {
    expect(parse(".kiro/settings/mcp.json", "{}").parsed?.kind).toBe("mcp-json");
  });

  it("never throws on unknown paths", () => {
    expect(() => parse("random.txt", "whatever")).not.toThrow();
  });
});
