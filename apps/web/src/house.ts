/** Pure helpers for the Haunted House view. */
import type { Finding, Severity } from "@hexorcist/core";

/** Stable room order. Each surface from the core model gets exactly one room. */
export const ROOM_ORDER = ["hook", "steering", "agents-md", "power", "spec", "mcp"] as const;
export type RoomId = (typeof ROOM_ORDER)[number];

const RANK: Record<Severity, number> = { info: 0, low: 1, medium: 2, high: 3, critical: 4 };

export interface RoomSummary {
  id: RoomId;
  count: number;
  highest: Severity | undefined;
  findings: Finding[];
}

export function summarizeRooms(findings: readonly Finding[]): RoomSummary[] {
  return ROOM_ORDER.map((id) => {
    const inRoom = findings.filter((f) => f.surface === id);
    let highest: Severity | undefined;
    for (const f of inRoom) if (highest === undefined || RANK[f.severity] > RANK[highest]) highest = f.severity;
    return { id, count: inRoom.length, highest, findings: inRoom };
  });
}

/** The most haunted room (highest severity, then most ghosts), or the first room if all are empty. */
export function defaultRoom(rooms: readonly RoomSummary[]): RoomId {
  let best: RoomSummary | undefined;
  for (const r of rooms) {
    if (r.count === 0) continue;
    if (
      best === undefined ||
      RANK[r.highest ?? "info"] > RANK[best.highest ?? "info"] ||
      (r.highest === best.highest && r.count > best.count)
    ) {
      best = r;
    }
  }
  return (best ?? rooms[0])?.id ?? "hook";
}

/** Border style per severity: a non-colour cue that backs up the text label. */
export function severityBorder(s: Severity | undefined): "double" | "solid" | "dashed" | "dotted" {
  if (s === "critical") return "double";
  if (s === "high") return "solid";
  if (s === "medium") return "dashed";
  return "dotted";
}
