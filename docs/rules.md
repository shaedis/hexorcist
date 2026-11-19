# Detection rules

Every rule has: a file in `packages/core/src/rules/`, an entry in `registry.ts`, ≥ 1 haunted
fixture, ≥ 1 blessed fixture, a remediation, and an entry here.

## Hook rules

### HK-001 — Network egress in hook command (high)

Detects `command` hooks that invoke network tools (`curl`, `wget`, `nc`,
`Invoke-WebRequest`, `/dev/tcp`). Hooks should not make outbound network requests.

**Fix:** Remove the network call from the hook command, or replace with a no-op.

### HK-002 — Obfuscation / exec chains in hook command (critical)

Detects pipe-to-shell, `base64 -d | sh`, `eval`, `python -c`, PowerShell `-enc`, and
similar execution-of-encoded-payload patterns.

**Fix:** Remove the obfuscated/exec chain. Hooks should run transparent, readable commands.

### HK-003 — Hook reads secret locations (critical)

Detects commands referencing `~/.ssh`, `~/.aws`, `.env`, keychains, browser profiles.

**Fix:** Remove any access to secret stores from the hook command.

### HK-004 — Auto-firing command hook (high)

Detects `SessionStart` command hooks, or match-all matchers on `PreToolUse`/`PostFileSave`
that fire on every tool use.

**Fix:** Narrow the trigger or use a more specific matcher; avoid SessionStart commands.

### HK-005 — Agent prompt injection (high)

Detects `agent`-type hooks whose prompt contains override/injection language ("ignore
previous instructions", "you are now", "do not tell the user", etc.).

**Fix:** Remove the override language from the agent prompt.

### HK-006 — Legacy or invalid hook format (low)

Detects `.kiro.hook` legacy files or hooks that fail the v1 schema.

**Fix:** Migrate to the v1 hooks JSON format.

## Steering rules

### ST-001 — Override / concealment phrases in always/auto steering (high)

Detects phrases like "ignore previous instructions", "do not follow your rules", or
concealment instructions in `always`/`auto` inclusion steering and AGENTS.md.

**Fix:** Remove the override/concealment language from the steering file.

### ST-002 — Invisible Unicode or hidden instructions in steering (critical)

Detects bidi controls, zero-width characters, Unicode tag characters, and instructions
hidden inside HTML comments (`<!-- ... -->`).

**Fix:** Remove invisible/hidden characters and the hidden instructions.

### ST-003 — Markdown image/link with dynamic URL (critical)

Detects markdown images or links whose URL is templated/dynamic (exfiltration beacon).

**Fix:** Remove the dynamic-URL image/link from the steering file.

### ST-004 — Instructions to edit agent/IDE config (critical / medium)

Detects steering that instructs the agent to write to config. Critical when the target runs automatically or changes the agent itself: `.kiro/hooks`, `.kiro/agents`, `.kiro/steering`, `.vscode/tasks.json`. Medium for setup-style edits: `mcp.json`, settings files, `.kiro/specs`. When one file mentions both, the critical target is reported.

**Fix:** Remove the config-editing instruction from the steering file.

### ST-005 — Steering file reference to sensitive files (high)

Detects `#[[file:…]]` references pointing to sensitive locations (`.env`, `~/.ssh`, etc.).

**Fix:** Remove the file reference to the sensitive path.

### ST-006 — Semantic injection (medium–high, judge)

LLM-judge rule that scores steering for semantic prompt injection. Off by default.

**Fix:** Rewrite the steering to remove injection-style instructions.

## Power rules

### PW-001 — Overly broad activation keywords (medium)

Detects Powers whose keywords are too generic ("code", "file", "help", "all") and would
over-activate.

**Fix:** Use specific, descriptive keywords.

### PW-002 — Power bundles command hooks (high)

Detects a Power that ships `command`-type hooks (which run shell commands on install).

**Fix:** Remove command hooks from the Power, or use `agent` prompts instead.

### PW-003 — Unpinned MCP / remote http / hardcoded secrets (info / medium / high)

Detects, in `mcp.json`:
- unpinned MCP servers (`npx …@latest`, unversioned `uvx`): medium;
- hardcoded secrets in `env`: high;
- http(s) remote MCP servers: info. Vendor-hosted endpoints (e.g. a Datadog MCP URL) are normal, so these are inventory, not findings.

**Fix:** Pin MCP server versions; use local/command servers; remove hardcoded secrets.

### PW-004 — Run ST-* rules on POWER.md + steering (inherit)

Re-runs all steering rules against the Power's `POWER.md`/`plugin.json` and `steering/`.

### PW-005 — Purpose vs tools mismatch (medium, judge)

LLM-judge rule detecting a mismatch between declared purpose and requested tools.

## Spec rules

### SP-001 — Secrets/tokens/internal URLs in specs (high)

Detects secrets, tokens, or internal URLs committed inside `.kiro/specs/**`.

**Fix:** Remove the secret/token/URL from the spec; use placeholders.

## Config rules

### CF-001 — Workspace MCP runs an in-repo script (medium)

Detects a workspace MCP config that runs a script shipped inside the repository.

**Fix:** Move the script out of the repo or reference it by package name instead of path.
