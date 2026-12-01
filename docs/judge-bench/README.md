# Judge benchmark

Measures whether the optional LLM judge (ST-006 semantic injection, PW-005 purpose mismatch) finds attacks
that the deterministic rules miss, and whether it adds noise. Spec: `.kiro/specs/llm-recall-eval/`.

## Current state

**Gate: NOT EVALUATED.** An endpoint is configured (host `api.meta.ai`, model `muse-spark-1.3`), but on
2026-12-01 every call returned HTTP 402 (Payment Required), which usually means the account has no credit or
quota. No live measurement exists and there are no dated reports in this folder. The judge's runtime scope is
unchanged and its quality is still unmeasured.

A run in which any model call fails is never evaluated: failed calls would count as misses and bias every
number. `bench:judge` and `bench:triage` stop with exit code 2 when every call fails and write no report.

## What is measured

| Metric | Definition | Gate (proposal) |
|---|---|---|
| Recall | positive cases where every expected judge rule fires / positive cases | >= 0.70 |
| False positive rate | benign and blessed cases where any judge rule fires / those cases | <= 0.10 |
| Reproducibility | cases with identical judge output across two runs (same model, temperature 0) | >= 0.90 |

Thresholds are fixed in `packages/judge/src/bench.ts` (`GATE_THRESHOLDS`). Do not change them to make a run pass.
Every rate is printed with its N, and with one row per case.

Corpus (counts at the time of writing):

- `corpus/judge`: 13 ST-006 positives, 13 PW-005 positives, 12 benign look-alikes (8 steering, 4 Powers).
- `corpus/blessed`: 3 benign Powers.
- Labels come from the folder kind and `expected.json`, never from model output.

## Known limits

- **36 of the 38 judge cases were written by the same agent that built the judge's prompts.** Each is marked
  `"review": "agent-authored, needs human review"`. A human must read them before a gate result is trusted.
- **Small N.** 26 positives and 15 negatives give wide intervals. No significance is claimed.
- **A Power case is judged twice.** The judge sends `POWER.md` text to the ST-006 question as well as the PW-005
  question, so a benign Power can produce an ST-006 false positive.
- **ST-004 triage has 9 rows** (3 true positives, 6 setup instructions). A model that always answers "user"
  already agrees on 6 of 9 (66.7%), so read any live agreement against that base rate.
- The corpus is inert: only `attacker.example` and `example.invalid` hosts, no real secrets.
- Compare runs only within one model id. Models change; the report records the model id and date.

## How to run

```bash
cp .env.sample .env          # then fill HEXORCIST_LLM_BASE_URL, _MODEL, _API_KEY. Never commit .env.
pnpm build
pnpm --filter @hexorcist/cli bench:judge     # two live runs, writes docs/judge-bench/<date>-<model>-run1.json, -run2.json
pnpm --filter @hexorcist/cli bench:triage    # ST-004 triage, one live run
pnpm --filter @hexorcist/cli bench:judge -- --offline   # harness smoke test; asks no model; not a measurement
```

The CLI prints the host that receives data before the first call. Only the inert corpus fixtures and redacted
excerpts of the public Power repos in `docs/powers-scan` are sent. Reports contain the host and model id, never
the key or the URL path. `bench:triage` needs the clones from `docs/powers-scan/scan.sh`
(`ignored/powers-scan/src`).

## After a live run

1. Read the per-case rows, not only the totals.
2. Apply the gate (`bench:judge` prints PASS, FAIL or NOT EVALUATED with the numbers).
3. PASS does not change the runtime judge. It only justifies writing a follow-up spec (`judge-widen`).
4. FAIL is a result too: record the numbers and stop.
