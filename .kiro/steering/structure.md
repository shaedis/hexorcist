# Structure

```
packages/
  core/      pure scanner: parsers → rules → report  (no fs/network)
    parsers/  hooks-v1, hooks-legacy, steering, power-md, plugin-json, mcp-json
    rules/    one file per rule (HK-001.., ST-001.., PW-001.., SP-001, CF-001) + registry.ts
    report/   verdict, score, sarif, json
  judge/      LLM judge adapter + redaction (optional, env-flagged)
  cli/        hexorcist scan | seance <url|path> | ward install|check
  ward/       hook scripts, exit-code-2 blocking
  mcp-server/ tools: scan_workspace, inspect_power, explain_finding
apps/web/     Séance + Haunted House UI
power/        Hexorcist packaged as a Kiro Power
action/       GitHub Action (SARIF upload)
corpus/
  haunted/    inert malicious samples + expected.json
  blessed/    benign samples (expected: no ≥ medium findings)
docs/         spec.md, devlog.md, CREDITS.md, kiro-usage.md, rules.md
```

## Purity rule

`core` never imports `node:fs`, `node:net`, or any I/O module. It takes strings and
returns findings. This keeps it trivially testable and safe to run on untrusted input.
