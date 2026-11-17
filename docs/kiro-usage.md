# How Hexorcist uses Kiro

Documents how Kiro's features are used in this project (for judges and the write-up).

## Specs

One Kiro spec per module under `.kiro/specs/`:

- `exorcism-core` — the pure scanner (parsers + rules + report).
- `seance-web` — the GitHub-URL Power scanner web app.
- `ward` — runtime hook blockers.
- `haunted-house-ui` — the haunted-house visualization.

Each spec follows requirements → design → tasks. Tasks are ticked off (`- [x]`) only when
tests pass.

## Steering

`.kiro/steering/` holds always-included context (`product.md`, `tech.md`, `structure.md`,
`security-voice.md`) and a conditionally-included file (`rules-authoring.md`,
`inclusion: fileMatch`, `fileMatchPattern: "packages/core/rules/**"`) that only loads when
working on rule files.

## Hooks

- `PostFileSave` on `packages/core/rules/.*\.ts` → run that rule's tests.
- `PreTaskExec` → `pnpm typecheck`.
- (Dogfood) Hexorcist's own Ward guards this repo against config tampering.

## Custom agent

`.kiro/agents/exorcist-reviewer` reviews new rules for false positives and verifies the
fixture and docs exist.

## Property-based testing

fast-check suites (AGENTS.md §9): parser robustness, ST-002 invisible-char injection,
monotonic score, redaction, SARIF validation, verdict purity.

## Powers

Hexorcist ships as a Kiro Power in `power/`.

## Surfaces

IDE for specs and UI work; CLI for hooks/Ward testing and CI.
