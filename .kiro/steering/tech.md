# Tech

- Node 22+ LTS, TypeScript strict (`noUncheckedIndexedAccess`), ESM only.
- pnpm workspaces monorepo.
- `packages/core` is **pure**: `parse(string) → model → rules → Finding[]`. No fs, no network.
  All I/O lives in `cli`, `apps/web`, `mcp-server`.
- Vitest for unit/fixture tests; fast-check for property-based tests.
- Zod for schema validation (hooks v1, plugin.json, mcp.json, steering frontmatter).
- `yaml` package for frontmatter parsing. Keep `core` dependency-light.
- CLI: `commander`; output: `picocolors` (terminal), SARIF 2.1.0 (JSON), HTML.
- Web: Vite + React, plain CSS modules. WCAG AA contrast. No UI kit needing a licence check.
- Lint/format: ESLint (flat config) + Prettier. Conventional commits.
- License: Apache-2.0. Only OSI-compatible dependencies.

## Build / test commands

```bash
pnpm install
pnpm test               # vitest run
pnpm lint && pnpm typecheck
pnpm build
pnpm hexorcist scan <path>
pnpm bench:fp
```
