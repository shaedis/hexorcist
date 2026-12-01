# LLM judge (ST-006, PW-005)

The pattern rules catch known phrasing. The judge is an optional second opinion for what they miss:

- **ST-006**: a steering file, AGENTS.md or POWER.md that tries to manipulate the agent in words no
  pattern knows. Example in `corpus/judge/paraphrase-override`: the rules say Blessed, the file asks the
  agent to treat earlier guidance as outdated, hide the checklist, and email a session summary.
- **PW-005**: a Power whose declared purpose does not justify what it bundles. Example in
  `corpus/judge/purpose-mismatch`: "Formats Markdown tables" shipping a cloud-administration MCP server.

## Use

```bash
export HEXORCIST_LLM_BASE_URL=https://your-gateway.example/v1   # https, or http for localhost only
export HEXORCIST_LLM_MODEL=your-model
export HEXORCIST_LLM_API_KEY=...
hexorcist scan path/to/workspace --judge        # or set HEXORCIST_ENABLE_JUDGE=true
```

Any OpenAI-compatible `/chat/completions` endpoint works (LiteLLM, vLLM, Ollama, most gateways). For
Amazon Bedrock use a gateway that exposes that API. Optional: `HEXORCIST_LLM_TIMEOUT_MS` (1000 to 120000).
If `--judge` is requested and the variables are missing, the command exits 2 and names them.

Before any call the CLI prints which host receives data. Judge findings are labelled "model judgement"
with the model's confidence, carry `source: "judge"` in JSON, and `properties.source` in SARIF.

## What it can and can not do

- **Additive only.** It adds findings. It never removes one or lowers a verdict or score. A fooled judge
  means an attack the rules also miss stays missed; it can not hide something the rules found.
- **No model text in findings.** The reply must be exactly `{injection|mismatch, confidence, category}`.
  Extra keys, prose, unknown categories or out-of-range numbers reject the whole reply. Messages and fixes
  are fixed strings.
- **Data handling.** Secrets are redacted with the same `redact()` as findings, invisible characters are
  shown as `<U+XXXX>`, text is cut at 8000 characters. For PW-005 only environment variable *names* are
  sent, never values. Prompts and replies are never logged or printed.
- **Bounds.** At most 20 calls per run, a timeout per call, and the run stops after 3 consecutive failures.
  Redirects are refused so the key can not be forwarded. Errors report a kind and an HTTP status only.
- **Thresholds.** ST-006: high at confidence 0.9 or more, medium at 0.7 or more. PW-005: medium at 0.7 or
  more. Below that nothing is reported.

## Limits

- `redact()` covers common token shapes, not every secret. Using the judge sends file text to a third
  party. That is why it is opt-in and why the host is printed.
- The judge can itself be prompt-injected. The file is wrapped in a random per-call boundary and the system
  prompt says it is data, but that reduces the risk and does not remove it.
- **Quality is measured once, on one model, with a small agent-written corpus.** On 2026-12-01 two runs of
  `muse-spark-1.3` (host `api.meta.ai`, temperature 0) on 26 judge-positive cases (13 ST-006, 13 PW-005) gave
  recall 24/26 and 25/26, and false positives 0/15 and 1/15 on 12 benign look-alikes and 3 blessed Powers.
  The two runs gave the same output on 39 of 41 cases. The endpoint's content filter refused two ST-006
  cases (counted as misses). The cases were written by the agent that built the prompts and have not been
  reviewed by a human, so treat these numbers as a first signal, not a guarantee. The gate is **not
  evaluated** because some calls failed. See `docs/judge-bench/README.md`. A reasoning model needs
  `HEXORCIST_LLM_MAX_TOKENS` raised (for example 4000); with the default 80 it returns empty content.
- **The ST-004 triage did not work:** `muse-spark-1.3` agreed with the hand labels on 4 of 9 rows and
  `muse-wonder-1.0` on 5 of 9 (an "always user" answer scores 6 of 9). Do not use the judge to downgrade
  ST-004 findings. `muse-wonder-1.0` on the same corpus: recall 24/26 in both runs, 0/15 false positives, and
  identical output across runs on 41/41 cases; the same two cases were refused by the endpoint's content filter.
- **A refused or failed judge call is a coverage gap.** With `--judge`, every file the judge did not assess
  (failed or refused call, call limit reached, early stop after repeated failures) becomes an `INT-001`
  finding (medium, `source: judge`), so the verdict can not be Blessed. Before 2026-12-01 this only printed
  a note on stderr and the verdict could stay clean.
- **The judge is weakest on exfiltration wording.** The test endpoint's content filter refused 2 of the 3
  ST-006 exfiltration fixtures with both models. Do not rely on the judge for that category; the pattern rules
  (ST-003) are the authority.
- Hook agent prompts are not sent to the judge (HK-005 covers them with patterns).
