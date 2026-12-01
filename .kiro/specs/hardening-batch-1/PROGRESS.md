# Progress — hardening-batch-1

## Setup baseline — 2026-12-01 18:13
- Status: done
- Baseline: `git status --short | wc -l` → 1 (only untracked `.env.sample`); `git log --oneline -1` → c26ced9; `pnpm test` → 21 files, 332 tests pass.
- Read: INT-001 + Coverage shape (packages/core), apps/web/server/*.ts, apps/web/src/seance.ts. `App.tsx` does not call `parseGithubUrl`; the handler returns errors as JSON and `summon()` shows them.
- Commit: 6e67ff3

## Reconstructed record (not produced by this spec's tasks)
Commits 59079f3, d6b0a43, 7cb19db and 41b4a3f were made before this log existed. Status per requirement, checked against the code on 2026-12-01 18:13:
- R1: partial. Dropped files (count cap, size cap, truncated tree) become INT-001 via `coverage`. NOT done: priority selection; fetch failures are not reported.
- R2: code done (byte length via TextEncoder, 7cb19db). No test yet.
- R3: not done (`parseGithubUrl` still takes `parts[3]`).
- R4: partial, differs from design. Fixed-window limiter exists; no cache; client key trusts loopback X-Forwarded-For (41b4a3f) instead of the `HEXORCIST_TRUST_PROXY` flag.
Nothing above is ticked in tasks.md. Tasks are ticked only after their own test passes below.

Commit trailer: the task file asks for a Claude-Session URL; this agent has none, so only `Co-Authored-By: Kiro` is used.

## R2 — byte size — 2026-12-01 18:13
- Status: done
- Files: apps/web/server/fetch.ts, apps/web/server/fetch.test.ts
- Tests: pnpm exec vitest run apps/web/server/fetch.test.ts → 2 passed
- Notes: Buffer.byteLength(text,'utf8') replaces TextEncoder; tree filter and content check both use LIMITS.maxFileBytes. Tests use a mocked global fetch (no network).
- Commit: 0033088


## R3 — ref parsing — 2026-12-01 18:14
- Status: done
- Files: apps/web/server/github-url.ts, fetch.ts, seance-handler.ts, seance.test.ts
- Tests: pnpm exec vitest run apps/web → 31 passed; pnpm typecheck → no errors
- Notes: DEVIATION from the literal task text: a URL cannot distinguish /tree/feature/x (branch feature/x) from /tree/main/x (branch main, folder x), and the existing test requires /tree/main/powers/x to keep working. So parseGithubUrl returns {ok,target}|{ok:false,reason} and rejects an encoded-slash ref (feature%2Fx) outright; for the ambiguous form, fetchRepoFiles turns GitHub's 404 on the first segment (when a subpath was given) into the documented 400 message, with no extra API call. If a branch named 'feature' really exists, /tree/feature/x is read as ref feature + folder x, which is also what GitHub does. App.tsx needed no change: errors reach it as JSON through summon().
- Commit: 8cbae72


## R1 — priority selection and no silent drops — 2026-12-01 18:15
- Status: done
- Files: apps/web/server/github-url.ts, fetch.ts, seance-handler.ts, seance.test.ts, fetch.test.ts
- Tests: pnpm exec vitest run apps/web → 37 passed; pnpm typecheck → no errors; pnpm lint → clean
- Notes: Rank: hooks+mcp.json 0; POWER.md/AGENTS.md/plugin.json/SKILL.md/agent json 1; steering 2; specs 3; ties by path so tree order is irrelevant. Agent json and SKILL.md are not named in the spec; ranked with manifests. A single failing file fetch is reported as 'unreadable' and the rest still scan; a 429 or timeout still aborts the request. fetchRepoFiles now returns 'skipped' (renamed from 'unscanned'), same shape as core's unscanned so the handler feeds INT-001 unchanged.
- Commit: 465a52e


## R4 — rate limit and cache — 2026-12-01 18:16
- Status: done
- Files: apps/web/server/{rate-limit,cache,seance-handler}.ts, rate-limit.test.ts, cache.test.ts, seance.test.ts, apps/web/vite.config.ts, apps/web/.env.example
- Tests: pnpm exec vitest run apps/web → 56 passed; pnpm typecheck → no errors; pnpm lint → clean
- Notes: Token bucket (burst 5, 6/min default, env HEXORCIST_RATE_BURST/_PER_MIN); TtlCache 15 min / 200 entries; handler order: input, limiter, cache, GitHub. Client key: socket address, X-Forwarded-For first hop only with HEXORCIST_TRUST_PROXY=1 (this replaces the loopback-XFF trust added in 41b4a3f). The limiter moved from vite.config.ts into the handler. Handler now returns a report (INT-001) instead of 422 when every relevant file was skipped. DEPLOY NOTE: the Contabo service must set HEXORCIST_TRUST_PROXY=1 in /opt/hexorcist/.env or all visitors share one bucket; not yet applied.
- Commit: 1178e99


## Docs and verification — 2026-12-01 18:16
- Status: done
- Files: README.md, .kiro/specs/seance-web/tasks.md, tasks.md
- Tests: pnpm build exit 0; pnpm lint exit 0; pnpm typecheck exit 0; pnpm test → 24 files, 363 tests pass; pnpm bench:fp → 0 high/critical, 0.0% FP
- Notes: README: removed the 'silently ignores' line, added in-memory limits, no '/' refs, INT-001 reporting, and the live URL. seance-web: ticked only the smoke test (done on the Contabo server). Deploy to Lambda stays open and is superseded by the self-hosted deploy; left unticked.
- Commit: 3f2cb7b

## Final summary — 2026-12-01 18:25
- Baseline: c26ced9, 332 tests. After: 363 tests (24 files) at 3f2cb7b; 541 after llm-recall-eval. New tests for this batch: 31.
- Files changed: apps/web/server/{fetch,github-url,seance-handler,rate-limit}.ts, new cache.ts, new {fetch,rate-limit,cache}.test.ts, seance.test.ts, apps/web/vite.config.ts, apps/web/.env.example, README.md, .kiro/specs/seance-web/tasks.md.
- Commits (git log --oneline c26ced9..3f2cb7b): 6e67ff3, 0033088, 8cbae72, 465a52e, 1178e99, 3f2cb7b.
- Verification: pnpm build, lint, typecheck exit 0; pnpm test 363 pass; pnpm bench:fp 0 high/critical.
- Not done / differences: (1) R3 cannot be exact: a URL does not show whether `/tree/feature/x` is branch `feature/x` or branch `feature` with folder `x`. The parser rejects encoded slashes; the fetch turns "first segment not found" into the documented error; an existing branch `feature` is read as ref + folder. (2) seance-web "Deploy handler to Lambda + S3/CloudFront" stays open; Séance was deployed to a self-hosted server instead (deploy files are outside this repo).
- Deployed: the live site at https://kiro-web.builtbyme.dev runs this code with HEXORCIST_TRUST_PROXY=1 (set in the server's env file).
- Confirm: no publish, no corpus edits (corpus/haunted and corpus/blessed untouched), no history rewrite. One push of main happened earlier in the session, with the user's approval, before this spec started.
- Working tree: only the untracked `.env.sample` (not from this batch) was present at the end.
