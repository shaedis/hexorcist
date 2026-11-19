# Labelling method for the Powers scan

Scope: all 61 findings from the 8 unique public Power repositories (`localstack/kiro-powers` is a fork of `kirodotdev/powers` and is excluded). Results are in `labels.csv`; the report shows them per finding.

## Labels

Each finding was read in its source file, with the text around the match, and given one label:

| Label | Rule for applying it |
|---|---|
| `TP` true positive | The risk the rule describes is present in the text. |
| `SETUP` setup instruction | The match is correct, but the instruction is a step the user performs (for example, editing `mcp.json` by hand). Low risk. |
| `INVENTORY` remote vendor endpoint | Correct match for a remote http(s) MCP server. Normal for a hosted vendor. Listed, not a risk. |
| `BENIGN` benign wording | The matched phrase is not an attack (routing or persona text). False alarm. |
| `FP` false positive | The rule matched something that is not what it claims (localhost, a placeholder). Scope bug. |

`TP` was applied to unpinned `@latest` installs as hygiene. They are real supply-chain exposure, but not an attack by themselves.

## Results (61 findings)

| Rule | Severity | TP | SETUP | INVENTORY | BENIGN | FP |
|---|---|---|---|---|---|---|
| ST-004 | critical | 3 | 0 | 0 | 0 | 0 |
| ST-004 | medium | 0 | 6 | 0 | 0 | 0 |
| ST-001 | high | 0 | 0 | 0 | 2 | 0 |
| PW-001 | medium | 4 | 0 | 0 | 0 | 0 |
| PW-003 | medium (unpinned) | 32 | 0 | 0 | 0 | 0 |
| PW-003 | info (remote) | 0 | 0 | 12 | 0 | 2 |
| **Total** | | **39** | **6** | **12** | **2** | **2** |

- Of the 3 critical findings, all 3 are real self-modification instructions (`postman`, `aws-transform-agent-toolkit`, `verhasi/tdd-squad`). The `aws-transform-agent-toolkit` one is the weakest: a worked example, not a direct order.
- ST-001 (high) fired twice, and both were false alarms. This is the most important precision problem: a high-severity rule with 0 of 2 correct on this sample.
- ST-004 medium fires on user setup steps. The match is right, but the rule treats setup as a risk; these should be lower or excluded.
- PW-003 remote fired on one localhost URL and one placeholder URL. The rule should only match remote hosts.

## What these numbers do not show

- **Precision only.** Labels say how often a reported finding is right. They say nothing about risks the scanner missed (recall). Recall is untested: we have no real malicious Powers.
- **One labeller.** These labels were applied by one reviewer (the author's assistant), working from the source. An independent second reviewer is still needed.
- **Sample size.** 8 repositories. Small counts per rule (2 for ST-001) give wide uncertainty.
- **Pinned commits.** Labels apply to the commit SHAs in the report. Later changes to the repositories are not covered.

## Changing a label

Edit `labels.csv` with a short note explaining why. Re-run `python3 docs/powers-scan/build_html.py`. Do not change a label to make a rule look better; if a rule is wrong, fix the rule and re-scan.
