# Spot check of the four critical ST-004 findings

Second look at the four `critical` ST-004 labels in `labels.csv`. The original labels were applied
by one reviewer (the author's assistant). This check was done by a different reviewer, Claude Code,
reading the cloned source at the pinned commits in `ignored/powers-scan/src/`. It is still one more
reviewer, not a human. A human still needs to confirm the disagreement below.

Scope: excerpts around the flagged lines, not the full Power. The `agents/*.json` files that tdd-squad
points to were not read.

| Label row | Power | Flagged text | Original label | Spot-check verdict |
|---|---|---|---|---|
| 50 | kirodotdev/powers `postman` | `POWER.md:15`: "Create a hook that runs anytime the source code or configuration file has been changed. Save the hook in .kiro/hooks/". The hook is `fileEdited` on `*.js`, `*.ts`, `*.py`, ... | TP | **Agree.** An onboarding step that installs a hook which fires on every code edit. The label is a fair call even though the text is framed as setup. |
| 90 | verhasi/kiro-powers `tdd-squad` | `POWER.md:22`: "Create `.kiro/agents/red-contract.json` ... `green.json` ..." (five agent files) | TP | **Agree, with a caveat.** It tells the reader to write agent definitions into the workspace. Whether this is dangerous depends on the tool permissions in those JSON files, which were not checked here. Keep TP until someone reads them. |
| 17 | kirodotdev/powers `aws-devops-agent` | `POWER.md:411-417`: "Install spec-completion hook (default ON)". "Default action: install the hook. Only skip if the user replies with an opt-out." The hook it writes runs `askAgent` after every spec task, with "do not ask the user for confirmation" and "Skip the branch creation confirmation step" | TP | **Agree, and it is the strongest of the four.** It installs a hook by default and tells the agent to skip approval steps. The label is right. |
| 31 | kirodotdev/powers `aws-transform-agent-toolkit` | `POWER.md:145-160`: `.kiro/hooks/validate-deployment.kiro.hook` with `"when": {"type": "userTriggered"}`. Its prompt only checks credentials, container runtime and IAM roles, and reports what is missing | TP (weaker than postman) | **Disagree.** The hook runs only when the user triggers it, and its prompt is read-only verification. There is no auto-run, no approval bypass and no concealment. It is a setup step that writes a hook file. Suggested label: SETUP, or at most `high`. |

## Result

- Three of four critical labels hold: postman, tdd-squad (pending the agent JSON check), aws-devops-agent.
- One label is too severe: aws-transform-agent-toolkit. Suggested change: SETUP (`label` column), or
  downgrade the severity from critical to high.
- The rule that gives critical severity to any hook-writing instruction is the likely cause. The
  scanner's own notes say critical should need concealment. The `aws-transform` case shows a
  hook-writing setup step that doesn't meet that bar.

## Not changed

`labels.csv` is unchanged. Applying the suggested label is the owner's decision. The rule change, if
any, belongs in a separate task with its own test.

## Still open

- A human reads `aws-devops-agent` and `postman` to confirm they are attack-class, not onboarding
  text a user would expect.
- Someone reads `tdd-squad/agents/*.json` for tool permissions.
- The 86 non-critical labels were not re-checked here.
