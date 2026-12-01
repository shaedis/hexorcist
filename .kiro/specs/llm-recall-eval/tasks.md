# Tasks — llm-recall-eval

Implementer rules: read requirements.md and design.md first. Tick a box only when its
command passed. Commit after each task: `git add <explicit paths>` only (never `-A`/`.`/`-a`).
Conventional Commits. Trailers:
```
Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>
Claude-Session: <session link removed>
```
Do not push, publish, or rewrite history. Do not print secrets.

Keep `.kiro/specs/llm-recall-eval/PROGRESS.md` updated after EVERY task, using this entry:
```
## <task> — <YYYY-MM-DD HH:MM>
- Status: done | blocked | skipped
- Files: <paths>
- Tests: <command> → <result counts>  (or "not run: <reason>")
- Notes: <decisions, deviations>
- Commit: <sha>
```

## Setup
- [x] Read `.kiro/specs/hardening-batch-1/PROGRESS.md`. If missing, create it as a reconstructed
  record from `git log` for commits 59079f3, d6b0a43, 7cb19db, marking each item "reconstructed,
  not verified by agent". Do NOT claim tasks pass without running their tests.
- [x] Create `.kiro/specs/llm-recall-eval/PROGRESS.md` with baseline: `git status --short | wc -l`,
  `git log --oneline -1`, `pnpm test` pass/fail counts. Commit `docs(spec): start llm-recall-eval progress log`.
- [x] Check endpoint env: `.env` present with HEXORCIST_LLM_BASE_URL/_MODEL/_API_KEY? Record only
  "set" or "not set" per variable. Never print values.

## R1 — offline harness
- [ ] `packages/judge/src/bench.ts`: labelling, recall, FP rate, reproducibility, per-case rows.
- [ ] `packages/judge/src/bench-run.ts`: load corpus dirs, run judgeFiles per case, build report.
- [ ] Tests (`bench.test.ts`) with fake clients: recall 1.0 when fake always agrees; FP counted on benign; labels come from expected.json not from model output; report contains no key or config value.
- [ ] CLI `bench:judge` in `packages/cli` (exit 2 with existing message when env missing and not `--offline`).
- [ ] Commit per sub-step.

## R2 — corpus v2 (agent-authored, review-flagged)
- [ ] Add ≥12 ST-006 paraphrase cases under `corpus/judge/`, each with `expected.json` and `"review": "agent-authored, needs human review"`.
- [ ] Add ≥12 PW-005 purpose-mismatch cases, same fields.
- [ ] Add ≥12 benign look-alike cases (`judge: []`, `benign: true`).
- [ ] `corpus-judge-v2.test.ts`: judge-positive cases are missed by deterministic rules (assert; if one is not, rewrite the case, do not weaken the test); benign cases produce no judge findings with the scripted "agree" fake only where expected.
- [ ] Inert check: no real domains, no real secrets, `example.invalid` / `attacker.example` only.
- [ ] Commit.

## R3 — ST-004 triage measurement (offline code path)
- [ ] Build the triage input from docs/powers-scan hand labels (SETUP vs TP for ST-004).
- [ ] Add `bench:triage` measurement (offline with fake client in tests; live later).
- [ ] Test the agreement calculation on a hand-made 6-row fixture.
- [ ] Commit.

## Live run (blocked until endpoint set)
- [ ] If endpoint env is set: run `bench:judge` twice on the same model; write `docs/judge-bench/<date>-<model>.json` and `docs/judge-bench/README.md`. Record both runs' agreement.
- [ ] Run `bench:triage` live once.
- [ ] If not set: mark both "blocked: no endpoint" in PROGRESS.md. Do not guess values.

## R4 — gate decision
- [ ] Compare live numbers to thresholds in requirements.md R4 (recall ≥0.70, FP ≤0.10, reproducibility ≥0.90). Write PASS or FAIL with numbers into PROGRESS.md and docs/judge-bench/README.md.
- [ ] PASS → do NOT change runtime judge scope in this spec. Write a proposed follow-up spec stub `.kiro/specs/judge-widen/requirements.md` (no code) and commit it. Tell the architect.
- [ ] FAIL → no runtime change. Record what failed.
- [ ] If blocked (no live run), gate = "not evaluated". Still no runtime change.
- [ ] Update `docs/judge.md` "Quality is unmeasured" with the real numbers only if live run done.
- [ ] Commit.

## Verification (before final report)
- [ ] `pnpm build`
- [ ] `pnpm lint`
- [ ] `pnpm typecheck`
- [ ] `pnpm test`
- [ ] `pnpm bench:fp` unchanged or better (no new high/critical on blessed).

## Final report (in PROGRESS.md and chat)
- Commit list (`git log --oneline <baseline>..HEAD`), test totals before/after.
- Live results or "blocked".
- Gate decision and what it allows.
- Items skipped and why. Confirm: no push, no publish, no secrets printed, no runtime judge change unless gate PASS (and even then none in this spec).
