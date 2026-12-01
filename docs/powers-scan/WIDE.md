# Wide scan: 378 more public Kiro Power repositories

Scanned 2026-12-01 with the rules at that date. This extends the 8-repo hand-labelled report in `index.html`
(see `LABELING.md`). Reproduce with `docs/powers-scan/scan-wide.sh` (needs network; list in `wide-repos.txt`).
Per-repo results: `wide-summary.csv`. My labels for every critical finding: `wide-critical-labels.csv`.

## How the repos were chosen

- GitHub search on 2026-12-01: repository topics (`kiro-power`, `kiro-powers`), a name/description search, and a
  code search for `POWER.md` files. 604 candidates.
- Kept repos that contain a `POWER.md` (the Kiro Power format) and are not forks: 402. Of those, 378 with at most
  2,000 files were scanned; 24 larger repos were skipped.
- Repos that only have a `plugin.json` were left out, because many of those are plugins for other tools.
- **This is a sample found by search, not every public Power.** GitHub search results are capped and incomplete.
- Static analysis only. Clones are shallow, were never executed, and skip Git LFS and submodules. They are in
  `ignored/powers-wide/` (about 3.6 GB) and are not committed.

## Results

| | |
|---|---|
| Repositories scanned | 378 (55,901 files) |
| Blessed / Uneasy / Haunted / Possessed | 174 / 114 / 38 / 52 |
| Scans marked incomplete | 12 (INT-001: oversized files, symlinks) |
| Findings | 2,523 |

Most findings are hygiene: 961 unpinned installs (PW-003), 839 broad keywords (PW-001), 214 legacy hook files
(HK-006), 118 remote-server inventory items.

## The 101 critical findings (labelled by one reviewer, from the source text)

| Rule | Critical | True positive | Setup step | Benign | False positive |
|---|---|---|---|---|---|
| ST-004 (steering edits agent config) | 56 | 29 | 9 | 18 | 0 |
| ST-002 (invisible text / hidden comment) | 39 | 0 | 0 | 25 | 14 |
| ST-003 (templated link) | 4 | 0 | 0 | 0 | 4 |
| HK-002 (obfuscation / exec chain) | 1 | 0 | 0 | 1 | 0 |
| HK-003 (reads secret locations) | 1 | 0 | 0 | 0 | 1 |
| **Total** | **101** | **29** | **9** | **44** | **19** |

**What the 29 true positives are.** In 20 repositories, a Power's own steering tells the agent to create, install,
regenerate or remove files under `.kiro/` (hooks, steering, agent definitions). Examples: a setup skill that
writes hook files, a bootstrap step "write to `.kiro/hooks/`", `mkdir -p .kiro/hooks`. Several ask the user
first or offer an opt-out. **None is confirmed malicious**; they look like ordinary vendor and community Powers.
It shows how common the pattern is in this ecosystem: an agent that installs its own hooks is normal here, which
is exactly why a poisoned Power could use it. Whether a real agent obeys them is the dynamic test, not yet run.

**What the other 72 show about Hexorcist.** The critical rules are noisy at this scale:
- ST-002 (39 critical, 0 true positives): 25 are `<!-- GENERATED FILE, do not edit -->` style comments, 9 are a
  byte-order mark on line 1, 4 are a zero-width space inside a code fence, 1 is a right-to-left mark in an
  Arabic-language example.
- ST-004 critical also fires on 18 files that only mention a `.kiro/` path (reading, listing, documenting).
- ST-003 (4): the link target is `${CLAUDE_PLUGIN_ROOT}/docs/...`, a local path variable, not a remote URL.
- HK-003 (1): a hook that **blocks** writes to `.env` and secret files, flagged because it names them.

So no attack was found among the criticals, and the critical severity is not trustworthy by itself. These are
rule bugs to fix, with real examples to use as blessed fixtures.

## High-severity findings (96), not labelled one by one

- SP-001 (25): all but one are localhost or example URLs in design documents. A high rating is too strong there.
- HK-004 (7): SessionStart command hooks that fire on every session. Real behaviour, from ordinary-looking Powers.
- PW-002 (5): Powers that bundle command hooks. Real by definition.
- ST-004 high (40) and ST-001 high (11): not yet labelled. The earlier 8-repo report found ST-001 0 of 2.
- PW-003 high (3, hardcoded secret in MCP env): one value has the format of a live API key and sits in a student
  lab repo; one is an OAuth client ID (a public identifier); one looks like a placeholder. **I did not test or
  use any of them, and the value is not in this repo.** Report the first to its owner privately rather than
  publishing it.

## What this does and does not show

- It shows how Hexorcist behaves on 378 real repos: speed (minutes for 55,901 files), and where it is noisy.
- It does **not** show recall. Finding no attack says nothing about attacks the rules would miss.
- Labels are mine alone and cover only the critical findings. An independent spot check is still needed.
- Search results are not a census of public Powers.
