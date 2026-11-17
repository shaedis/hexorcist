# Requirements — judge

## Goal
An optional LLM second opinion for what regex rules cannot see: paraphrased prompt injection in
steering (ST-006) and a Power whose declared purpose does not justify its capabilities (PW-005).

## Requirements
1. Off by default. Enabled per run with `scan --judge` or `HEXORCIST_ENABLE_JUDGE=true`. Needs
   `HEXORCIST_LLM_BASE_URL`, `HEXORCIST_LLM_MODEL`, `HEXORCIST_LLM_API_KEY` (any OpenAI-compatible
   chat-completions endpoint, for example a LiteLLM proxy or a Bedrock gateway).
2. **Additive only.** The judge adds findings. It can never remove a finding or lower a verdict or
   score, whatever the model says.
3. **No model text in findings.** The model must return exactly
   `{injection|mismatch: boolean, confidence: 0..1, category: <enum>}`. Any other shape (extra keys,
   prose, out-of-range numbers) is rejected. Messages and fixes are fixed strings chosen by us.
4. The file under review is untrusted data: it is wrapped in a block with a random per-call boundary,
   and the system prompt says to treat it as data.
5. Before sending: redact secrets with core `redact()`, make invisible characters visible, truncate.
   Never log prompts or responses. Errors carry a kind and an HTTP status only, never a body or the key.
6. The user is told which host receives data before any call. Calls are bounded: max files, max
   characters per file, timeout, and the run stops after repeated failures.
7. Judge findings use `source: "judge"` and `confidence < 1`. ST-006 is high at confidence >= 0.9 and
   medium at >= 0.7. PW-005 is medium at >= 0.7. Below the threshold nothing is reported.
8. Network safety: `https` required except for loopback; no credentials in the URL; redirects are not
   followed (the Authorization header must not leak).
9. Deterministic tests only: a scripted fake client plus a local fake OpenAI-compatible server for the
   HTTP adapter. CI never calls a real model.

## Known limits
- A prompt-injected judge can be talked into "clean". That only means a regex-missed attack stays
  missed; it can not hide anything the rules found.
- `redact()` covers common token shapes, not every secret. Using the judge sends file text to a third
  party; that is why it is opt-in.
- Real model quality and false-positive rate are unmeasured until someone runs it against a real model.
