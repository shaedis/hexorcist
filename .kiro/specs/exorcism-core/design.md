# Design — exorcism-core

## Architecture
`parse(path, content) -> ParsedFile` dispatches by path to a surface-specific parser.
`scan(ParsedFile[], ctx) -> ScanResult` runs every rule whose `surfaces` include the
file's surface, then performs cross-file orchestration (PW-002, PW-003, PW-004).

## Key types
- `ParsedFile { surface, path, content, parsed?: ParsedContent, parseError? }`
- `Finding { ruleId, severity, surface, file, line?, column?, message, evidence, fix, confidence, source }`
- `Rule { id, title, surfaces, defaultSeverity, check(input, ctx) }`
- `ScanResult { findings, verdict, score }`

## Purity
`core` imports only `node:`-free, I/O-free modules (`zod`, `yaml`). It never imports
`node:fs` or `node:net`. All file/network access is in `cli`, `apps/web`, `mcp-server`.

## Verdict + score
- Verdict is a pure function of the highest severity.
- Score is monotonic: each finding adds a severity-weighted value (× confidence),
  clamped to 100, so adding a finding never lowers the score.

## Cross-file orchestration (in scan.ts)
- PW-002: a Power manifest triggers a search of sibling hook files for command hooks.
- PW-003: when a Power manifest is present, the unpinned-MCP rule runs on bundled mcp.json.
- PW-004: ST-* rules re-run on each POWER.md body treated as `always` steering.

## Output
- `toSarif(findings, rules)` -> SARIF 2.1.0 report (rules + results).
- `toJsonReport(...)` -> stable JSON with verdict, score, summary, findings.
