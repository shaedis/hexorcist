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
- Commit: PENDING
