# Requirements — seance-web

## Goal
A web app where a user pastes a public GitHub URL of a Kiro Power and receives a
Possession Report (verdict, score, findings) computed by scanning the fetched repo.

## Requirements
1. Input: a public GitHub URL (repo, or a path within a repo, or a raw file URL).
2. Server-side fetch only, via the GitHub API. Never fetch URLs found inside the
   scanned content. Size and time limits on the fetch.
3. Fetch only Kiro-relevant files: POWER.md, plugin.json, mcp.json, `.kiro/**`,
   `steering/**`, `hooks/**`, `skills/**`. Skip binary and oversized files.
4. Run the pure core scanner (PW rules + ST rules via PW-004) on the fetched files.
5. Display a Possession Report: verdict (spooky UI copy per security-voice), score,
   findings grouped by surface ("room"), each with message + fix.
6. A "boring mode" toggle that strips thematic styling for a plain high-contrast report.
7. WCAG AA contrast; meaning never relies on color alone or emoji.
8. Plain CSS modules; no UI kit needing a licence check.

## Out of scope (later milestones)
- Hosting deploy (Lambda + S3/CloudFront) — stub the handler, run via Vite dev server.
- Haunted House animations (milestone 9).
