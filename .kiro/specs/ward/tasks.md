# Tasks — ward

- [x] Task 0: research the PreToolUse payload from official docs; record in docs/kiro-hook-payload.md
- [x] Task 0b: capture a live payload with the probe hook on this machine (done 2026-11-12, Kiro CLI)
- [x] Scaffold packages/ward
- [x] guard.ts: path normalisation + protected set
- [x] guard.ts: write-tool, shell-heuristic and MCP handling; strict mode; evaluateRaw
- [x] pre-tool-use.ts entry with bounded stdin
- [x] install.ts: planInstall / checkInstalled
- [x] CLI: `hexorcist ward install [--apply]` and `ward check`
- [x] Tests: guard unit + fast-check properties, install, dogfood scan of generated hook
- [x] Docs: rules/limits in docs/ward.md; devlog
- [x] Verify the matcher selectors (`write`, `shell`) fire in a live Kiro session; `@mcp` still unverified
- [ ] Later: SessionStart summary hook (counts only, never evidence), PostFileSave alert
