# Design — hardening-batch-1

## Files in scope

- `apps/web/server/github-url.ts` — parser (R3), `selectFiles` priority (R1)
- `apps/web/server/fetch.ts` — byte size (R2), report dropped files (R1)
- `apps/web/server/seance-handler.ts` — map dropped files to INT-001 coverage; rate limit + cache wiring (R1, R4)
- `apps/web/server/rate-limit.ts` (new) — token bucket, injectable clock
- `apps/web/server/cache.ts` (new) — TTL + max-entries cache, injectable clock
- `apps/web/server/seance.test.ts` and new `rate-limit.test.ts`, `cache.test.ts`
- `apps/web/server/load-env.ts` — read new env vars only if needed
- `apps/web/.env.example` — document new env vars (no secrets)

Read first: `packages/core` INT-001 rule and the coverage type in `packages/core/src/report`
so the Séance path emits the same shape as the CLI.

## Design notes

### Priority selection (R1)
Replace the plain `.slice(0, maxFiles)` with a stable sort by priority rank, then slice.
Return `{ selected, dropped }` (dropped = relevant but over cap). Keep `selectFiles` pure.
Size-filtered files also go into `dropped` with reason `size`.

### Coverage reporting (R1)
`fetchRepoFiles` returns files plus a `skipped: {path, reason}[]`. The handler passes
skipped items into the same coverage/INT-001 structure the CLI uses. Do not invent a new
output field; reuse `coverage`.

### Byte size (R2)
`const bytes = Buffer.byteLength(text, "utf8")`. Use one constant `LIMITS.maxFileBytes` for
both the tree filter (`size`) and content check.

### Ref (R3)
In `parseGithubUrl`, if `parts.length > 4` and ref segment contains no `/`, behave as before.
Detect ambiguity: the only supported ref form is the single segment `parts[3]`. Refs with
`/` cannot be distinguished from subpaths without an API call, so reject with a typed error
(e.g. `SeanceError` 400 or a `parse` error variant the UI shows). Keep the parser pure;
return a discriminated result `{ ok: true, target } | { ok: false, reason }`.

NOTE: this changes the return type of `parseGithubUrl`. Update all callers and tests.
Alternative considered and rejected: calling `/repos/:o/:r/commits/:ref` to probe splits
(extra API calls, slower, more abuse surface).

### Rate limit (R4)
Token bucket per client key: capacity N, refill rate per minute. Clock injected as `now()`.
Key = `req.socket.remoteAddress`, or `X-Forwarded-For` first hop only when
`HEXORCIST_TRUST_PROXY=1`. Store in a `Map`, prune idle entries on access to bound memory.

### Cache (R4)
Key `owner/repo@ref:subpath` (lowercase owner/repo). Store the full report JSON, not raw
files, so no repo content is kept longer than needed. TTL 15 min, max 200 entries, evict
oldest. Cache only successful scans; never cache errors.

## Risks

- Changing `parseGithubUrl` return type can break the UI form. Update `App.tsx` error display.
- In-memory limiter and cache reset on restart and do not work across serverless instances.
  Acceptable for this batch; note in README "Known limitations" when done (Lambda is later).
- Tests must control time (injected clock), not `setTimeout` waits.
