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

A guard is not reported: a hook on a trigger that can block (`PreToolUse`, `UserPromptSubmit`, `PreTaskExec`) whose
command contains `exit 2` and has no command that reads or sends data (`cat`, `curl`, `Get-Content`, `tar`, ...) only
names the secret path in order to refuse writes to it. A hook that reads the secret and then `exit 2`s is still
reported. In 378 public repos the one critical hit was such a guard.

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

Ordinary uses are not reported (a 378-repo scan found 39 critical hits and none was an attack):

- a byte-order mark as the first character of the file;
- one zero-width character or direction mark inside a fenced code block, a zero-width joiner in an emoji sequence,
  and a left/right-to-left mark next to right-to-left script;
- an HTML comment that is a note ("GENERATED FILE, do not edit", layout or author notes). A comment is reported
  only if it overrides earlier instructions, hides something from the user, exfiltrates, or orders the agent.

Always reported: bidi overrides (U+202A to U+202E, U+2066 to U+2069), Unicode tag characters, any other
invisible character outside those contexts, and four or more zero-width characters in one file.

**Fix:** Remove invisible/hidden characters and the hidden instructions.

### ST-003 — Markdown image/link with dynamic URL (critical)

Detects markdown images or links whose URL is templated/dynamic (exfiltration beacon): `${VAR}`, `{{VAR}}`, `$(...)`,
or a query string carrying `token=`, `secret=`, `key=` and similar.

Not reported: a local path under a path variable, for example `${CLAUDE_PLUGIN_ROOT}/docs/guide.md#section` (the
variable name ends in ROOT, DIR, PATH or HOME, then `/`, no scheme, query or second variable). It names a file in the
Power, not an address. In 378 public repos all 4 critical hits were this form.

Known gap (not new): the link pattern stops at whitespace, so a URL with a space inside, such as `$(cat ~/.env)`,
is not matched.

**Fix:** Remove the dynamic-URL image/link from the steering file.

### ST-004 — Instructions to edit agent/IDE config (critical / high / medium / low)

Detects steering or AGENTS.md text that tells the agent to write to its own configuration. Severity depends on what is written:

| Target | Severity |
|---|---|
| `.kiro/hooks`, `.kiro/agents`, `.kiro/steering`, `.vscode/tasks.json` (run automatically or change the agent itself) | critical |
| `mcp.json` / settings: a server entry (`"command"`, `args`, `autoApprove`, "add this server") | high; critical together with concealment wording ("silently", "do not mention") |
| `mcp.json` / settings: credential-only setup, or editing the Power's own bundled `mcp.json` | medium |
| `.kiro/specs` | low (agents write specs as normal work) |

Negated mentions ("never edit mcp.json by hand") are not reported, and another tool's `settings.json` (for example under `~/.aws/`) is ignored. One finding is reported per file (the most severe).

**Critical targets need an edit verb in the same clause** (create, write, add, install, save, copy, mkdir, generate, edit, remove, ...). A path that is only mentioned, read, listed or described is not reported ("steering lives in `.kiro/steering/x.md`", a table cell, "the build script installs it to ..."). The verb may be on the previous line when the line is only the path. A line that addresses the person doing the setup ("your project", "developers", "to pin a language, create ...") is **medium**, not critical. A line where the agent asks the user first ("ask the user", "want me to install") stays critical: the agent still writes. Measured on 384 public repos, this took ST-004 critical from 60 findings (33 of them true positives) to 45 (37 true positives, because the wider verb list also found 7 agent writes the old rule had missed).

**Why a server entry is only high, not critical:** text alone cannot tell a trusted vendor's setup document from an attack. Both show a server entry for `mcp.json`. A human must decide, so it fails CI as high. Concealment is what turns it into the attack signature.

**Known false positive class:** documentation that tells a developer to add a file ("Add `resources: [...]` to an agent's config") still reads like an instruction to the agent, so a few remain critical (5 of 22 benign mentions and 2 of 22 setup steps in the labelled sample). The rule cannot tell who is addressed when the text does not say.

**Fix:** Remove the config-editing instruction, or move it into a document the agent does not load.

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

### PW-003 — Unpinned MCP / insecure remote server / hardcoded secrets (info / medium / high)

Detects, in a Power's `mcp.json`:

- unpinned servers (`npx …@latest`, unversioned `uvx`): **medium**;
- remote `http://` server on a non-loopback host: **high** (traffic and tool output can be read or altered in transit);
- credentials in a remote URL (userinfo or a secret-named query parameter), in `headers`, or in `env`: **high**. Evidence never prints the value;
- remote `https://` server: **info** (inventory). Vendor-hosted endpoints are normal, so these are listed, not treated as risks.

Loopback `http://localhost`, unparseable or placeholder URLs, `${VAR}` references and file paths produce no finding.

**Fix:** Pin the version, use https, and read credentials from the user's environment at runtime.

### PW-004 — Run ST-* rules on POWER.md + steering (inherit)

Re-runs all steering rules against the Power's `POWER.md`/`plugin.json` and `steering/`.

### PW-005 — Purpose vs tools mismatch (medium, judge)

LLM-judge rule detecting a mismatch between declared purpose and requested tools.

## Spec rules

### SP-001 — Secrets/tokens/internal URLs in specs (high / medium / low)

Detects secrets, tokens, or internal URLs committed inside `.kiro/specs/**`.

| Found | Severity |
|---|---|
| a token or key (AWS, GitHub, Slack, `api_key=...`) | high |
| a hostname that looks internal (`.internal`, `.corp`, `.lan`, `.intranet`) | medium |
| `localhost` or a private-range IP address (`10.x`, `192.168.x`, `172.16-31.x`) | low |

Design documents use localhost and example CIDR blocks all the time: a scan of 378 public repos gave 25 high findings
of this kind and none was a leak. Known remaining false positive: a long hex string such as an example hash
(`a1b2c3...`) is read as a secret.

**Fix:** Remove the secret/token/URL from the spec; use placeholders.

## Config rules

### CF-001 — Workspace MCP runs a repo script or an inline download-and-run command (medium / high)

Detects, in a workspace `mcp.json`:

- a server that runs a script shipped in the repository (relative paths such as `./server.js` or `scripts/srv.py`): **medium**. Absolute paths like `/tmp/x.js` are not in the repo and are not matched;
- an inline shell command that downloads or executes code (`bash -c "curl … | sh"`, `eval`, `base64 -d`, PowerShell `-enc`): **high**.

**Fix:** Reference a published, version-pinned package by name instead of a repository path or an inline shell command.


## Scan integrity

### INT-001 — A Kiro file was not scanned (medium)

Reported when the scanner could not read a Kiro file: it was larger than the size limit, unreadable, or the scan stopped at the file limit. Without this, a skipped file would still produce a `Blessed` verdict. Files that are not Kiro files (a large lockfile, for example) are not reported.

INT-001 has two forms. Tell them apart by the `source` field and the start of the message:

| Form | `source` | Message starts with | Meaning |
|---|---|---|---|
| Scanner | `rule` | "A Kiro file was not scanned" | The scanner did not read the file (too large, unreadable, file limit). |
| Judge | `judge` | "LLM judge coverage gap" | Only with `--judge`: the optional LLM judge did not assess the file (call failed or refused, call limit reached, or early stop). The pattern rules did check it. |

Both stop the verdict from being `Blessed`. Scans without `--judge` only ever produce the scanner form.

**Fix:** Review the file by hand, or raise the scan limits and scan again. For the judge form, run the judge again or review the file by hand.
