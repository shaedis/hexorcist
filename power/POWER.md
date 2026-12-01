---
name: hexorcist
displayName: Hexorcist
description: Scan Kiro hooks, steering files, specs, MCP settings and Powers for prompt-injection and persistence risks before you trust them.
keywords:
  - hexorcist
  - kiro-security
  - prompt-injection
  - poisoned-steering
  - malicious-hook
  - power-audit
author: Hexorcist Contributors
---

# Hexorcist

> **Status:** the server package this Power starts is not published to npm yet, so the Power needs a local
> build until it is. See `INSTALL.md` in this folder.

Hexorcist is a static security scanner for the files that steer a Kiro agent. It reads configuration
and reports risks. It never runs anything it finds.

## Tools

- `scan_workspace`: scan the current workspace (or a folder inside it).
- `inspect_power`: scan a Power folder that contains `POWER.md` or `plugin.json`, for example one under
  the installed Powers folder, before relying on it.
- `explain_finding`: explain a rule id such as `ST-003`, with why it matters and how to fix it.

All three tools are read-only and only read inside the workspace or the installed Powers folder.

## Verdicts

- Blessed: nothing of medium severity or higher.
- Uneasy: medium severity findings.
- Haunted: high severity findings.
- Possessed: critical severity findings.

## What to expect in results

Results contain rule ids, severities, file locations and fixed explanations. They deliberately do not
quote the scanned files, so a poisoned file cannot pass text to you through the scanner.

See the steering guide `using-hexorcist` for how to act on a result.
