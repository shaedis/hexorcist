# Tasks — seance-web

- [x] Scaffold apps/web (Vite + React, CSS modules, tsconfig)
- [x] Implement GitHub URL parser (owner/repo/ref/subpath) in server/github-url.ts
- [x] Implement server-side fetch with size/time/count limits (AbortController)
- [x] Implement /api/seance handler: fetch -> core.scan -> JsonReport
- [x] Wire Vite dev middleware to expose /api/seance
- [x] Build App.tsx: URL form, submit, loading + error states
- [x] Build report view: verdict heading + findings grouped by surface "room"
- [x] Apply spooky UI copy (security-voice) + plain-English findings
- [x] Implement boring-mode toggle (plain copy, high-contrast, no theming)
- [x] WCAG AA contrast by construction (documented in CSS); meaning carried by text, not color/emoji
- [x] Add web package to typecheck/build scripts and vitest include
- [x] Manual smoke test against a real public Power repo (2026-12-01, https://kiro-web.builtbyme.dev: kirodotdev/powers/postman → Possessed, ST-004 critical)
- [ ] Automated contrast/a11y audit (axe) — deferred to the haunted-house-ui accessibility pass
- [ ] (rate limiting done in the dev middleware; use API Gateway throttling in Lambda) Deploy handler to Lambda + S3/CloudFront (milestone 5 hosting)
