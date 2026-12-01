# Tasks: precision-batch-1

Rule: tick a box only when its tests pass. One commit per rule (rule + fixtures + tests + docs). Log each in
`PROGRESS.md`. Do not push.

## Setup
- [x] Baseline: `pnpm test`, `pnpm bench:fp`, and a rescan of the 378 and 8 repos (critical counts by rule).
- [x] Measurement script: re-run the five rules on the labelled rows of `wide-critical-labels.csv` and report, per
  rule, labelled true positives that stay and false alarms that go.

## Rules
- [x] R1 ST-002
- [x] R2 ST-004
- [x] R3 SP-001
- [ ] R4 HK-003
- [ ] R5 ST-003

## Close
- [ ] Rescan, update `WIDE.md` and `docs/rules.md`, devlog line.
- [ ] `pnpm build && pnpm lint && pnpm typecheck && pnpm test && pnpm bench:fp`.
