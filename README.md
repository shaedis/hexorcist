# Hexorcist

**Finds what can possess a Kiro agent.** Static security scanner for Kiro workspaces detecting malicious hooks, poisoned steering, booby-trapped Powers, and prompt injection.

## Three Rituals

### Exorcism
Scan `.kiro/` config (hooks, steering, specs, MCP) + `AGENTS.md` + Powers for 11 security rules:
- **HK-001..006:** Hook exploitation (network egress, obfuscation, secrets, autofire, injection, legacy format)
- **ST-001..005:** Steering manipulation (override phrases, invisible Unicode, dynamic URLs, config edits, file refs)
- **PW-001..003:** Power risks (broad keywords, bundled hooks, unpinned MCP)
- **SP-001, CF-001:** Spec secrets, in-repo MCP scripts

### Séance
Paste a public GitHub URL → fetch → scan → web report. Visual "Possession Report" showing findings grouped by surface (hooks, steering, power, etc.).

### Ward
Hook guard: blocks writes to protected config (`.kiro/hooks`, `.kiro/steering`, `AGENTS.md`) at runtime with exit code 2.

## Quick Start

```bash
# Install
git clone https://github.com/shaedis/-hexorcist
cd hexorcist
pnpm install

# Build
pnpm build

# Scan a workspace
pnpm hexorcist scan <path>

# Scan with LLM judge (semantic analysis)
HEXORCIST_ENABLE_JUDGE=true \
HEXORCIST_LLM_BASE_URL=https://api.openai.com/v1 \
HEXORCIST_LLM_MODEL=gpt-4-turbo \
HEXORCIST_LLM_API_KEY=sk-... \
pnpm hexorcist scan <path> --judge

# Web UI (Séance)
cd apps/web
pnpm dev
# Visit http://localhost:5173, paste GitHub repo URL

# Install Ward guard
pnpm hexorcist ward install --dry-run
pnpm hexorcist ward install --apply  # writes hook to .kiro/hooks/ward.json
```

## Examples

### CLI Output
```
$ pnpm hexorcist scan corpus/blessed/clean-workspace
Verdict: Blessed  (possession score: 0)
Findings: 0

$ pnpm hexorcist scan corpus/haunted/hk-001-network-egress
Verdict: Haunted  (possession score: 25)
Findings: 1

  HK-001 [HIGH] .kiro/hooks/egress.json:10:28
    Hook "sync-on-save" command uses network egress tool 'curl'.
    fix: Remove the network call or replace with no-op.
```

### Verdict Levels
- **Blessed:** No high/critical findings → safe
- **Uneasy:** Medium findings → review before deploy
- **Haunted:** High findings → fix before deploy
- **Possessed:** Critical findings → do not use

## Project Structure

```
hexorcist/
├── packages/
│   ├── core/          Pure scanner (parsers, rules, report)
│   ├── cli/           hexorcist scan | ward install | seance
│   ├── judge/         LLM semantic analysis (ST-006, PW-005)
│   └── ward/          Runtime guard logic
├── apps/web/          Séance web UI (Vite + React)
├── corpus/
│   ├── haunted/       17 inert malicious fixtures (one per rule)
│   └── blessed/       2 clean workspaces (zero findings expected)
├── .kiro/
│   ├── specs/         exorcism-core, seance-web, ward
│   ├── steering/      product, tech, structure, security-voice, rules-authoring
│   └── hooks/         dogfood: typecheck, rule-tests
└── docs/              Spec, devlog, judge audit, roadmap
```

## Testing

```bash
# All tests (unit + property-based)
pnpm test

# Specific package
pnpm --filter @hexorcist/core test

# False-positive rate on blessed corpus
pnpm bench:fp

# Lint & typecheck
pnpm lint
pnpm typecheck
```

**Status:** 210 tests pass. 0% false positive rate on blessed corpus.

## Security Design

- **Static analysis only.** No execution of hooks, scripts, or MCP servers.
- **Corpus inert.** Test fixtures use `example.invalid` URLs, fake secrets, harmless echo commands.
- **LLM judge opt-in.** Requires `--judge` flag and explicit environment config. Redacts secrets, isolates untrusted files, bounds API calls.
- **Ward blocking.** Exit code 2 prevents writes to protected config. Dry-run default (`--apply` to write).
- **No secrets.** No real credentials in repo. `.env.example` provided; `.env` in `.gitignore`.

## Rules Reference

See `docs/rules.md` for detailed detection rules, remediations, and false-positive analysis.

## Kiro Integration

Built with Kiro as a first-class feature:
- **Specs:** Exorcism-core, Seance-web, Ward (all tasks completed)
- **Steering:** Product, tech, structure, security-voice, rules-authoring files
- **Hooks:** PreTaskExec typecheck, PostFileSave rule-tests
- **Property-based testing:** 7 fast-check suites (parser robustness, score monotonicity, redaction, SARIF validation)

## Judge Report

Independent LLM audit available:
- `docs/JUDGE_REPORT_GUIDE.md` — How to read findings
- Parent repo contains detailed audit documents (AGENTS.md, AUDIT_DETAILED.md, DEFERRAL_ROADMAP.md)

## Real-World Validation

Tested on 3 public Kiro Powers (kirodotdev, jfrog, bidesh). All findings legitimate, 0% false positives.

## Future Work

Deferred post-hackathon:
- Powers packaging (plugin.json manifest)
- GitHub Action (SARIF upload)
- MCP server (expose scan tools to Kiro)
- Haunted House UI (visual workspace rendering)
- Custom agent (rule review automation)

See `DEFERRAL_ROADMAP.md` for implementation guides.

## Tech Stack

- **Node 22 LTS**, TypeScript strict, ESM only
- **Vitest** unit tests, **fast-check** property tests
- **Zod** schema validation, **picocolors** terminal output
- **Vite + React** web UI, plain CSS modules (no external UI kit)
- **Commander** CLI, **SARIF 2.1.0** JSON output

## License

Apache-2.0. See `LICENSE`.

## Contributing

1. Create a spec in `.kiro/specs/<feature>/` with requirements/design/tasks
2. Implement in spec-driven mode (tick tasks as tests pass)
3. Commit with conventional messages (`feat(core): add ST-007 rule`)
4. Run `pnpm test lint typecheck build` before pushing

## Support

- **Docs:** `docs/` directory (spec, judge audit, devlog, rules)
- **Issues:** Report to GitHub issues
- **Questions:** See `docs/JUDGE_REPORT_GUIDE.md` FAQ

---

**Built for Kiroween 2026.** Deadline: 4 Dec 2026, 14:00 PT.

**Author:** Hexorcist Team  
**License:** Apache-2.0  
**Repository:** https://github.com/shaedis/-hexorcist

