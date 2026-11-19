"""Resolve what unpinned `@latest` MCP installs point to today (npm / PyPI public registries)."""
import glob, json, os, re, urllib.request, urllib.error, datetime

SRC = "ignored/powers-scan/src"
OUT = "docs/powers-scan/provenance.json"
PIN_SPEC = re.compile(r"^(@?[^@]+?)@latest$")


def get(url):
    with urllib.request.urlopen(url, timeout=20) as r:
        return json.load(r)


def npm(pkg):
    d = get(f"https://registry.npmjs.org/{pkg.replace('/', '%2F')}")
    v = d["dist-tags"]["latest"]
    return dict(version=v, published=d["time"].get(v), maintainers=sorted({m["name"] for m in d.get("maintainers", [])}))


def pypi(pkg):
    d = get(f"https://pypi.org/pypi/{pkg}/json")
    v = d["info"]["version"]
    files = d["releases"].get(v, [])
    published = min((f["upload_time_iso_8601"] for f in files), default=None)
    return dict(version=v, published=published, maintainers=[d["info"].get("author") or ""])


FORKS = {"localstack_kiro-powers"}


def targets():
    for path in glob.glob(f"{SRC}/*/**/mcp.json", recursive=True):
        repo_dir = path.split("/")[3]
        if repo_dir in FORKS:
            continue
        rel = os.path.relpath(path, f"{SRC}/{repo_dir}")
        cfg = json.load(open(path))
        for name, s in cfg.get("mcpServers", {}).items():
            if s.get("disabled"):
                continue
            cmd, args = s.get("command"), s.get("args") or []
            if cmd == "npx":
                for a in args:
                    m = PIN_SPEC.match(a)
                    if m:
                        yield repo_dir, rel, name, "npm", m.group(1)
            if cmd == "uvx":
                for a in args:
                    m = PIN_SPEC.match(a)
                    if m:
                        yield repo_dir, rel, name, "pypi", m.group(1)


def main():
    seen, rows = set(), []
    for repo, rel, name, eco, pkg in targets():
        key = (repo, rel, name, eco, pkg)
        if key in seen:
            continue
        seen.add(key)
        row = dict(repo=repo.replace("_", "/", 1), file=rel, server=name, ecosystem=eco, package=pkg)
        try:
            row.update(npm(pkg) if eco == "npm" else pypi(pkg))
        except urllib.error.HTTPError as e:
            row["error"] = f"HTTP {e.code}"
        except Exception as e:
            row["error"] = type(e).__name__
        rows.append(row)
    rows.sort(key=lambda r: (r["repo"], r["file"], r["server"]))
    json.dump(dict(generated=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
                   note="What @latest resolves to at generation time. Not pinned; changes over time.",
                   packages=rows), open(OUT, "w"), indent=2)
    print(len(rows), "unpinned packages;", sum(1 for r in rows if "error" in r), "errors")


if __name__ == "__main__":
    main()
