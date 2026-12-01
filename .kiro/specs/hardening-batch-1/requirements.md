# Requirements — hardening-batch-1

Source: LLM-judge architecture review (see chat). Goal: close the gaps in Séance and the
Power before any hosting or demo. No new detection rules in this batch.

## Context and constraints

- Working tree is already dirty (~65 entries from `git status`). Do NOT revert, reformat or
  stage files you did not touch. Only edit files listed in tasks.md.
- Do NOT run `npm publish` / `pnpm publish`, do NOT push, do NOT deploy, do NOT rewrite
  history. Committing is required: one Conventional Commit per task, staging explicit paths
  only (see tasks.md "Progress and commits").
- Document progress continuously in `.kiro/specs/hardening-batch-1/PROGRESS.md`.
- Do NOT edit `corpus/haunted/*` fixtures or `corpus/blessed/*`.
- Tests must not hit the network. Mock `fetch` / GitHub responses.
- Follow `.kiro/steering/security-voice.md` for any user-facing copy in Séance.

## R1 — Séance must never silently drop relevant files

Today `selectFiles` takes the first 60 relevant paths in tree order, and `fetchRepoFiles`
silently drops any file over `maxFileBytes`. A hook or steering file can therefore be
missed with no signal.

1. WHEN more than `maxFiles` relevant files exist, THE SYSTEM SHALL select files by priority:
   hook files (`/hooks/*.json`, `*.kiro.hook`) and `mcp.json` first, then `POWER.md`,
   `AGENTS.md`, `plugin.json`, steering `*.md`, then spec `*.md`.
2. WHEN any relevant file is not scanned (count cap, size cap, or fetch failure), THE SYSTEM
   SHALL report it through the existing INT-001 coverage path (same as the CLI scan), so the
   verdict and `coverage` field say what was skipped.
3. Priority ordering SHALL be deterministic (same repo state → same selection).

## R2 — Byte-accurate size limit

1. The per-file size check in `apps/web/server/fetch.ts` SHALL use UTF-8 byte length
   (`Buffer.byteLength`), not `string.length`.
2. Tree-listing size filter and content check SHALL agree on the same limit.

## R3 — Unambiguous ref parsing

`parseGithubUrl` takes only `parts[3]` as the ref, so `/tree/feature/x` is read as ref
`feature` with subpath `x`. Silent wrong-tree scan.

1. Decision (default, do not ask): refs containing `/` are NOT supported. Such URLs SHALL
   return a clear error ("Branch names with '/' are not supported. Use a tag, a commit SHA,
   or the default branch.") instead of guessing.
2. Existing valid URLs (`owner/repo`, `owner/repo/tree/<ref>`, `…/tree/<ref>/sub/dir`) keep
   working unchanged.

## R4 — Abuse protection for the hosted Séance endpoint

Each Séance request costs up to ~60+ GitHub API calls on a shared token. No limit exists.

1. Per-client rate limit on `/api/seance` (in-memory token bucket is acceptable for dev;
   configurable via env, defaults documented in code). Over limit → HTTP 429 with fixed text.
2. Result cache keyed by `owner/repo/ref/subpath` with a 15-minute TTL, bounded size (LRU or
   max entries). Cache hit MUST NOT call GitHub.
3. Client identity: use the socket address; do NOT trust `X-Forwarded-For` unless an env
   flag `HEXORCIST_TRUST_PROXY=1` is set.
4. Limits and TTL are unit-tested with an injected clock.

## Out of scope (do not implement)

- Power `mcp.json` pin to an unpublished npm package. Needs a user decision (publish vs local
  path). Record the open question in `power/` docs only if tasks.md says so.
- New rules, ST-004 severity split, judge changes, recall/adversarial corpus.
- Lambda/S3/CloudFront deployment.

## Acceptance

- `pnpm build && pnpm lint && pnpm typecheck && pnpm test` all pass.
- New tests cover R1–R4 (see tasks.md). No existing test removed or weakened.
- Final report lists: files changed, test counts before/after, anything skipped and why.
