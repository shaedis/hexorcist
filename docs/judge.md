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
- **Quality is unmeasured.** Tests use a scripted fake model and a local fake endpoint. Nobody has yet run
  this against a real model, so the false-positive and false-negative rates are unknown. Run it on the
  blessed corpus with your model before trusting it.
- Hook agent prompts are not sent to the judge (HK-005 covers them with patterns).
