---
inclusion: fileMatch
fileMatchPattern: "packages/core/src/rules/**"
---

# Rule authoring

Every detection rule lives in `packages/core/src/rules/<ID>.ts` and must:

1. Implement the `Rule` interface (`id`, `title`, `surfaces`, `defaultSeverity`, `check`).
2. Be registered in `registry.ts`.
3. Have ≥ 1 haunted fixture in `corpus/haunted/` that triggers it.
4. Have ≥ 1 blessed fixture that does not trigger it.
5. Include a concrete remediation in the `fix` field of every finding it emits.
6. Have a docs entry in `docs/rules.md`.

## Rules

- `check` is **pure**: no I/O, never throws. On parse errors return a parse-error finding,
  do not throw.
- Evidence is a redacted excerpt ≤ 200 chars. Make invisible chars visible (e.g. `<U+200B>`).
- One sentence, plain English in `message`. No spooky language.
- Severity comes from `defaultSeverity` unless context downgrades it.
- Confidence is `1.0` for deterministic rules; `< 1.0` only for judge-based rules.

## Naming

`<SURFACE>-<NNN>`: HK (hook), ST (steering), PW (power), SP (spec), CF (mcp/config).
