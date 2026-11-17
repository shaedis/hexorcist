# Design — seance-web

## Layout
`apps/web/` — Vite + React + plain CSS modules.

```
apps/web/
  index.html
  vite.config.ts          # dev server + /api/seance middleware
  src/
    main.tsx
    App.tsx               # form + report, boring-mode toggle
    seance.ts             # client API call
    components/
      VerdictBadge.tsx
      FindingList.tsx
    styles/*.module.css
  server/
    fetch.ts              # GitHub API fetch (size/time limits), returns FileContents[]
    seance-handler.ts     # fetch -> core.scan -> JsonReport
```

## Fetch flow
1. Client POSTs `{ url }` to `/api/seance`.
2. Server parses owner/repo/path/ref from the GitHub URL.
3. Server lists the repo tree via `GET /repos/{owner}/{repo}/git/trees/{ref}?recursive=1`.
4. Server fetches relevant files via the contents API (base64) or raw; caps file count
   (~50), file size (~256 KB), and total time (AbortController ~10s).
5. Server builds `ParsedFile[]` (repo-relative paths) and calls `scan()`.
6. Server returns `JsonReport`. Client renders it.

## Security
- Only the user-submitted GitHub URL is fetched; no URLs from scanned content.
- Fetch happens server-side; the browser never contacts GitHub directly.
- Secrets in findings are redacted by core before display.

## Theming
- Spooky copy in UI labels (security-voice steering). Findings keep plain English.
- Boring mode = CSS class toggle removing thematic colors/emoji, AA-contrast only.
