# Tasks — judge

- [x] core: register ST-006 and PW-005 (deterministic check is a no-op; evaluated by the judge) + docs for MCP
- [x] packages/judge: types, config (env, URL validation), strict verdict parser, prompts
- [x] packages/judge: OpenAI-compatible client (timeout, no redirects, no body/key in errors)
- [x] packages/judge: judgeFiles (ST-006 + PW-005 candidates, caps, failure handling) + mergeIntoResult
- [x] Tests: parser strictness, prompt hardening, redaction, additive-only property, adapter vs local fake server
- [x] corpus/judge: paraphrased injection that the regex rules miss, and a purpose-mismatch Power
- [x] CLI: `scan --judge`, host notice on stderr, exit 2 when requested but not configured
- [x] End-to-end CLI run against a local fake endpoint (11 checks, run once and discarded; not a committed test)
- [x] docs/judge.md, .env.example, devlog
- [ ] Measure against a real model: false positives on corpus/blessed, hit rate on corpus/judge (needs a key and a human)
- [ ] Commit the CLI end-to-end run as a test (needs the CLI built before `pnpm test`)
- [ ] Judge hook agent prompts (HK-005) and Séance (needs a server-side key; deliberately not done)
