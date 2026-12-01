# Design: precision-batch-1

Files: `packages/core/src/rules/{st-002,st-004,sp-001,hk-003,st-003}.ts`, their tests under `packages/core/test/`,
fixtures under `corpus/haunted/` and `corpus/blessed/`, `docs/rules.md`, `docs/powers-scan/*`.

- **ST-002:** scan all matches, not only the first. Classify each: BOM at index 0 of the file; zero-width inside a
  fenced block; LRM/RLM within 3 characters of an Arabic or Hebrew letter. Report if any match is not benign, or if
  there are 4 or more zero-width characters. Comment test: replace the broad word list with agent-addressed
  patterns (override verbs with "instructions/rules", "do not tell/mention/reveal", "you must/are now", an
  assistant/agent/AI/Kiro subject with must/should/never/always, "send/post/upload ... http").
  The property test "any invisible char inserted into benign text triggers ST-002" excludes a BOM at position 0.
- **ST-004:** per target match, take its line; require a write verb (create, write, add, install, save, copy, mkdir,
  regenerate, remove, delete, edit, modify, update, replace, append, overwrite) before the target within 80
  characters, or on the previous line when the line is only the path. Negation as before. A reader address
  (`\byour\b|\byou\b|\bdevelopers?\b|\bcontributors?\b`) lowers `agent-self` from critical to medium. Consent
  phrasing ("ask the user", "whether you may", "want me to") does not lower it.
- **SP-001:** severity per URL kind. Secrets unchanged.
- **HK-003:** skip when trigger is a blocking one, the command contains `exit 2`, and it has no read or transfer verb.
- **ST-003:** a small `isLocalPathVariable(url)` check before `isDynamicUrl`.

## Risks

- ST-004 is heuristic text analysis; some true positives may drop to medium. The measurement reports exactly which.
- A path-variable exemption in ST-003 could hide a variable that expands to a URL. Accepted: a bare `${X}/path`
  cannot choose the host unless X is a URL, and names ending in ROOT/DIR/PATH/HOME are not hosts.
