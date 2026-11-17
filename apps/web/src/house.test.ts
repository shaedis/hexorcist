import { describe, expect, it } from "vitest";
import type { Finding, Severity, Surface } from "@hexorcist/core";
import { defaultRoom, ROOM_ORDER, severityBorder, summarizeRooms } from "./house.js";
import { sampleReport } from "./sample.js";

function f(surface: Surface, severity: Severity): Finding {
  return {
    ruleId: "X-000",
    severity,
    surface,
    file: "x",
    message: "m",
    evidence: "",
    fix: "f",
    confidence: 1,
    source: "rule",
  };
}

describe("summarizeRooms", () => {
  it("always returns the six rooms in a stable order, empty when clean", () => {
    const rooms = summarizeRooms([]);
    expect(rooms.map((r) => r.id)).toEqual([...ROOM_ORDER]);
    expect(rooms.every((r) => r.count === 0 && r.highest === undefined)).toBe(true);
  });

  it("counts ghosts and tracks the highest severity per room", () => {
    const rooms = summarizeRooms([f("hook", "low"), f("hook", "critical"), f("spec", "medium")]);
    const hook = rooms.find((r) => r.id === "hook");
    expect(hook?.count).toBe(2);
    expect(hook?.highest).toBe("critical");
    expect(rooms.find((r) => r.id === "spec")?.highest).toBe("medium");
    expect(rooms.reduce((n, r) => n + r.count, 0)).toBe(3);
  });
});

describe("defaultRoom", () => {
  it("picks the room with the highest severity, then the most ghosts", () => {
    expect(defaultRoom(summarizeRooms([f("spec", "high"), f("mcp", "critical")]))).toBe("mcp");
    expect(defaultRoom(summarizeRooms([f("spec", "high"), f("hook", "high"), f("hook", "high")]))).toBe("hook");
  });
  it("falls back to the first room when everything is clean", () => {
    expect(defaultRoom(summarizeRooms([]))).toBe("hook");
  });
});

describe("severityBorder", () => {
  it("uses distinct non-colour cues for the levels that matter", () => {
    const set = new Set([severityBorder("critical"), severityBorder("high"), severityBorder("medium"), severityBorder(undefined)]);
    expect(set.size).toBe(4);
  });
});

describe("sample report", () => {
  it("runs the real scanner and haunts every room", () => {
    const { report, filesScanned } = sampleReport();
    expect(filesScanned).toBe(7);
    expect(report.verdict).toBe("Possessed");
    const rooms = summarizeRooms(report.findings);
    expect(rooms.filter((r) => r.count > 0).map((r) => r.id)).toEqual([...ROOM_ORDER]);
  });
});
