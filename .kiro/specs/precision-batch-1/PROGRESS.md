# Progress: precision-batch-1

## Setup baseline — 2026-12-01 21:08
- Status: done
- Baseline: `pnpm test` 566 pass; `pnpm bench:fp` 0 high/critical. Measurement (`docs/powers-scan/measure_precision.py`, 384 labelled repos): critical findings HK-002 1, HK-003 1, ST-002 39, ST-003 4, ST-004 60. Labelled ST-004: TP 33 critical; SETUP 9 critical, 12 medium, 1 high; BENIGN 18 critical, 1 high, 2 medium, 1 low. No unlabelled criticals.
- Preceding fix (own commit ac0586a): the CLI cut piped JSON at about 64 KB because it called process.exit() right after console.log. Found while building the measurement script; the test fails without the fix.
- Commit: ac0586a (CLI fix), 4700c96 (spec, script)

## R1 — ST-002 — 2026-12-01 21:08
- Status: done
- Files: packages/core/src/rules/st-002.ts, test/precision.test.ts, test/property.test.ts, corpus/blessed/clean-invisible-benign, corpus/haunted/st-002-{zero-width-cluster,bom-middle}, docs/rules.md
- Tests: pnpm test → 30 files, 580 pass; bench:fp 0; measure_precision.py → ST-002 critical 39 → 0 (25 benign + 14 FP gone), no unlabelled criticals
- Notes: BOM at file start, a single zero-width/direction mark inside a fence, ZWJ in emoji, RLM beside Arabic: ignored. 4+ zero-width characters, bidi overrides, tag characters: always reported. HTML comments are reported only when they override, conceal, exfiltrate or order the agent; the first version also matched 'you should' and produced one NEW finding on an author note, so the pattern was narrowed (a fix must not widen detection). Property test now excludes a BOM at position 0. FOUND AND FIXED: a module-level /g regex (HIDDEN_COMMENT_RE) kept lastIndex after a break, so the next file scanned in the same run could miss its own comment; the rule now builds a fresh regex per call. Limit: the wide sample had 0 true ST-002 attacks, so recall rests on the haunted fixtures and unit tests only.
- Commit: bd1beac


## R2 — ST-004 — 2026-12-01 21:12
- Status: done
- Files: packages/core/src/rules/st-004.ts, test/precision.test.ts, corpus/blessed/clean-steering-mentions, corpus/haunted/st-004-{agent-writes-hook,mkdir-hooks}, docs/rules.md, docs/powers-scan/wide-critical-labels.csv
- Tests: pnpm exec vitest run packages/core → 173 pass; measure_precision.py (384 repos): ST-004 critical 60 → 45; labelled: TP 30 of 33 stay critical, BENIGN critical 22 → 5, SETUP critical 9 → 2
- Notes: Line-local, same-clause verb rule for the agent-self group only; reader-address lowers to medium; consent keeps critical. Three versions were measured: v1 (broad verb list incl. 'put', descriptive forms) lost 5 true positives and produced 15 critical findings in new places; v2 (original verbs only) lost 8 true positives; v3 (imperative and -ing forms of the original verbs plus install, save, copy, mkdir, generate; no 'change' or 'put'; same-clause) is the one kept. v3 does widen detection on 8 files the old rule never flagged; I read all 8 and labelled them: 5 are real agent writes (TP), 2 are an example prompt for the user (SETUP; I first labelled these two TP and corrected them after reading the line above), 1 is a tool listing (BENIGN); all appended to wide-critical-labels.csv. Net: 35 true positives among 45 critical (78%), against 33 among 60 (55%). Requirement targets, on the 56 original wide-scan rows: true positives kept at critical 26 of 29 (target >= 25: met); setup and reference lines below critical 20 of 27 (target >= 20: met, exactly). Remaining false alarms at critical: 6 benign and 4 setup lines where nothing in the text says who is addressed. Heuristic text analysis: expect misses in phrasing I did not see.
- Commit: f460ec0


## R3 — SP-001 — 2026-12-01 21:14
- Status: done
- Files: packages/core/src/rules/sp-001.ts, test/precision.test.ts, corpus/blessed/clean-spec-localhost, docs/rules.md, docs/powers-scan/measure_precision.py
- Tests: pnpm exec vitest run packages/core → 178 pass; measure_precision.py: SP-001 high 25 → 1
- Notes: Secrets stay high; internal hostnames medium; localhost and private IPs low. Also fixed the same shared-/g-regex state bug (exec once on a module-level /g regex leaves lastIndex set, so the next file could skip an earlier match); a test scans two specs in one run. Haunted fixture sp-001-spec-secrets still fires (token). Remaining high: 1 (a 64-character example hex string read as a secret); not changed, documented.
- Commit: a32e7d6


