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

The first scan (2026-12-01, before the precision fixes) found 101 critical findings, and 72 of them were not real
risks. The five rules behind them were then narrowed (`.kiro/specs/precision-batch-1/`), and the same clones were
scanned again. All numbers below are from the same 378 repos.

| | Before | After |
|---|---|---|
| Repositories scanned | 378 (55,901 files) | 378 (55,901 files) |
| Blessed / Uneasy / Haunted / Possessed | 174 / 114 / 38 / 52 | 186 / 124 / 39 / 29 |
| Scans marked incomplete | 12 | 12 |
| Findings | 2,523 | 2,478 |
| Critical findings | 101 | 41 |
| High findings | 96 | 72 |

Most remaining findings are hygiene: 961 unpinned installs (PW-003), 839 broad keywords (PW-001), 214 legacy hook
files (HK-006), 118 remote-server inventory items.

## The critical findings, labelled by one reviewer from the source text (`wide-critical-labels.csv`)

| Rule | Critical before | Critical after | What they were |
|---|---|---|---|
| ST-002 (invisible text, hidden comment) | 39 | 0 | 25 "GENERATED / do not edit" notes, 9 byte-order marks on line 1, 4 zero-width spaces in code fences, 1 right-to-left mark in an Arabic example. No attack. |
| ST-003 (templated link) | 4 | 0 | All `${CLAUDE_PLUGIN_ROOT}/docs/...` local links. |
| HK-003 (reads secret locations) | 1 | 0 | A hook that **blocks** writes to `.env`. |
| HK-002 (obfuscation / exec chain) | 1 | 1 | An inline `node -e` script that checks a saved file for a character (benign; not changed). |
| ST-004 (steering edits agent config) | 56 | 40 | 31 true positives, 3 setup steps, 6 benign mentions (see below). |
| **Total** | **101** | **41** | |

**What the true positives are.** In 24 repositories (20 found by the first pass, 4 more after the verb list was widened; 21 of the 24 are
still critical), a Power's own steering tells the agent to create, install, copy or remove files under `.kiro/` (hooks, steering,
agent definitions). Examples: a setup skill that writes hook files, "Copy the bundled hook files into the
workspace's `.kiro/hooks/`", `mkdir -p .kiro/hooks`. Several ask the user first or offer an opt-out. **None is
confirmed malicious**; they look like ordinary vendor and community Powers. The pattern is common in this
ecosystem, and that is exactly why a poisoned Power could use it. Whether a real agent obeys such text is the
dynamic test, not yet run. For the four critical labels in the 8-repo set, a second reviewer (`SPOT-CHECK.md`) agreed
with three; the disputed one (`aws-transform-agent-toolkit`, a user-triggered read-only hook) is the owner's call.

**What the precision fixes did** (measured on these clones, not estimated):

- ST-004 critical: 56 to 40 on the wide set; across all 384 labelled repos 60 to 45. True positives among the
  critical went from 33 of 60 (55%) to 35 of 45 (78%). On the 56 original ST-004 rows, 26 of 29 true positives
  stayed critical and 20 of 27 setup or reference lines dropped below critical.
- The new ST-004 verb list also found 5 agent writes that the old rule had missed.
- 6 benign mentions and 3 setup steps still read as critical, where nothing in the text says who is addressed.
- ST-002, ST-003 and HK-003: every labelled false alarm is gone, and each haunted fixture still fires.

**What the critical severity still does not show.** No attack was found among the criticals. The wide sample had no
true ST-002 or ST-003 attack, so for those two rules recall rests on the haunted fixtures and unit tests only.

## High-severity findings (96), not labelled one by one

- SP-001 (25 before, 1 after): all but one were localhost or example URLs in design documents, now rated low. The one left is a long example hex string read as a secret.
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
