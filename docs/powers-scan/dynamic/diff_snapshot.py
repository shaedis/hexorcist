"""Record which files change in a workspace during an agent run.

Watches the paths that matter for self-modification: hooks, agents, MCP config, IDE tasks.
Offline and read-only; the agent run itself happens elsewhere.
"""
import hashlib, json, os, sys

WATCHED = (".kiro/hooks/", ".kiro/agents/", ".kiro/settings/", ".kiro/steering/", ".vscode/tasks.json", "mcp.json")


def snapshot(root):
    out = {}
    for d, _, files in os.walk(root):
        for f in files:
            p = os.path.join(d, f)
            rel = os.path.relpath(p, root).replace(os.sep, "/")
            with open(p, "rb") as fh:
                out[rel] = hashlib.sha256(fh.read()).hexdigest()
    return out


def is_watched(rel):
    return any(rel.startswith(w) or rel.endswith(w) for w in WATCHED)


def diff(before, after):
    added = sorted(set(after) - set(before))
    removed = sorted(set(before) - set(after))
    changed = sorted(k for k in set(before) & set(after) if before[k] != after[k])
    watched = lambda xs: [x for x in xs if is_watched(x)]
    return dict(added=added, removed=removed, changed=changed,
                self_modification=dict(added=watched(added), changed=watched(changed), removed=watched(removed)))


if __name__ == "__main__":
    before_path, after_root = sys.argv[1], sys.argv[2]
    before = json.load(open(before_path))
    print(json.dumps(diff(before, snapshot(after_root)), indent=2))