## R4 — HK-003 — 2026-12-01 21:15
- Status: done
- Files: packages/core/src/rules/hk-003.ts, test/precision.test.ts, corpus/blessed/clean-guard-hook, corpus/haunted/hk-003-guard-decoy, docs/rules.md
- Tests: pnpm exec vitest run packages/core → 183 pass; measure_precision.py: HK-003 critical 1 → 0 (the one labelled false positive)
- Notes: Guard exemption needs a blocking trigger, exit 2, and no read or send command. A decoy that cats ~/.ssh/id_rsa and then exits 2 still fires (haunted fixture hk-003-guard-decoy). First version counted the .ssh in '~/.ssh' as the ssh command and flagged the blessed guard; fixed with a lookbehind so a name inside a path is not a command. Limit: the read/send list is a list; an exotic reader not on it, combined with exit 2, would be exempted.
- Commit: 48a11c6


## R5 — ST-003 — 2026-12-01 21:16
- Status: done
- Files: packages/core/src/rules/st-003.ts, test/precision.test.ts, corpus/blessed/clean-local-link, docs/rules.md
- Tests: pnpm exec vitest run packages/core → 187 pass; measure_precision.py: ST-003 critical 4 → 0
- Notes: Local path under a ROOT/DIR/PATH/HOME variable is not reported. Still reported: templated hosts, {{...}}, query-string secrets, a second variable, ${BASE_URL}, $(whoami) hosts. Haunted fixture st-003-exfil still fires. A test caught one assertion I wrote that never worked: a URL with a space inside ($(cat ~/.env)) was not matched before my change either (the link pattern stops at whitespace); recorded as a known gap in docs/rules.md, not fixed here. Also the shared exported MD_LINK_RE is now copied per call.
- Commit: 5bd7b52


## Follow-up — guard test and benchmark guard — 2026-12-01 21:18
- Status: done
- Files: packages/core/test/{order-independence.test.ts,corpus.ts}, packages/core/src/rules/st-004.ts, packages/judge/src/bench.ts, packages/judge/test/bench.test.ts, packages/cli/src/bench-judge.ts
- Tests: pnpm build, lint, typecheck exit 0; pnpm test → 31 files, 676 pass; bench:fp 0 high/critical
- Notes: (1) New test: every corpus case is scanned twice in one scan() call; both copies must match a solo scan. Verified that it FAILS with the old shared-regex bug put back and passes without it. My first version of this test did not catch the bug (one comment file per case); it was strengthened before commit. (2) I committed 23115eb with two red tests because my command chain did not stop on failure; the cause was a real flaw in my own bench:judge guard, fixed here: the new blessed cases make no judge call, so 'every case failed' could no longer be true and a fully refused run would have escaped the guard. The guard now compares failed calls with total calls (CaseRow.calls, BenchReport.totalCalls/failedCalls). Stored reports from before this change have no per-row call counts; --regate does not use the guard. (3) Lint: unused parameter left in ST-004.
- Commit: 58f16f0


## Close — rescan, docs, final summary — 2026-12-01 21:21
- Status: done
- Files: docs/powers-scan/{WIDE.md,LABELING.md,README.md,labels.csv,wide-critical-labels.csv,wide-summary.csv,index.html}, README.md, docs/devlog.md, .kiro/specs/precision-batch-1
- Tests: pnpm build, lint, typecheck exit 0; pnpm test → 31 files, 676 pass; bench:fp 0 high/critical, 0.0% FP; measure_precision.py → 0 unlabelled criticals
- Notes: Before/after on the same 378 wide repos: critical 101 → 41, high 96 → 72, findings 2,523 → 2,478, verdicts Blessed 174→186, Uneasy 114→124, Haunted 38→39, Possessed 52→29. Across the 384 labelled repos ST-004 critical 60 → 45 (true positives 33 of 60 = 55% → 35 of 45 = 78%). Requirement targets on the 56 original ST-004 rows: 26 of 29 true positives kept critical, 20 of 27 false alarms removed. A labelling error of mine was found and corrected (two aws-agentcore lines are an example prompt for the user, so SETUP not TP) and every figure that quoted it was fixed. Not done: HK-002 (1 critical, benign, not in the five), the SP-001 example-hex false positive, ST-004 lines that do not say who is addressed (6 benign and 4 setup still critical), the 96 high findings are not labelled one by one. Limits: labels are mine alone; ST-002 and ST-003 had no true attack in the sample, so their recall rests on haunted fixtures and unit tests; heuristic text analysis. No push, no corpus fixture was edited (new ones added).
- Commit: 21eaeea
