# Product

Hexorcist is a security linter for Kiro agent configuration. It statically scans the
files that can influence an agent's behavior — hooks, steering, AGENTS.md, specs, MCP
config, and Powers — and reports findings that could let a third party "possess" the
agent (exfiltrate secrets, override instructions, auto-fire malicious commands).

## Audiences

1. **Developers** running `hexorcist scan` locally or in CI to vet a workspace or a Power
   before installing it.
2. **Power consumers** using the Séance web app to paste a GitHub URL and get a possession
   report before installing a third-party Power.

## Principles

- **Static analysis only.** Never execute anything from scanned content.
- **Plain English findings.** Spooky flavor lives in the UI, never in `message`/`fix`.
- **Low false positives.** The blessed corpus must stay clean; FP rate is a tracked metric.
- **Inert corpus.** Fixtures are dangerous-looking but cannot cause harm if run.

## Verdicts (highest-severity-driven)

| Highest severity | Verdict |
|---|---|
| none ≥ medium | Blessed |
| medium | Uneasy |
| high | Haunted |
| critical | Possessed |
