# Tasks — hardening-batch-1

Rules for the implementer: tick a box only when its test passes. Do not publish or push.
Commit is allowed and expected (see "Progress and commits" below). Stop and report if a
task needs a file outside the design's list, or if a change would touch the ~65 pre-existing
uncommitted changes you did not make.

## Progress and commits (mandatory)

The master architect reviews progress from files, not chat. So:

1. **Progress log:** keep `.kiro/specs/hardening-batch-1/PROGRESS.md`. Create it in the
   Setup step. After EVERY task you finish (and before starting the next), append one entry:
   ```
   ## <task title>  — <YYYY-MM-DD HH:MM>
   - Status: done | blocked | skipped
   - Files: <paths changed>
   - Tests: <command run> → <pass/fail counts>
   - Notes: <decisions, deviations from design, anything surprising>
   - Commit: <short sha>
   ```
   Also record in it the baseline (Setup) and the final summary. Keep entries factual; no
   claims without a command result behind them.
2. **Commit per task:** one commit per completed task (or per tightly related group, max
   one R-section per commit). Use Conventional Commits, e.g. `fix(web): byte-accurate size limit`,
   `feat(web): prioritise relevant files and report skipped ones`, `feat(web): rate limit and cache /api/seance`.
   - Stage ONLY the files you changed for that task: `git add <explicit paths>`. NEVER
     `git add -A`, `git add .` or `git commit -a`. The tree has unrelated pre-existing changes.
   - Run the tests for the task before committing. Do not commit red code. If a commit
     fails tests, fix it or record "blocked" in PROGRESS.md and stop that task.
   - Commit PROGRESS.md updates together with the task's commit (or in a `docs(spec):` commit).
3. **Do not push, publish, deploy, or amend/rebase existing commits.** Create new commits only.
4. **Commit message trailers:** end each commit message with:
   ```
   Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>
   Claude-Session: <session link removed>
   ```
   (Replace the Co-Authored-By line with your own model/agent identity if it differs.)
5. If you cannot run a command (missing tool, no network), write that in PROGRESS.md as
   "not run" with the reason. Never write "pass" for a command you did not run.

## Setup
- [x] Create `.kiro/specs/hardening-batch-1/PROGRESS.md` with the template header and baseline:
  `git status --short | wc -l`, `git log --oneline -1`, `pnpm test` pass/fail counts.
  Commit it as `docs(spec): start hardening-batch-1 progress log`.
- [x] Read `packages/core` INT-001 and coverage shape; read `apps/web/server/*.ts`, `apps/web/src/App.tsx`.

## R2 — byte size
- [x] Switch per-file size check to `Buffer.byteLength(text, "utf8")` in `fetch.ts`.
- [x] Test: multi-byte file just over limit by bytes but under by chars is skipped; file under limit by bytes is kept.

## R3 — ref parsing
- [x] Change `parseGithubUrl` to return `{ ok, target } | { ok: false, reason }`; reject refs with `/`, message per requirements.
- [x] Update callers (`seance-handler.ts`, `App.tsx` error path) and existing tests.
- [x] Tests: `owner/repo`, `/tree/v1.2.0`, `/tree/abc123/sub/dir` still parse; `/tree/feature/x` returns the rejection; `..` subpath still rejected; non-github host still rejected.

## R1 — priority selection and no silent drops
- [ ] Add priority rank function (hooks + mcp.json → POWER.md/AGENTS.md/plugin.json → steering → specs) and stable sort in `selectFiles`.
- [ ] Return `{ selected, dropped }` with reasons `count` | `size`. Keep it pure.
- [ ] `fetchRepoFiles` returns `skipped` for fetch failures and size drops.
- [ ] Handler: map `dropped` + `skipped` into the INT-001 coverage structure; verdict/coverage reflect them.
- [ ] Tests: 70 relevant files with hook at position 65 in tree → hook is scanned; 3 skipped files → INT-001 present in report; selection deterministic across two runs with shuffled tree input.

## R4 — rate limit and cache
- [ ] `apps/web/server/rate-limit.ts`: token bucket, injected clock, bounded map with idle pruning. Env config with documented defaults.
- [ ] `apps/web/server/cache.ts`: TTL 15 min, max 200 entries, injected clock, caches successes only.
- [ ] Wire both into `seance-handler.ts`: limiter before any GitHub call; cache check before fetch.
- [ ] Client key: socket address; `X-Forwarded-For` only with `HEXORCIST_TRUST_PROXY=1`.
- [ ] Tests (fake clock, mocked fetch): bucket allows N then 429; refill after time; cache hit makes zero fetch calls; expired entry refetches; error response not cached; XFF ignored without flag, used with flag; map size bounded.
- [ ] `.env.example`: document new vars, no secret values.

## Docs
- [ ] README "Known limitations": Séance rate limit/cache are in-memory per process; `/` refs unsupported; remove the line "silently ignores relevant files beyond the first 60" (now reported).
- [ ] Update `.kiro/specs/seance-web/tasks.md` only for items this batch actually completes.

## Verification (must all pass before final report)
- [ ] `pnpm build`
- [ ] `pnpm lint`
- [ ] `pnpm typecheck`
- [ ] `pnpm test`
- [ ] `pnpm bench:fp` still reports 0 high/critical on blessed corpus.

## Final report (agent must include)
- Files changed (list), new tests count, before/after test totals.
- Anything not done and why.
- Commit list (`git log --oneline <baseline>..HEAD`) and confirm the working tree
  has no new uncommitted changes from this batch (`git status --short` diff vs baseline).
- Confirm: no publish, no push, no corpus edits, no history rewrite.
- Append the same summary to PROGRESS.md and commit it.
