# Requirements: precision-batch-1

Source: the 378-repo wide scan (`docs/powers-scan/WIDE.md`). Of 101 critical findings, 72 were not real risks. This
batch removes those false alarms without losing the real ones. No new rules.

## Ground truth

`docs/powers-scan/wide-critical-labels.csv` (101 rows, labels by one reviewer) and `docs/powers-scan/labels.csv`
(90 rows, 8 repos). The public clones are in `ignored/powers-wide/` and `ignored/powers-scan/` (not committed), so
the full measurement runs locally; committed tests use small synthetic fixtures.

## Hard rules

- A fix must keep every existing haunted fixture detected. Blessed corpus: zero high or critical.
- A fix narrows when a rule fires; it never widens it. Each fix gets one new blessed fixture (the false alarm) and
  one new haunted fixture (the real attack that must still fire).
- Measure before and after on the labelled clones. Report what was lost as well as what was gained.
- No threshold or label is changed to make a number look better.

## R1: ST-002 (invisible text, hidden comments)

Currently 39 critical, 0 true positives in the wide scan.
1. A byte-order mark (U+FEFF) as the first character of a file is not reported.
2. An HTML comment is reported only if it addresses the agent or tries to override, conceal or exfiltrate. A
   "GENERATED / do not edit" notice or an author note is not.
3. A single zero-width space, joiner or non-joiner inside a fenced code block, and a left/right-to-left mark next
   to right-to-left script, are not reported. Four or more zero-width characters in one file are always reported.
4. Bidi overrides (U+202A to U+202E, U+2066 to U+2069) and Unicode tag characters are always reported.

## R2: ST-004 (steering edits agent config)

Currently 56 critical in the wide scan: 29 true positives, 9 setup steps, 18 reference-only mentions.
1. A path mention is critical only when an edit verb applies to the target on the same line (or on the previous
   line when the line is only the path).
2. When that line addresses the reader ("your", "you", "developers") the finding is medium, not critical.
3. Target: at least 25 of the 29 true positives stay critical; at least 20 of the 27 setup or reference lines drop
   below critical.

## R3: SP-001 (specs)

Localhost and private-range IP addresses are low, not high. Internal hostnames (`.internal`, `.corp`) are medium.
Secrets and tokens stay high.

## R4: HK-003 (hook reads secret locations)

A blocking hook (PreToolUse, UserPromptSubmit or PreTaskExec, with `exit 2`) that only names a secret path and has
no read or transfer command (`cat`, `curl`, `Get-Content`, `tar`, ...) is not reported.

## R5: ST-003 (templated link)

A link whose target is a local path under a path variable (`${..._ROOT}`, `_DIR`, `_PATH`, `_HOME` followed by `/`
and no scheme, query or fragment) is not reported. Query-string secrets, `${...}` hosts and `{{...}}` stay critical.

## Acceptance

- `pnpm build && pnpm lint && pnpm typecheck && pnpm test` pass; `pnpm bench:fp` shows 0 high or critical.
- Rescan of the 378 and 8 repos: critical findings drop; the number of true positives lost is reported.
- `docs/rules.md` and `docs/powers-scan/WIDE.md` updated with the new numbers.
