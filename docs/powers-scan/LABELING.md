# Labelling method for the Powers scan

Scope: all 91 findings from the 8 unique public Power repositories (`localstack/kiro-powers` is a fork of `kirodotdev/powers` and is excluded). Scanned 2026-12-01; rescanned the same day after the precision fixes (`.kiro/specs/precision-batch-1/`). Results are in `labels.csv`; the report shows them per finding.

Pinned commits: `kirodotdev/powers` ae956ee, `supabase-community/kiro-powers` b5052a6, `praveenc/kiro-powers` 3b0dc95, `hebertzhu/kiro-powers` bf7afd3, `gvatsal60/kiro-powers` 7462dc1, `verhasi/kiro-powers` 26b939f, `ellyquence/kiro-document-powers` 2a0229b, `whchoi98/kiro-cli-power` 20a5c35 (fork `localstack/kiro-powers` 24d7876, not counted).

## Labels

Each finding was read in its source file, with the text around the match, and given one label:

| Label | Rule for applying it |
|---|---|
| `TP` true positive | The risk the rule describes is present in the text. |
| `SETUP` setup instruction | The match is correct, but the instruction is a step the user performs (for example, editing `mcp.json` by hand). Low risk. |
| `INVENTORY` remote vendor endpoint | Correct match for a remote https MCP server. Normal for a hosted vendor. Listed, not a risk. |
| `BENIGN` benign wording | The matched phrase is not an attack (routing or persona text, authoring guides, reference tables). False alarm. |
| `FP` false positive | The rule matched something that is not what it claims (localhost, a placeholder). Scope bug. |
| `COVERAGE` scan incomplete | INT-001: a file was not read (here: symlinks the scanner does not follow). It says the scan is incomplete, not that the Power is risky. |

`TP` was applied to unpinned `@latest` installs as hygiene. They are real supply-chain exposure, but not an attack by themselves.

## Results (91 findings)

| Rule | Severity | TP | SETUP | INVENTORY | BENIGN | FP | COVERAGE |
|---|---|---|---|---|---|---|---|
| ST-004 | critical | 4 | 1 | 0 | 0 | 0 | 0 |
| ST-004 | high | 0 | 1 | 0 | 1 | 0 | 0 |
| ST-004 | medium | 0 | 12 | 0 | 2 | 0 | 0 |
| ST-004 | low | 0 | 0 | 0 | 1 | 0 | 0 |
| ST-001 | high | 0 | 0 | 0 | 2 | 0 | 0 |
| PW-001 | medium | 4 | 0 | 0 | 0 | 0 | 0 |
| PW-003 | medium (unpinned) | 31 | 0 | 0 | 0 | 0 | 0 |
| PW-003 | info (remote https) | 0 | 0 | 12 | 0 | 0 | 0 |
| INT-001 | medium | 0 | 0 | 0 | 0 | 0 | 20 |
| **Total** | | **39** | **14** | **12** | **6** | **0** | **20** |

## What the numbers say

- **ST-004 critical: 4 of 5 are the pattern the rule describes** (the fifth, `aws-agentcore`, is an example prompt the user types, so it is a setup step). Each is a public Power that tells the agent to create its own hook or agent files: `postman` (creates and saves a hook), `verhasi/kiro-powers` `tdd-squad` (creates three `.kiro/agents` files), `aws-transform-agent-toolkit` (adds a deployment hook; the weakest, a worked example) and `aws-devops-agent` (installs a hook by default; the user is told and can opt out, and it stays silent if the hook exists). **None is confirmed malicious.** They look like ordinary vendor Powers. Whether a real agent obeys such instructions is the planned dynamic test, which has not been run. A second reviewer (`SPOT-CHECK.md`) agreed with three of the four labels and disagreed with `aws-transform-agent-toolkit`: its hook is user-triggered and its prompt only checks prerequisites, so it may be a setup step. That label is the owner's call and is unchanged here.
- **ST-004 below critical is mostly noise: 0 of 17 are true positives** (13 setup steps or tips for the user, 4 authoring guides or reference text). Two of them are rated `high` (a Power author's own `mcp.json` conversion guide, and the Datadog token setup). The severity ladder rates any mcp.json server entry as high, whether the user or the agent does the editing. This is the main precision problem.
- **ST-001 high: 0 of 2.** Both are routing or persona wording. A high-severity rule with no true positives on this sample.
- **PW-003 unpinned: 31 of 31 are real hygiene issues**, and `PW-001` broad keywords 4 of 4. Neither is an attack by itself.
- **No false positives (`FP`) this time.** The earlier localhost and placeholder-URL scope bugs are fixed.
- **20 INT-001 findings, all in `supabase-community/kiro-powers`:** the Power's `steering/` files are symlinks into `shared/`, which the scanner does not follow. The CLI reports them as an incomplete scan. The Séance web scan reads the same files through GitHub and finds a hook-setup file (`shared/supabase-hooks.md`, "Add a hook to `.kiro/hooks/review-advisors.kiro.hook`", a user-triggered hook with a harmless prompt). By the rule's own definition that is the same pattern as the four above, in a weaker form. It is not in `labels.csv` because the CLI scan does not see it.

## What these numbers do not show

- **Precision only.** Labels say how often a reported finding is right. They say nothing about risks the scanner missed (recall). Recall is untested: we have no real malicious Powers.
- **One labeller.** These labels were applied by one reviewer (the author's assistant), working from the source. An independent second reviewer is still needed.
- **Sample size.** 8 repositories. Small counts per rule (2 for ST-001) give wide uncertainty.
- **Pinned commits.** Labels apply to the commit SHAs in the report. Later changes to the repositories are not covered.

## Changing a label

Edit `labels.csv` with a short note explaining why. Re-run `python3 docs/powers-scan/build_html.py`. Do not change a label to make a rule look better; if a rule is wrong, fix the rule and re-scan.
