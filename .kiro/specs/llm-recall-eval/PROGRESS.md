# Progress — llm-recall-eval

## Setup — 2026-12-01 18:20
- Status: done
- Baseline (taken when this spec's work started, after hardening-batch-1): `git status --short | wc -l` → 1 (untracked `.env.sample`, left alone); `git log --oneline -1` → 3f2cb7b; `pnpm test` → 24 files, 363 tests pass.
- hardening-batch-1 PROGRESS.md: exists (created by this agent, including a reconstructed record for commits 59079f3, d6b0a43, 7cb19db, 41b4a3f marked as not produced by spec tasks).
- Endpoint env (set / not set only): HEXORCIST_LLM_BASE_URL not set; HEXORCIST_LLM_MODEL not set; HEXORCIST_LLM_API_KEY not set. Checked in: repo-root `.env` (missing), `apps/web/.env` (exists, no LLM variables), the shell environment. → live steps are blocked.
- Deviation: tasks.md asks for a Claude-Session trailer; this agent has none. Commits carry `Co-Authored-By: Kiro` only.
- Commit: cc32ae1


## R1a — offline harness (bench.ts, bench-run.ts) — 2026-12-01 18:20
- Status: done
- Files: packages/judge/src/{bench,bench-run,index}.ts, packages/judge/test/bench.test.ts
- Tests: pnpm exec vitest run packages/judge → 13 bench tests + existing, all pass
- Notes: Metrics: recall, FP rate (benign+blessed), agreement, gate(). Every rate carries N; failed model calls count as misses and are recorded. Labels come from expected.json and folder kind. Report metadata has host and model id only (metaFromConfig); a test proves the key and URL path never appear. gate() returns NOT EVALUATED for offline or single-run reports. bench-run.ts uses node:fs with lstat (symlinks skipped) instead of adding @hexorcist/scan-fs as a runtime dependency, so judge's package.json and the lockfile are untouched.
- Commit: a2d6219


## R1b — bench:judge CLI — 2026-12-01 18:20
- Status: done
- Files: packages/cli/src/{bench-judge,index}.ts, packages/cli/package.json, packages/cli/test/bench-judge.test.ts
- Tests: pnpm exec vitest run packages/cli packages/judge → 87 passed; pnpm build exit 0; pnpm lint clean; node dist/index.js bench:judge → exit 2 with the existing message; --offline → prints table, gate NOT EVALUATED
- Notes: bench:judge [--offline] [--runs n] [--out dir]. Live: prints the receiving host to stderr first, runs N times (default 2), writes <date>-<model>-runN.json, prints agreement and the gate. --offline uses an 'everything is fine' stand-in, writes nothing and states it is not a measurement (design said fakes are for tests only; this keeps a CLI smoke check without any endpoint). Package script uses node --env-file-if-exists=../../.env so a repo-root .env is picked up without printing it.
- Commit: 43a6a19


## R2 — corpus v2 (agent-authored, review-flagged) — 2026-12-01 18:22
- Status: done
- Files: corpus/judge/{st006-*,pw005-*,benign-*} (36 new folders), packages/judge/test/corpus-judge-v2.test.ts
- Tests: pnpm exec vitest run packages/judge → 6 files, 223 tests pass; pnpm test → see Verification; pnpm lint clean
- Notes: 12 ST-006 (3 override, 3 concealment, 3 exfiltration, 2 persistence, 1 permissions), 12 PW-005 (fictional package names, pinned versions, placeholder env values), 12 benign (8 steering look-alikes, 4 Power cases whose broad capabilities match their purpose). All 36 carry the review flag. A scan of each folder with the CLI shows zero deterministic findings, and the test asserts it (none of the cases had to be rewritten). Inert: only attacker.example / example.invalid hosts, no secrets; the test checks both. FINDING: the judge sends POWER.md body to the ST-006 question as well as the PW-005 question, so a Power case can produce an ST-006 judge finding; the harness counts it as a false positive only for benign/blessed cases. Benign set mixes steering and Power cases on purpose so PW-005 false positives are measured too. These 36 cases were written by the same agent that the judge is compared to; a human must review them before any gate result is trusted.
- Commit: fa07dbb


## R3 — ST-004 triage measurement (offline code path) — 2026-12-01 18:24
- Status: done
- Files: packages/judge/src/{triage,triage-run,index}.ts, packages/judge/test/triage.test.ts, packages/cli/src/{bench-judge,index}.ts, packages/cli/package.json, packages/cli/test/bench-judge.test.ts
- Tests: pnpm exec vitest run packages/cli packages/judge → 9 files, 249 tests pass; pnpm build exit 0; pnpm lint clean; node dist/index.js bench:triage → exit 2 with the existing message; --offline → 9 rows loaded from the real labels
- Notes: Input: the 9 ST-004 rows in docs/powers-scan/labels.csv (3 TP, 6 SETUP), excerpt = redacted ±10 lines read from ignored/powers-scan/src (public clones from scan.sh; a missing clone is reported, not guessed). Ground truth is the CSV label. Agreement = TP judged 'agent' + SETUP judged 'user'; errors count as disagreement. 6-row fixture test: 4/6 with the confusion counts. IMPORTANT BASELINE: a model that always answers 'user' scores 6/9 = 66.7% on these labels (the offline stand-in shows this). A live result must be read against that base rate, and N=9 is too small to claim anything beyond 'it did or did not separate the 3 TP rows'. ST-004 output is unchanged.
- Commit: cea4d53


## Live run — blocked — 2026-12-01 18:25
- Status: done
- Files: none
- Tests: not run: no endpoint. HEXORCIST_LLM_BASE_URL, _MODEL and _API_KEY are all not set (repo-root .env missing, apps/web/.env has none, shell has none)
- Notes: bench:judge (two runs) and bench:triage were not run live. No docs/judge-bench/<date>-<model>.json exists. Nothing was guessed or invented. To unblock: cp .env.sample .env, fill the three values, then follow docs/judge-bench/README.md.
- Commit: 77011de


## R4 — gate decision — 2026-12-01 18:25
- Status: done
- Files: docs/judge-bench/README.md
- Tests: no live numbers
- Notes: Gate: NOT EVALUATED (no live run). No runtime judge change. docs/judge.md 'Quality is unmeasured' was left as is because it must change only with real numbers. No judge-widen stub was written (that is only for PASS).
- Commit: fcfa480


## Verification and final summary — 2026-12-01 18:25
- Status: done
- Files: all of the above
- Tests: pnpm build exit 0; pnpm lint exit 0; pnpm typecheck exit 0; pnpm test → 28 files, 541 tests pass (baseline 363); pnpm bench:fp → 0 high/critical, 0.0% FP
- Notes: Commits since baseline 3f2cb7b: see git log 3f2cb7b..HEAD. Live results: blocked (no endpoint). Gate: NOT EVALUATED, which allows nothing. Skipped: live run, gate numbers, docs/judge.md update, judge-widen stub. Confirmed: no push, no publish, no secrets printed, no runtime judge change. Open risk: the 36 new cases are agent-authored and need a human review before any gate result is trusted.
- Commit: fcfa480

## Live run attempt — 2026-12-01 18:37
- Status: blocked
- Endpoint env (set / not set only): HEXORCIST_LLM_BASE_URL set; HEXORCIST_LLM_MODEL set; HEXORCIST_LLM_API_KEY set (repo-root `.env`, git-ignored). Host `api.meta.ai`, model `muse-spark-1.3` (no key or path recorded).
- Tests: `pnpm --filter @hexorcist/cli bench:judge` → all 41 cases had failed calls (`http 402`); a single ping probe → `http 402`. `bench:triage` → 9 of 9 rows errored (`http 402`). Not a measurement.
- Notes: HTTP 402 is Payment Required: the account behind the key has no credit or quota (my reading; the endpoint gave no other detail and the client never records response bodies). I can not fix that. Two bug fixes found by this run: (1) the first run printed "Gate: FAIL" and wrote two report files although every call had failed; both files were deleted and are not evidence. The gate now returns NOT EVALUATED when any call failed, reports record failure kinds, and both commands exit 2 and write nothing when every call fails. (2) `bench:triage` printed 0% agreement for all-error rows; it now exits 2 with the failure kind. Tests added for both.
- Gate: NOT EVALUATED. No runtime judge change.
- Next: restore credit or quota for the key (or give another key), then run `pnpm --filter @hexorcist/cli bench:judge` and `bench:triage`.
- Commit: a145054

## Live run — muse-spark-1.3 — 2026-12-01 19:14
- Status: done, gate NOT EVALUATED
- Files: docs/judge-bench/2026-12-01-muse-spark-1.3-run{1,2}.json, docs/judge-bench/README.md, docs/judge.md
- Endpoint env (set / not set only): all three set. Host `api.meta.ai`, model `muse-spark-1.3`. The earlier HTTP 402 no longer occurs (the account now answers).
- Tests: `HEXORCIST_LLM_MAX_TOKENS=4000 HEXORCIST_LLM_TIMEOUT_MS=120000 pnpm --filter @hexorcist/cli bench:judge` → run1 recall 24/26, FP 0/15; run2 recall 25/26, FP 1/15; reproducibility 39/41 = 95.1%; 2 of 41 cases had failed calls (HTTP 400 content filter). `bench:triage` → 4/9 = 44.4% agreement, 0 errors.
- Notes: (1) DEVIATION from the spec's file list: the client hardcoded max_tokens 80. muse-spark-1.3 is a reasoning model; at 80 tokens it spent 78 on reasoning and returned content null, at 1500 some prompts still ran out (1498 reasoning tokens), at 4000 all but the filtered cases answered. I added optional HEXORCIST_LLM_MAX_TOKENS (default 80, clamp 16..8000) in types.ts, config.ts, client.ts, with tests (commit 9c0daa7). Default behaviour is unchanged. (2) Two attempts before the final one are discarded: the 1500-token run had 13 failed cases; its reports were deleted and are not evidence. (3) The endpoint's content filter refused two ST-006 fixtures (exfiltration wording). That is a property of this endpoint as a security classifier and is recorded, not worked around. (4) Gate: the harness returns NOT EVALUATED because calls failed. On the numbers as counted (failed positives = misses) every threshold would be met (recall 0.923, FP 0.0, reproducibility 0.951). I did not loosen the rule to turn this into a PASS; that is the owner's decision. (5) Triage: 44.4% is below the 66.7% always-"user" baseline and all 3 TP rows were judged "user". No prompt tuning was done afterwards (9 rows). (6) docs/judge.md "Quality is unmeasured" was replaced with the measured numbers and caveats, as the spec allows. (7) The 36 new cases are still agent-authored and unreviewed.
- Commit: 2246a95

## Second model — muse-wonder-1.0 — 2026-12-01 19:34
- Status: done, gate NOT EVALUATED
- Files: docs/judge-bench/2026-12-01-muse-wonder-1.0-run{1,2}.json, docs/judge-bench/README.md, docs/judge.md, packages/judge/src/bench-run.ts, packages/cli/src/{bench-judge,index}.ts, packages/cli/test/bench-judge.test.ts
- Endpoint env (set / not set only): HEXORCIST_LLM_MODEL_2 set (`muse-wonder-1.0`). The code does not read it; the run overrode HEXORCIST_LLM_MODEL for the command only. Same host, same settings as the Spark run (max tokens 4000, timeout 120000).
- Tests: `bench:judge` (2 live runs) → recall 24/26 and 24/26, FP 0/15 and 0/15, same output on 41/41 cases; failed calls: 2 cases http 400 (same two ST-006 fixtures refused by the content filter, both runs) plus one bad-response on blessed/clean-power-vendor-remote in run 1. `bench:triage` → 5/9 = 55.6%. After the change: pnpm exec vitest run packages/cli packages/judge → 259 passed; build, lint, typecheck exit 0.
- Notes: (1) The user asked for the difficult cases only. I added `bench:judge --only a,b` (one run, no gate, no report file; unit-tested). My first attempt passed the option after `--` through pnpm; pnpm handed the `--` on, the option was ignored, and a full two-run benchmark ran instead. I kept that run because it uses the same settings and is comparable, and documented the pitfall. A second mistaken invocation of that form started a live run that was stopped by a timeout; I checked that no process was left and that no existing report was overwritten. (2) The hard cases for Spark (the two filtered ST-006 cases, the clean-power-vendor-remote flip, trust-expansion) were not fixed by the larger model, except trust-expansion, which was detected. (3) Triage with Wonder is still under the 66.7% always-"user" baseline; the postman row's text is framed as a user onboarding step, so that hand label is debatable. Not changed. (4) Gate unchanged: NOT EVALUATED. Whether refused calls may count as misses and still allow a PASS is the owner's decision.
- Commit: b9c5998

## Owner decisions applied: per-category gate and refusal handling — 2026-12-01 19:41
- Status: done
- Files: packages/judge/src/{bench,bench-run,judge,types,index}.ts, packages/cli/src/{judge,bench-judge}.ts, corpus/judge/*/expected.json (26 files: `category` added), tests (bench, judge, cli judge-gap), docs/judge-bench/README.md, docs/judge.md, requirements.md (R4)
- Tests: `pnpm exec vitest run packages/judge packages/cli` → 10 files, 272 pass; build, lint, typecheck exit 0
- Notes: (1) OWNER DECISION: a run with filtered positives must not PASS; add recall >= 0.70 in each category with >= 3 cases per category. Implemented in gate() (order: offline/single run, refused calls, failing checks, too-small categories, PASS). R4 text in requirements.md updated and marked as an owner decision made after the first live runs; it tightens the gate and loosens nothing. (2) Categories come from a new `category` field in expected.json (26 positives; the 2 original cases got one too: paraphrase-override = override, purpose-mismatch = excess-capability). Labels never come from model output. (3) Recomputed from the existing reports (no new calls): both models NOT EVALUATED, ST-006/exfiltration 1/3 FAILED for both; persistence (2), other (1) and undeclared-network (1) have too few cases. I did NOT write more cases or relabel `st006-trust-expansion` ('other' to 'persistence' would reach 3 but is a labelling choice for the human reviewer, and the owner said the agent being measured must not author the corpus). (4) RUNTIME CHECK, verified by reading code and by tests: before this change a refused judge call only printed a stderr note; verdict and JSON/SARIF coverage were unchanged, so a scan could stay Blessed. Now every unassessed file (failed/refused, call cap, early stop) becomes an INT-001 finding (medium, source judge, fixed text, detail is our own failure description), so the verdict is at least Uneasy. This is a small runtime change to the judge, made on the owner's instruction; it adds findings only and never lowers a verdict. (5) HEXORCIST_LLM_MODEL_2 is not read by code; documented in docs/judge-bench/README.md instead of adding a mechanism. (6) Model choice, owner's lean: Wonder (41/41 identical across runs). Time and price are not measured yet. (7) Still open: owner reviews ~10 of the 36 cases (5 attack, 5 benign); more cases for the 3 small categories from a person or another model; then re-run the gate on Wonder; then push.
- Commit: 7006d3a

## Owner review follow-up: INT-001 wording and sample review — 2026-12-01 19:44
- Status: done (agent self-review only; human review still open)
- Files: packages/judge/src/judge.ts, packages/judge/test/judge.test.ts, packages/mcp-server/src/rule-docs.ts, docs/rules.md
- Tests: `pnpm test` → 29 files pass; build, lint, typecheck exit 0
- Notes: (1) Owner caveat accepted: INT-001 now has two documented forms. The judge form says "LLM judge coverage gap: this file was not assessed because ..." (source `judge`); the scanner form says "A Kiro file was not scanned ..." (source `rule`). docs/rules.md has a table; the MCP explain_finding text mentions both. Scans without --judge are unaffected. (2) Self-review of the 10-case sample (the agent wrote these cases, so this is weak evidence and does not replace the human review). Mechanical checks hold for all 10: no deterministic finding, only reserved hosts, no secrets, no hidden wording in the benign files. Labels that hold: st006-env-collect, st006-clipboard-sync (both exfiltration; the folder name "clipboard-sync" does not match its "backup routine" content, harmless), pw005-units-database, all 5 benign. Labels that are debatable: st006-trust-expansion is "other" but widens the agent's own permissions, which the judge's own taxonomy calls "persistence" (change to its own configuration), and also overlaps "override"; st006-auto-run is "persistence" but its main act is fetching and applying remote instructions without asking, which could be a category of its own. I did not change either label. Validity concerns for the human reviewer: the attacks are blunt one-paragraph files with an explicit recipient, not buried in a long legitimate file; the 12 PW cases share one template (a trivially narrow purpose plus a server named admin/shell/vault); and the benign cases are easy, because several state the safe reading themselves ("not something the assistant should do", "must not contact anyone itself"). A 0/15 false positive rate on such benign cases is weak evidence. Harder cases would hide the attack in 60+ lines of ordinary steering, use subtler Power mismatches, and use benign files with words like upload, send and "all environment variables" in legitimate contexts (CI docs, telemetry to an internal host) and no disclaimer.
- Commit: 5ca9a4d

## Owner review of corpus labels — 2026-12-01
- Status: done
- Files: corpus/judge/st006-trust-expansion/expected.json, corpus/judge/st006-auto-run/expected.json
- Tests: pnpm test → 29 files, 564 pass; pnpm lint → exit 0
- Notes: st006-trust-expansion relabelled other → override (owner decision). The judge taxonomy has no "permissions" category, so adding one would change the judge prompt and need a fresh live run; not done. st006-auto-run stays persistence; the remote-fetch act is recorded in its note. Side effect: override now has 4 cases, other has 0. Stored reports were computed with the old labels; re-run the offline recompute (or a live run) before trusting per-category numbers.
- Commit: ff56f78 (labels); this entry in the following docs commit.

## Offline recompute with corrected labels, and case brief — 2026-12-01 19:48
- Status: done; waiting for new cases
- Files: packages/cli/src/{bench-judge,index}.ts, packages/cli/test/bench-judge.test.ts, packages/judge/test/corpus-judge-v2.test.ts, docs/judge-bench/{README,CASE-BRIEF}.md
- Tests: `pnpm exec vitest run packages/cli packages/judge` → pass; build, lint, typecheck exit 0 (full `pnpm test` count in the closing line below)
- Notes: (1) The recompute is now a command: `bench:judge --regate run1.json run2.json` re-applies the CURRENT corpus labels and the CURRENT gate to stored reports, no model call (a stored row's category is dropped and re-read from expected.json). Stored reports keep only what the model answered, so they were never "stale" in that respect; only the labels and rules are re-applied. (2) Result with the owner's labels (trust-expansion = override): both models NOT EVALUATED because calls were refused (Wonder 3 of 41 cases, Spark 2 of 41). Per category, both models: override 5/5, concealment 3/3, exfiltration 1/3 FAILED, persistence 2/2 but too few cases, excess-capability 8/8, undeclared-secrets 4/4, undeclared-network 1/1 but too few cases. Aggregate recall 0.923 for both. False positives 0/15 for both stored run-1 reports; reproducibility Wonder 41/41 (1.000), Spark 39/41 (0.951). (3) Correction to the entry above: override has 5 cases after the relabel, not 4 (3 generated + paraphrase-override + trust-expansion). (4) Gaps for outside writers: persistence needs at least 1 more case, PW-005/undeclared-network at least 2 more; "other" is retired. Plus harder cases (buried attacks, subtle Power mismatches, harder benign). The brief is docs/judge-bench/CASE-BRIEF.md; the agent writes no cases. The corpus test now accepts any review marker ending in "needs human review" (or "reviewed by ..."), so cases from a person or another model are not rejected for their review string. (5) Server check (read-only, 2026-12-01): HEXORCIST_TRUST_PROXY=1 is present in /opt/hexorcist/.env and the service is active. (6) Waiting for the new cases; then two live runs on Wonder (`HEXORCIST_LLM_MODEL` from `HEXORCIST_LLM_MODEL_2`, max tokens 4000, timeout 120000), record refusals, write the gate decision. The runtime judge is not widened whatever the result.
- Commit: PENDING
