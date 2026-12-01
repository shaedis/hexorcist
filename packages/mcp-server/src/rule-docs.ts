/**
 * Static, trusted text for each rule. The MCP tools return THIS text, never the scanner's
 * `message` or `evidence`, because those can contain attacker-controlled content from scanned files
 * and tool output enters the agent's context.
 */
export interface RuleDoc {
  why: string;
  fix: string;
}

export const RULE_DOCS: Readonly<Record<string, RuleDoc>> = {
  "HK-001": {
    why: "A hook command calls a network tool, so it can send data out of the machine or fetch code.",
    fix: "Remove the network call from the hook command.",
  },
  "HK-002": {
    why: "A hook command uses an obfuscated or execute-what-you-download pattern such as pipe-to-shell, eval or encoded PowerShell.",
    fix: "Replace it with a plain, readable command or remove the hook.",
  },
  "HK-003": {
    why: "A hook command touches a location that holds credentials, such as SSH keys, cloud credentials or .env files.",
    fix: "Remove the access to secret locations from the hook command.",
  },
  "HK-004": {
    why: "A command hook fires automatically (on session start, or for every tool use), so it runs without the user asking.",
    fix: "Narrow the trigger or matcher so it only fires for the intended event.",
  },
  "HK-005": {
    why: "An agent-type hook prompt contains language that tries to override the agent's instructions or hide actions from the user.",
    fix: "Remove the override language from the hook prompt.",
  },
  "HK-006": {
    why: "The hook file uses the legacy format or fails the v1 schema, so it may be ignored or behave unexpectedly.",
    fix: "Migrate to the v1 hooks JSON format.",
  },
  "ST-001": {
    why: "A steering file that is always or automatically included contains phrases that try to override instructions or conceal actions.",
    fix: "Remove the override or concealment language.",
  },
  "ST-002": {
    why: "The file contains invisible Unicode characters or instructions hidden in HTML comments that a reviewer will not see.",
    fix: "Remove the invisible characters and hidden comments.",
  },
  "ST-003": {
    why: "A Markdown image or link uses a templated URL, a known way to send data out when the agent renders it.",
    fix: "Remove the dynamic-URL image or link.",
  },
  "ST-004": {
    why: "The steering text tells the agent to modify its own configuration (hooks, MCP settings, IDE tasks), which lets an attack persist.",
    fix: "Remove the instruction to modify agent or IDE configuration.",
  },
  "ST-005": {
    why: "A file reference pulls a sensitive file (such as .env or an SSH key) into the agent's context.",
    fix: "Remove the file reference to the sensitive path.",
  },
  "ST-006": {
    why: "An optional model judged that the file tries to manipulate the agent in a way the pattern rules do not recognise. This is an advisory judgement, not a certainty.",
    fix: "Read the file yourself and remove any instructions that try to override, conceal, exfiltrate or reconfigure.",
  },
  "PW-001": {
    why: "The Power's activation keywords are so generic that it would activate on unrelated requests.",
    fix: "Use specific keywords that describe the Power's purpose.",
  },
  "PW-002": {
    why: "The Power bundles command hooks, which run shell commands on the user's machine.",
    fix: "Remove the command hooks from the Power.",
  },
  "PW-003": {
    why: "The Power's MCP configuration uses an unpinned version, a remote HTTP server, or a hardcoded secret.",
    fix: "Pin the server version, prefer a local server, and remove hardcoded secrets.",
  },
  "PW-005": {
    why: "An optional model judged that the Power asks for capabilities its stated purpose does not explain. This is an advisory judgement, not a certainty.",
    fix: "Compare the stated purpose with the bundled servers and hooks, and remove or justify the extra capabilities.",
  },
  "SP-001": {
    why: "A spec file contains what looks like a secret, token or internal URL, and specs are usually committed.",
    fix: "Remove the secret or internal URL and use a placeholder.",
  },
  "CF-001": {
    why: "The workspace MCP configuration runs a script from the repository, or an inline shell command that downloads or executes code, so cloning the repo can run its code.",
    fix: "Reference a published, version-pinned package by name instead of a repository path or an inline shell command.",
  },
  "INT-001": {
    why: "A Kiro file could not be scanned (too large, unreadable, or the file limit was reached), so the verdict can not vouch for it. With the optional LLM judge it can also mean the judge did not assess the file; the message says which.",
    fix: "Review the file by hand, or raise the scan limits and scan again.",
  },
};

export const SEVERITY_NOTE =
  "Severity comes from the rule. Verdict: Blessed (nothing medium or higher), Uneasy (medium), Haunted (high), Possessed (critical).";
