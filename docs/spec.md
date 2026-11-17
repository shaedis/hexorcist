# Hexorcist — product spec

Copy of the project brief. Hexorcist finds what can *possess* a Kiro agent — poisoned
steering files, malicious hooks, booby-trapped Powers — and wards the workspace so the
agent can't be turned against its user.

## Modules

| Module | What it does |
|---|---|
| **Exorcism** (`packages/core`, `packages/cli`) | Static scan of `.kiro/` (hooks, steering, specs, MCP config), `AGENTS.md`, and global `~/.kiro/{hooks,steering,powers/installed}`. Output: pretty, JSON, SARIF, HTML. |
| **Séance** (`apps/web`) | Paste a public GitHub URL of a Kiro Power → static fetch → Possession Report. |
| **Ward** (`packages/ward`) | Kiro hook scripts that block (exit code 2) writes to the agent's own config at runtime. |
| **Haunted House** (`apps/web`) | The workspace rendered as a haunted house: rooms = surfaces, ghosts = findings. Has a "boring mode". |

See `AGENTS.md` for the authoritative, detailed project instructions (file formats,
detection rules, core contracts, testing requirements, milestones).
