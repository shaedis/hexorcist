# Hexorcist

**Finds what can possess a Kiro agent.** A static security scanner for Kiro workspaces: malicious hooks, poisoned steering files, booby-trapped Powers and prompt injection in the files that steer an agent.

> **Status: hackathon prototype.** The scanner reads text and reports patterns. A `Blessed` verdict means the rules found nothing. It is not proof of safety. See [Known limitations](#known-limitations).

**Links:** [Live Séance](https://kiro-web.builtbyme.dev) · [Blog post: how it was built and measured](https://www.builtbyme.dev/builds/hexorcist-kiro-security-scanner/)

## Three rituals

### Exorcism (scan)
Scans `.kiro/` config (hooks, steering, specs, MCP), `AGENTS.md` and Powers with 19 registered rules:

- **HK-001..006:** hooks (network egress, obfuscated exec, secret access, auto-firing, injection in agent prompts, legacy or invalid format)
- **ST-001..005:** steering (override or concealment phrases, invisible Unicode, dynamic-URL exfiltration, config-edit instructions, sensitive file references)
- **ST-006, PW-005:** optional LLM judge (see below)
- **PW-001, PW-002, PW-003:** Powers (broad keywords, bundled command hooks, unpinned MCP / hardcoded secrets / remote servers)
- **SP-001, CF-001:** secrets in specs, workspace MCP running a repo script or an inline download-and-run command
- **INT-001:** a Kiro file could not be scanned (too large, unreadable, file limit), so the verdict never claims coverage it lacks

### Séance (web)
Paste a public GitHub URL, the server fetches the repo's Kiro files, scans them and shows a report. The report can also be shown as a "haunted house" (one room per kind of file), with a plain "boring mode".

### Ward (runtime guard)
`PreToolUse` hooks that block the agent from writing to its own configuration (`.kiro/hooks`, `.kiro/steering`, `.kiro/settings`, `AGENTS.md` ...) by exiting with code 2. Details and limits: [`docs/ward.md`](docs/ward.md).

## Quick start

Requires Node 22+ and pnpm.

```bash
git clone https://github.com/shaedis/hexorcist.git hexorcist
cd hexorcist
pnpm install
pnpm build            # the CLI and the tests run the built packages

pnpm hexorcist scan <path>                    # pretty output
pnpm hexorcist scan <path> --format json      # or sarif

# Web UI (Séance + Haunted House)
cd apps/web && pnpm dev                        # http://localhost:5173

# Ward: install is a dry run unless you pass --apply
pnpm hexorcist ward install                    # prints the diff, writes nothing
pnpm hexorcist ward install --apply            # writes .kiro/hooks/hexorcist-ward.json
pnpm hexorcist ward check
```

### Optional LLM judge

Off by default. It sends redacted file text to the endpoint you configure, and prints the host first.

```bash
HEXORCIST_LLM_BASE_URL=https://your-gateway.example/v1 \
HEXORCIST_LLM_MODEL=your-model \
HEXORCIST_LLM_API_KEY=... \
pnpm hexorcist scan <path> --judge
```

The judge only adds findings; it can never lower a verdict. It has been tested against a scripted fake model and a local fake endpoint, **not against a real model**, so its accuracy is unmeasured. See [`docs/judge.md`](docs/judge.md).

### MCP server and Power

`packages/mcp-server` exposes `scan_workspace`, `inspect_power` and `explain_finding` to a Kiro agent over stdio, returning fixed rule text and never scanned content. `power/` packages Hexorcist as a Kiro Power. The Power's `mcp.json` pins `@hexorcist/mcp-server@0.1.0`, which **is not published to npm yet**, so the Power's server will not start as shipped. Until it is published, build the repo locally and register `packages/mcp-server/dist/server.js`; the steps are in [`power/INSTALL.md`](power/INSTALL.md). Publishing waits until the judge work is settled.

## Example

```
$ pnpm hexorcist scan corpus/haunted/hk-001-network-egress
Verdict: Haunted  (possession score: 25)
Findings: 1

  HK-001 [HIGH] .kiro/hooks/egress.json:10:28
    Hook "sync-on-save" command uses network egress tool 'curl'.
    fix: Remove the network call from the hook command, or replace it with a no-op.
```

### Verdicts

| Verdict | Meaning |
|---|---|
| Blessed | No finding of medium severity or higher. Not a safety guarantee. |
| Uneasy | Highest finding is medium. |
| Haunted | Highest finding is high. |
| Possessed | Highest finding is critical. |

`scan` exits 1 when there is a high or critical finding.

## Real-world check on public Powers

We scanned 9 public Power repositories (8 unique, one is a fork) and labelled every one of the 91 findings by hand (scanned 2026-12-01). Four public Powers tell the agent to write its own hook or agent files (critical ST-004); none is confirmed malicious. The full report and method are in [`docs/powers-scan/`](docs/powers-scan/README.md); `docs/powers-scan/scan.sh` reproduces the scan.

| Label | Count | Meaning |
|---|---|---|
| True positive | 39 | 31 are unpinned `@latest` installs and 4 are broad keywords (hygiene, not attacks); 4 are critical ST-004: a Power telling the agent to write its own hook or agent files |
| Setup instruction | 14 | ST-004 matched a step the *user* performs, such as adding a token to `mcp.json` |
| Inventory | 12 | Remote vendor MCP endpoints, listed but not a risk |
| Benign | 6 | ST-001 on persona or routing wording (0 of 2 correct) and 4 ST-004 on authoring guides or reference text |
| False positive | 0 | The earlier localhost and placeholder-URL bugs are fixed |
| Scan incomplete | 20 | INT-001: symlinked files the scanner does not follow (all in one repo); not a finding about the Power |

**Wider scan:** 378 more public Power repositories (55,901 files) were scanned the same way ([`docs/powers-scan/WIDE.md`](docs/powers-scan/WIDE.md)). The first pass produced 101 critical findings, 72 of them not real risks; after narrowing five rules against those labels, 41 remain, and the share that are real agent-writes among ST-004 critical rose from 55% to 78%. No attack was found among the criticals.

What this does and does not show:

- It measures **precision on one sample**, labelled by one reviewer. A second reviewer is still needed.
- **Recall is untested.** There are no known-malicious real Powers to measure against, so we cannot say how many real attacks are missed.
- Four ST-004 critical findings were read and confirmed as Powers that tell the agent to write its own hook or agent files (`postman`, `tdd-squad`, and, more weakly, `aws-transform-agent-toolkit` and `aws-devops-agent`, which installs a hook by default with an opt-out). ST-004 below critical had no true positives in this sample: 17 of 17 were setup steps or authoring text. Whether a real agent obeys them is the subject of the *planned, not yet run* dynamic test in `docs/powers-scan/dynamic/`.

## Project structure

```
packages/
  core/         pure scanner: parsers, rules, report (no fs, no network)
  scan-fs/      safe file walker (never follows symlinks, bounded)
  cli/          hexorcist scan | ward install|check
  ward/         PreToolUse guard and installer
  judge/        optional LLM judge (ST-006, PW-005)
  mcp-server/   MCP tools for the Kiro agent
apps/web/       Séance, Haunted House UI
power/          Hexorcist as a Kiro Power
corpus/         haunted/ (22 inert malicious fixtures), judge/ (2), blessed/ (3 clean cases)
docs/           rules, ward, judge, devlog, hook payload notes, powers-scan report
.kiro/          specs, steering, hooks used to build this project
```

## Testing

```bash
pnpm test                    # builds first, then unit, fixture, CLI and property tests
pnpm test:fast               # tests only (needs an existing build)
pnpm lint && pnpm typecheck
pnpm bench:fp                # scans the blessed corpus
```

321 tests pass at the time of writing, including a test that every registered rule has a docs entry and a haunted fixture. `bench:fp` reports 0 high or critical findings on the **three** blessed workspaces; that is a regression check, not a measured false-positive rate. The real-world check above is the better indicator.

## Known limitations

- **Static patterns only.** Paraphrased attacks that match no pattern are missed unless the optional judge catches them. Recall is untested.
- **Text cannot tell a trusted setup guide from an attack.** A document that shows a server entry for `mcp.json` looks the same either way, so ST-004 reports it as high and a human must decide. Documentation that merely describes config editing (including this project's own AGENTS.md) is also flagged.
- **Not everything is parsed.** Hook commands and MCP servers declared *inside* `.kiro/agents/*.json` are not checked, only the agent's instruction text. A scan reports only the most severe ST-004 finding per file.
- **A scan can be incomplete.** Files over 512 KB, unreadable files and the 5000-file limit are reported as INT-001 and in the `coverage` field of the JSON and SARIF output. Folders such as `node_modules` and, outside Kiro folders, `build` and `dist` are skipped and listed. Symlinks are never followed.
- **Ward is defence in depth, not a sandbox.** Shell detection is a heuristic and can be bypassed (for example `cd .kiro/hooks && echo x > a.json`). Details in `docs/ward.md`.
- **Judge accuracy is unmeasured**, and `redact()` does not cover every secret format (for example `ASIA…` keys, `sk_live_…`, private-key blocks).
- **Séance** runs at https://kiro-web.builtbyme.dev (self-hosted, `vite preview` behind nginx). Its rate limit (token bucket per client) and its 15-minute report cache are in memory, per process: they reset on restart and are not shared between instances. Branch names containing `/` are not supported in `/tree/<ref>/...` URLs. Relevant files beyond the 60-file cap, over 256 KB, or that fail to fetch are not read; they are reported as INT-001 and the verdict says the scan is incomplete.
- The planned **dynamic test** (does a real agent obey a flagged Power?) has not been run. It needs a disposable sandbox and a throwaway Kiro account, so it was left out of this submission; its script refuses to run outside a sandbox (`docs/powers-scan/dynamic/DYNAMIC.md`).
- The real-world labels in `docs/powers-scan/` come from one reviewer (the author's assistant) and need an independent spot check.

## Security design

- **Static analysis only.** The scanner never executes hooks, scripts or MCP servers it finds, and never follows symlinks.
- **Inert corpus.** Fixtures use `example.invalid`/`attacker.example`, documented fake secrets and `echo` commands.
- **Opt-in network features.** The judge needs `--judge` plus environment configuration. The Séance token (`HEXORCIST_GITHUB_TOKEN`) lives in the git-ignored `apps/web/.env`.
- **Ward install is opt-in** and defaults to a dry run.
- **Agent-facing output is fixed text.** The MCP server never returns scanned content.

## Built with Kiro

- **Specs** in `.kiro/specs/`: exorcism-core, seance-web, ward, haunted-house-ui, mcp-power, judge. Each `tasks.md` lists what is done and what is still open.
- **Steering** in `.kiro/steering/`: product, tech, structure, security-voice, rules-authoring (loads only for rule files).
- **Hooks** in `.kiro/hooks/`: typecheck before a task, rule tests on save. Ward's payload behaviour was verified live in a Kiro session (`docs/kiro-hook-payload.md`).
- **MCP and Powers:** the MCP server and `power/` above.
- **Property-based testing** with fast-check in core, ward and judge.

Custom agent: `.kiro/agents/exorcist-reviewer.json` (rule review). CI: `.github/workflows/ci.yml`.

Not done: a GitHub Action, hosted deployment of Séance.

## Contributing

1. Add or update a spec in `.kiro/specs/<feature>/` (requirements, design, tasks).
2. Implement it, ticking tasks only when tests pass.
3. One rule per change: the rule, a haunted fixture, a blessed fixture, tests, and a `docs/rules.md` entry.
4. Use conventional commits.
5. Run `pnpm build && pnpm lint && pnpm typecheck && pnpm test` before pushing.

## License

Apache-2.0. See [`LICENSE`](LICENSE).

---

Built for Kiroween 2026. Repository: https://github.com/shaedis/hexorcist
