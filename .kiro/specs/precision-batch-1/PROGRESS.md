# Progress: precision-batch-1

## Setup baseline — 2026-12-01 21:08
- Status: done
- Baseline: `pnpm test` 566 pass; `pnpm bench:fp` 0 high/critical. Measurement (`docs/powers-scan/measure_precision.py`, 384 labelled repos): critical findings HK-002 1, HK-003 1, ST-002 39, ST-003 4, ST-004 60. Labelled ST-004: TP 33 critical; SETUP 9 critical, 12 medium, 1 high; BENIGN 18 critical, 1 high, 2 medium, 1 low. No unlabelled criticals.
- Preceding fix (own commit ac0586a): the CLI cut piped JSON at about 64 KB because it called process.exit() right after console.log. Found while building the measurement script; the test fails without the fix.
- Commit: ac0586a (CLI fix); spec files in the first commit below
