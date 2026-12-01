# Public Kiro Powers scan

`index.html` is a static report of Hexorcist scans of public Kiro Power repositories.
Open it in a browser; click a repository row to see its findings.

> Scanned and labelled on 2026-12-01 with the rules at that date (91 findings, 8 unique repos). The labels were applied by one reviewer, the author's assistant; the four critical findings and the new labels still need an independent spot check. If the rules change again, rerun `scan.sh` and relabel.

## Wide scan (378 more repositories)

`WIDE.md` covers a larger sample found by GitHub search: 378 repos, 55,901 files, 2,478 findings after the precision
fixes (2,523 before), with all 101 original critical findings labelled (`wide-critical-labels.csv`). Reproduce with `docs/powers-scan/scan-wide.sh`, and compare to the hand labels with
`docs/powers-scan/measure_precision.py`. `wide.html` is a filterable list of all 378 repos with their verdicts
(open it in a browser; rebuild with `python3 docs/powers-scan/build_wide_html.py`).

## Regenerate

From the repo root:

```bash
docs/powers-scan/scan.sh             # clone 9 repos, scan, rebuild index.html
```

- Clones and raw JSON go to `ignored/powers-scan/` and are not committed.
- Every repo row links to the exact commit scanned (pinned SHA in the table).
- To add a repo, add it to `REPOS` in `scan.sh`. To change how a finding is labelled, edit `REVIEW` in `build_html.py`.

## What the numbers mean

- **Steering / power findings:** every finding except remote MCP inventory. Includes ST-* (steering), PW-001 (keywords), PW-003 unpinned versions (medium) and hardcoded secrets (high), and HK/SP/CF rules.
- **Remote MCP servers (inventory):** PW-003 `info` items for http(s) endpoints. Vendor-hosted endpoints are normal, so these are not counted as findings.
- **Verdict:** `Blessed` / `Uneasy` / `Haunted` / `Possessed` from the scanner's score. A repo with only `info` findings can still show `Blessed`.
- **Fork:** `localstack/kiro-powers` is a fork of `kirodotdev/powers`; shown but excluded from totals.

## Manual review status

Only the examples labelled in the report were checked by hand:

- Confirmed: `kirodotdev/powers` `postman/POWER.md` (ST-004, writes its own hook), `verhasi/kiro-powers` `tdd-squad/POWER.md` (ST-004, creates agent files).
- Likely: `kirodotdev/powers` `aws-transform-agent-toolkit/POWER.md` (ST-004, references a hook file).
- Benign on review: setup instructions for `mcp.json` (ST-004 medium), persona lines (ST-001).

Everything else shows "not reviewed". Unpinned `npx …@latest` findings (medium) have not been reviewed.

## Known limits

- The scanner's `evidence` text is not published: it can contain third-party repo content.
- `scan.sh` continues if one scan fails (`|| true`); check the printed verdict and count for each repo.
- Not tested in a browser yet.
