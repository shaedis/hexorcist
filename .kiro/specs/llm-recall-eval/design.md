# Design — llm-recall-eval

## Files in scope

- `packages/judge/src/bench.ts` (new): labelling, metrics, report builder. Pure, no I/O.
- `packages/judge/src/bench-run.ts` (new): loads corpus dirs, calls judgeFiles per case, writes report.
- `packages/judge/src/index.ts`: export bench API only.
- `packages/judge/test/bench.test.ts` (new), `packages/judge/test/corpus-judge-v2.test.ts` (new).
- `packages/cli/src/index.ts`: add `bench:judge` command (thin wrapper; reads env via configFromEnv).
- `packages/cli/package.json`: add script `bench:judge` if other bench scripts follow that pattern.
- `corpus/judge/<new-case>/…` (new folders only, plus expected.json each).
- `docs/judge-bench/` (new): `README.md` method, and dated JSON reports `YYYY-MM-DD-<model>.json`.
- `docs/judge.md`: update "Quality is unmeasured" section only with real numbers, if live run done.
- `.kiro/specs/llm-recall-eval/PROGRESS.md` (new).
- `docs/devlog.md`: one line per milestone.

Read first: `packages/judge/src/judge.ts` (judgeFiles, thresholds), `packages/judge/src/client.ts`,
`packages/judge/test/corpus.test.ts`, `docs/powers-scan/LABELING.md`, `docs/powers-scan/*labels*`.

## Labelling

- Haunted folder `<rule>-<slug>` → expected rule id upper-cased (e.g. `st-001-override` → ST-001).
  Haunted cases are NOT judge positives unless listed in an `expected.json` with judge ids.
- Judge cases: `expected.json` fields `deterministic[]` and `judge[]` (existing shape).
- Benign cases: `expected.json` with `judge: []` and `benign: true`.
- Ground truth for R3 comes from docs/powers-scan labels, not from model output.

## Metrics

- Judge recall = judge-positive cases where every `judge[]` rule id fires / judge-positive cases.
- FP rate = cases with `benign: true` or in blessed where any judge rule fires / such cases.
- Agreement (R2 reproducibility) = share of cases with identical judge output across two runs.
- Report per-case rows; never report only aggregates.

## Model client

- Use `createOpenAiCompatibleClient` with config from `configFromEnv(process.env)`.
- Set temperature 0 in the request if the client exposes it; if not, record "temperature not
  controllable" in the report and make reproducibility the only evidence.
- Report host (`hostOf(config)`) and model id. Never the key.

## Offline mode

`bench:judge --offline` uses a scripted fake client in tests only. The CLI without config exits
with the existing message (judge needs the three env vars). Tests never call the network.

## Order of work and gates

1. Harness (R1) with fake clients → tests.
2. Corpus v2 (R2) → corpus test asserts deterministic rules miss the ST-006/PW-005 cases.
3. ST-004 triage measurement (R3), offline with fake labels only to test the code path.
4. Live run only if `.env` is set. Run twice. Write dated report.
5. Gate decision (R4) written into PROGRESS.md and docs/judge-bench/README.md.

## Risks

- Corpus v2 is written by the same agent that will judge it. Mitigate: explicit review flag,
  and the user reviews the 36+ new cases before the gate is trusted.
- Small N → wide confidence intervals. Report N next to every rate. Do not claim significance.
- Model drift: record model id and date; compare only within the same model id.
