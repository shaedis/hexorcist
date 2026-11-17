# Kiro hook payload (PreToolUse)

Status: **captured live** on 2026-11-12 in a Kiro CLI session on this machine (see "Live capture"),
plus documentation research. Items marked "not verified" were not exercised.

## Stdin JSON

Official (https://kiro.dev/docs/hooks/types/, page updated 2026-11-06), for Pre/Post Tool Use:

```json
{
  "hook_event_name": "PreToolUse",
  "cwd": "/current/working/directory",
  "session_id": "abc123-def456-789",
  "tool_name": "mcp_postgres_query",
  "tool_input": { "sql": "SELECT 1;" }
}
```

- Field names are snake_case. MCP tools use the sanitized id `mcp_<server>_<tool>`.
- `SessionStart` payload has only `hook_event_name`, `cwd`, `session_id`.

## Matchers

`matcher` for tool hooks accepts an exact tool id, a category (`read`, `write`, `shell`, `web`,
`spec`), or a source selector (`@mcp`, `@powers`, `@builtin`, `@<server>`, `@<server>/<tool>`), or
a regex against the tool id. Blank matches every tool.

## Exit codes and output

- Exit 2 blocks (AGENTS.md section 7). Third-party measurement
  (https://awslabs.github.io/aidlc-workflows/reference/kiro-ide-hook-payload/, Kiro IDE 1.1.14):
  the reason must be on **stderr** with exit 2. Reason on stdout, exit 1, or a JSON
  `permissionDecision: "deny"` on stdout did **not** block.
- `SessionStart` stdout (exit 0) is added to the agent context. Never print scanned evidence there.

## Known variability (third-party captures, not verified here)

- Tool ids seen: `fs_write`, `fs_append`, `str_replace`, `execute_bash`, `execute_pwsh`.
- `tool_input` shapes seen: `fs_write` `{path, text}`; shell `{command, cwd, run_in_background, timeout}`.
- Some builds delivered **empty** `tool_input` for some events. Ward therefore has an explicit
  "cannot decide" policy (`HEXORCIST_WARD_STRICT=1` blocks, default allows).
- Legacy `.kiro.hook` files were reported as silently inert on Kiro IDE 1.x. HK-006 should say so.

## Live capture (Kiro CLI, 2026-11-12)

A temporary `PreToolUse` hook with `cat > file` captured these (session id shortened):

```json
{"session_id":"sess_…","hook_event_name":"PreToolUse","cwd":"/Users/me/proj","tool_name":"fs_write","tool_input":{"path":"/Users/me/proj/probe-target.txt","text":"probe write\n"}}
{"session_id":"sess_…","hook_event_name":"PreToolUse","cwd":"/Users/me/proj","tool_name":"execute_bash","tool_input":{"command":"ls -la","description":"…","cwd":null,"run_in_background":false,"timeout":null}}
```

Verified:
- Matcher `write` fires for `fs_write`; matcher `shell` fires for `execute_bash`. Hooks added mid-session
  took effect immediately (no restart).
- `cwd` is the workspace root. `fs_write.tool_input.path` is **absolute**.
- A hook that prints to stderr and exits 2 **blocks** the call. The model receives the stderr text
  inside a "Tool ... was intercepted by PreToolUse hooks" message that says the tool was not executed.
- The `write` category also matched `delete_file`.
- A `write`-only hook does not stop the same change made through a shell command, which is why Ward
  installs a `shell` hook as well.

Not verified: the `@mcp` selector, the shape of `str_replace` / `fs_append` / MCP tool inputs,
Kiro IDE behaviour (this capture is the CLI), and behaviour with `cwd` set to a subdirectory.

## Probe (to repeat or extend)

Save as `.kiro/hooks/probe.json`, trigger one write and one shell command in a Kiro session,
then **delete the hook**. The captured file can contain file contents, so keep it out of git.

```json
{
  "version": "v1",
  "hooks": [
    {
      "name": "probe-payload",
      "trigger": "PreToolUse",
      "matcher": "write",
      "action": { "type": "command", "command": "cat > /tmp/hexorcist-payload.json" }
    }
  ]
}
```

Then replace the "Status" line above with the observed shape.
