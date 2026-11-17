/** UI copy. Spooky tone lives here (see .kiro/steering/security-voice.md); findings stay plain. */
import type { Verdict } from "@hexorcist/core";

export interface Copy {
  title: string;
  subtitle: string;
  button: string;
  loading: string;
  verdict: Record<Verdict, string>;
  room: Record<string, string>;
  /** "No ghosts" / "1 ghost" / "3 ghosts" (plain wording in boring mode). */
  count(n: number): string;
  highest: string;
}

export const SPOOKY: Copy = {
  title: "Hexorcist Séance",
  subtitle: "Paste a Kiro Power's GitHub URL and we will ask the spirits whether it is safe to install.",
  button: "Summon report",
  loading: "Consulting the spirits…",
  verdict: {
    Blessed: "Blessed: no restless spirits found",
    Uneasy: "Uneasy: something stirs in the walls",
    Haunted: "Haunted: dangerous ghosts detected",
    Possessed: "Possessed: do not install this",
  },
  room: {
    hook: "The Hook Cellar",
    steering: "The Steering Study",
    "agents-md": "The Agents Attic",
    power: "The Power Parlour",
    spec: "The Spec Library",
    mcp: "The MCP Conservatory",
  },
  count: (n) => (n === 0 ? "No ghosts" : n === 1 ? "1 ghost" : `${n} ghosts`),
  highest: "Strongest ghost",
};

export const BORING: Copy = {
  title: "Hexorcist Power Scanner",
  subtitle: "Enter a public GitHub URL of a Kiro Power to scan it for security risks.",
  button: "Scan",
  loading: "Scanning…",
  verdict: {
    Blessed: "Verdict: Blessed (no medium or higher findings)",
    Uneasy: "Verdict: Uneasy (medium severity findings)",
    Haunted: "Verdict: Haunted (high severity findings)",
    Possessed: "Verdict: Possessed (critical severity findings)",
  },
  room: {
    hook: "Hooks",
    steering: "Steering",
    "agents-md": "AGENTS.md",
    power: "Power manifest",
    spec: "Specs",
    mcp: "MCP config",
  },
  count: (n) => (n === 0 ? "No findings" : n === 1 ? "1 finding" : `${n} findings`),
  highest: "Highest severity",
};
