# Tasks — mcp-power

- [x] packages/scan-fs: safe walker (no symlinks, size/count caps, skip report) + path containment helper
- [x] Migrate the CLI scan to scan-fs (fixes symlink-following); CLI reports skipped files on stderr
- [x] packages/mcp-server: tools.ts (scan_workspace, inspect_power, explain_finding), output sanitising
- [x] packages/mcp-server: stdio server wiring with the official SDK (pinned 1.32.2)
- [x] Tests: walker (symlinks, caps), containment, tool output never contains evidence or hook names
- [x] Verified over real stdio with the SDK client: tools/list, scan, path refusal, explain
- [x] power/: POWER.md, mcp.json (pinned), steering guide
- [x] Dogfood test: power/, .kiro/hooks, .kiro/steering and AGENTS.md scan as Blessed
- [x] Docs + devlog
- [ ] (Owner decision 2026-12-01: document now, publish later. Documented in power/INSTALL.md, POWER.md and README.) Publish @hexorcist/mcp-server so the Power's `npx @hexorcist/mcp-server@0.1.0` resolves (until then the Power's server will not start)
- [ ] Install the Power in a real Kiro session and confirm Kiro loads it (not done)
- [ ] Register the MCP server in a live Kiro session and call a tool from the agent (not done; only the SDK client was used)
