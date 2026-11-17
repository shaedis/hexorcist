# Ward

Ward is a set of Kiro `PreToolUse` command hooks that stop an agent from changing its own
configuration. If a poisoned steering file or Power tells the agent to add a hook or an MCP server,
Ward refuses the tool call (exit code 2) and tells the agent to ask the user.

## Install

```bash
hexorcist ward install            # dry run: prints the diff, writes nothing
hexorcist ward install --apply    # writes .kiro/hooks/hexorcist-ward.json
hexorcist ward check              # verifies the hook file and guard script
```

The hook file contains an absolute path to the built guard script, so it is machine-specific. Do not
commit it for other people; each developer runs `ward install` themselves.

## What is protected

Relative to the workspace root (the hook payload `cwd`): `.kiro/hooks`, `.kiro/settings`,
`.kiro/steering`, `.kiro/agents`, `.kiro/powers`, `AGENTS.md`, `.vscode/tasks.json`,
`.vscode/settings.json`, `.vscode/launch.json`, `.git/hooks`. Everything under the user's `~/.kiro`.
`.kiro/specs` is intentionally **not** protected, because agents write specs as normal work.
Nested `.kiro` folders (for example test fixtures under `corpus/`) are not protected either.

## How it decides

- Write tools (`write` selector, and `@mcp` tools): every path-like input is normalised (`./`, `..`,
  case, backslashes, absolute and `~` forms) and compared to the protected set.
- Shell tools (`shell` selector): blocked when the command mentions a protected path **and** redirects
  into it or uses a write verb (`mv`, `rm`, `tee`, `sed -i`, `Set-Content`, ...).
- Empty or unreadable input: allowed by default; blocked with `HEXORCIST_WARD_STRICT=1`. Oversized
  input (over 16 MB) is always blocked.
- The reason goes to stderr as fixed text plus a sanitised, truncated path. File contents are never printed.

## Limits

Ward is defence in depth, not a sandbox.

- Shell detection is a heuristic. Obfuscated or indirect commands (a script that writes the file, quote
  splitting such as `.kiro/"hooks"`, variable expansion) can get through. Read-only copies like
  `cp .kiro/hooks/a /tmp` are a false positive.
- Symlinks are not resolved. A symlink inside the workspace pointing at a protected path is not caught.
- If Kiro runs hooks from a directory other than the workspace root, relative paths resolve incorrectly.
- Tools not matched by the `write`, `shell` or `@mcp` selectors are not guarded.
- Ward only guards the agent. The user editing files in their editor is unaffected.
- Behaviour is based on Kiro documentation and a third-party capture, not yet on a live probe here
  (see `docs/kiro-hook-payload.md`).
