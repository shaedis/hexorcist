# Requirements — ward

## Goal
Runtime protection: Kiro hook scripts that block (exit code 2) an agent's attempts to modify
its own configuration, so a poisoned steering file or Power cannot persist itself.

## Requirements
1. A PreToolUse guard reads the Kiro hook JSON on stdin and exits 2 with a plain-English
   reason on stderr when a tool call would write to protected agent config.
2. Protected paths: `.kiro/{hooks,settings,steering,agents,powers}`, `AGENTS.md`,
   `.vscode/{tasks,settings,launch}.json`, `.git/hooks` (relative to the workspace root), and
   everything under the user's global `~/.kiro`.
3. Cover built-in write tools (by path), shell tools (heuristic on the command text) and MCP
   tools (path-like inputs).
4. Path handling must defeat `./`, `a/../`, absolute, backslash, and case variations.
5. The guard never throws. Unknown or empty `tool_input` is allowed by default and blocked
   when `HEXORCIST_WARD_STRICT=1`. Oversized input fails closed.
6. `hexorcist ward install` defaults to dry-run and prints a diff; writing needs `--apply`.
   It writes only `.kiro/hooks/hexorcist-ward.json` and refuses to write through a symlink.
7. `hexorcist ward check` verifies the hook file and guard script exist and are correct.
8. Ward's own hook file must scan as Blessed with Hexorcist.
9. The guard must never print file contents or scanned evidence (stderr reaches the model).

## Known limits (documented, not hidden)
- Shell detection is a heuristic, not a sandbox. Obfuscated commands can bypass it.
- Symlinks are not resolved (the guard is pure and does no filesystem access).
- If Kiro runs hooks with a `cwd` other than the workspace root, relative paths resolve wrongly.
- Unknown tools that are not matched by `write`, `shell` or `@mcp` are not guarded.
