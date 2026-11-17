# Requirements — exorcism-core

## Goal
A pure TypeScript scanner that takes parsed Kiro config files (strings in) and returns
possession-risk findings (findings out), with no filesystem or network access.

## Requirements
1. Parse all Kiro config surfaces: v1 hooks, legacy `.kiro.hook`, steering (YAML
   frontmatter), AGENTS.md, Power manifests (POWER.md + plugin.json), MCP config, specs.
2. Detect the v1 rule set: HK-001..006, ST-001..005, PW-001..005, SP-001, CF-001.
3. Parsers never throw on malformed input — they record a parse error instead.
4. Rules are pure: no I/O, never throw, return concrete findings with evidence + fix.
5. Produce a verdict (Blessed/Uneasy/Haunted/Possessed) and a monotonic possession score.
6. Output formats: JSON report and SARIF 2.1.0.
7. Property-based tests (fast-check): parser robustness, ST-002 invisible-char injection,
   monotonic score, redaction, SARIF shape, verdict purity.
8. Inert corpus: one haunted fixture per rule, blessed corpus with zero high/critical.

## Out of scope
- Filesystem walking and network fetch (lives in `cli` / `apps/web` / `mcp-server`).
- The LLM judge (ST-006, PW-005) — separate `judge` package, env-flagged.
