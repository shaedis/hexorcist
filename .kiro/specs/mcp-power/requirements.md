# Requirements — mcp-power

## Goal
Expose Hexorcist to the Kiro agent as an MCP server, and package it as a Kiro Power (`power/`).

## Requirements
1. `packages/scan-fs` provides a safe file walker shared by the CLI and the MCP server: it never
   follows symlinks, skips oversized files, caps the file count, and reports what it skipped.
2. `packages/mcp-server` (stdio) exposes `scan_workspace`, `inspect_power`, `explain_finding`.
3. Tools may only read inside the server's working directory or `~/.kiro/powers/installed`
   (after resolving real paths). Anything else is refused.
4. **Tool output is untrusted-to-trusted risk**: it enters the agent's context. Output contains only
   fixed rule text, severities, counts and sanitised locations. Never evidence, never hook names,
   never file contents.
5. Static analysis only: no scanned content is executed, imported or fetched.
6. `power/` contains POWER.md, an `mcp.json` with a pinned server version, and a steering guide.
   The Power must scan as Blessed with Hexorcist itself.

## Out of scope
- Publishing to npm (the Power's pinned `npx` package is not published yet).
- Network fetch of remote Powers (that is Séance).
