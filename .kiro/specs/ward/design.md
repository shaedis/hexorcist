# Design — ward

```
packages/ward/src/
  guard.ts          pure: decide(payload, opts) and evaluateRaw(rawStdin, flags)
  pre-tool-use.ts   thin IO entry: read stdin (size/time bounded), call evaluateRaw, exit 0 or 2
  install.ts        pure: wardHookConfig, planInstall (create/update/unchanged + diff), checkInstalled
  index.ts          exports + guardScriptPath
```

## Payload (official: kiro.dev/docs/hooks/types, 2026-11-06)
`{ hook_event_name, cwd, session_id, tool_name, tool_input }`. See `docs/kiro-hook-payload.md`.

## Decision flow
1. Normalise every candidate path against `cwd` (collapse `.`/`..`, unify slashes, lowercase,
   expand `~`), then test it against the protected set (workspace-relative and global home).
2. Write-like tools: extract path-like keys (`path`, `file_path`, `targetFile`, ...) recursively.
3. Shell-like tools: block when the command mentions a protected path AND either redirects into
   it or uses a write verb (`mv`, `rm`, `tee`, `sed -i`, `Set-Content`, ...).
4. No decidable input: allow, unless strict mode.

## Hook file
Three PreToolUse hooks (`write`, `shell`, `@mcp` selectors) calling
`node "<abs path>/pre-tool-use.js"`. Separate entries avoid guessing multi-selector syntax and
none is a match-all matcher, so HK-004 stays quiet.

## Output channel rules
Only stderr + exit 2 reaches the model for a blocked PreToolUse. The reason is fixed text plus a
sanitised, truncated path.
